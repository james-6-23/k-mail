import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import KvConst from '../const/kv-const';
import { settingConst } from '../const/entity-const';
import settingService from './setting-service';
import securityRateLimit from './security-rate-limit-service';
import emailUtils from '../utils/email-utils';
import {
	TRANSLATE_LANGS,
	buildSystemPrompt,
	cleanOutput,
	normalizeBaseUrl,
	resolveProvider,
	splitChunks,
	translateAvailable
} from '../utils/translate-utils';

const CHUNK_SIZE = 3000;
const MAX_CHARS = 15000;
const CACHE_TTL = 7 * 86400;
const REQUEST_TIMEOUT = 45_000;
const DAY = 86400;
const TEST_SAMPLE = 'Hello! Your order #1024 has shipped and should arrive within 3 business days. Track it at https://example.com/track.';

const isId = value => Number.isSafeInteger(Number(value)) && Number(value) > 0;

// 错误详情里可能有引号等字符，不做 HTML 转义
const failed = msg => new BizError(t('translateFailed', { msg, interpolation: { escapeValue: false } }));

function normalizeLang(lang) {
	const key = String(lang ?? '').toLowerCase().split('-')[0];
	if (!TRANSLATE_LANGS[key]) throw new BizError(t('translateLangInvalid'));
	return key;
}

const translateService = {

	async available(c) {
		try {
			return translateAvailable(c.env, await settingService.query(c));
		} catch {
			return false;
		}
	},

	// 登录用户：只能翻译自己的邮件
	async userEmail(c, emailId, userId) {
		if (!isId(emailId)) throw new BizError(t('translateEmailNotExist'));
		const row = await c.env.db.prepare(`SELECT email_id AS emailId, subject, text, content FROM email
			WHERE email_id = ? AND user_id = ? AND is_del = 0`).bind(Number(emailId), userId).first();
		if (!row) throw new BizError(t('translateEmailNotExist'));
		return row;
	},

	// 管理后台「全部邮件」：权限已由路由校验
	async anyEmail(c, emailId) {
		if (!isId(emailId)) throw new BizError(t('translateEmailNotExist'));
		const row = await c.env.db.prepare(`SELECT email_id AS emailId, subject, text, content FROM email
			WHERE email_id = ?`).bind(Number(emailId)).first();
		if (!row) throw new BizError(t('translateEmailNotExist'));
		return row;
	},

	/**
	 * quota 为 null 时不计次数（站点管理员）；否则按 scope + subject 计每日次数。
	 * 命中缓存不计次数。
	 */
	async translate(c, email, lang, quota) {
		lang = normalizeLang(lang);
		const setting = await settingService.query(c);
		if (setting.aiTranslate !== settingConst.aiTranslate.OPEN) {
			throw new BizError(t('translateDisabled'));
		}
		const provider = resolveProvider(c.env, setting);
		if (!provider) throw new BizError(t('translateNotConfigured'));

		const cacheKey = `${KvConst.TRANSLATE}${email.emailId}:${lang}`;
		const cached = await c.env.kv.get(cacheKey, { type: 'json' });
		if (cached) return { ...cached, lang, cached: true };

		if (quota) await this.consumeQuota(c, setting, quota);

		const result = await this.translateContent(c, provider, lang, email);
		await c.env.kv.put(cacheKey, JSON.stringify(result), { expirationTtl: CACHE_TTL });
		return { ...result, lang, cached: false };
	},

	async consumeQuota(c, setting, { scope, subject }) {
		const limit = Number(setting.translateDailyLimit ?? 50);
		if (!(limit > 0)) return;
		try {
			await securityRateLimit.consume(c, scope, String(subject), limit, DAY);
		} catch (e) {
			if (e?.code === 429) throw new BizError(t('translateLimit', { msg: limit }), 429);
			throw e;
		}
	},

	async translateContent(c, provider, lang, email) {
		const source = emailUtils.formatText(email.text || '') || emailUtils.htmlToText(email.content || '');
		const subject = String(email.subject || '').trim();
		const truncated = source.length > MAX_CHARS;
		const chunks = source ? splitChunks(truncated ? source.slice(0, MAX_CHARS) : source, CHUNK_SIZE) : [];
		const system = buildSystemPrompt(lang);

		const [subjectOut, ...parts] = await Promise.all([
			subject ? this.complete(c, provider, system, subject) : '',
			...chunks.map(chunk => this.complete(c, provider, system, chunk))
		]);

		return { subject: subjectOut, text: parts.join('\n'), truncated };
	},

	async complete(c, provider, system, input, { verbose = false } = {}) {
		const messages = [
			{ role: 'system', content: system },
			{ role: 'user', content: input }
		];
		const content = provider.type === 'workers-ai'
			? await this.callWorkersAi(c, provider, messages, verbose)
			: await this.callApi(provider, messages, verbose);
		const output = cleanOutput(content);
		if (!output) throw failed('empty response');
		return output;
	},

	async callWorkersAi(c, provider, messages, verbose) {
		try {
			const res = await c.env.ai.run(provider.model, { messages, temperature: 0.2, max_tokens: 4096 });
			if (typeof res === 'string') return res;
			return res?.response ?? res?.choices?.[0]?.message?.content ?? '';
		} catch (e) {
			console.error('Workers AI translate failed: ', e);
			throw failed(verbose ? e.message : 'Workers AI');
		}
	},

	async callApi(provider, messages, verbose) {
		const headers = { 'Content-Type': 'application/json' };
		if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;

		let res;
		try {
			res = await fetch(`${provider.baseUrl}/chat/completions`, {
				method: 'POST',
				headers,
				body: JSON.stringify({ model: provider.model, messages, temperature: 0.2, stream: false }),
				signal: AbortSignal.timeout(REQUEST_TIMEOUT)
			});
		} catch (e) {
			console.error('Translate API request failed: ', e);
			const msg = e?.name === 'TimeoutError' ? 'timeout' : (verbose ? e.message : 'network error');
			throw failed(msg);
		}

		if (!res.ok) {
			const detail = (await res.text().catch(() => '')).slice(0, 300);
			console.error(`Translate API HTTP ${res.status}: ${detail}`);
			throw failed(verbose && detail ? `HTTP ${res.status} ${detail}` : `HTTP ${res.status}`);
		}

		const json = await res.json().catch(() => null);
		const content = json?.choices?.[0]?.message?.content;
		if (Array.isArray(content)) return content.map(part => part?.text || '').join('');
		return content ?? '';
	},

	// 后台「拉取模型」：请求 {baseUrl}/models；表单里的地址和密钥优先，密钥留空时沿用已保存的
	async models(c, params = {}) {
		const saved = await settingService.query(c);
		const baseUrl = params.translateBaseUrl !== undefined ? normalizeBaseUrl(params.translateBaseUrl) : saved.translateBaseUrl;
		if (!baseUrl) throw new BizError(t('translateBaseUrlRequired'));
		const apiKey = params.translateApiKey ? String(params.translateApiKey).trim() : saved.translateApiKey;

		const headers = {};
		if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

		let res;
		try {
			res = await fetch(`${baseUrl}/models`, { headers, signal: AbortSignal.timeout(15_000) });
		} catch (e) {
			throw failed(e?.name === 'TimeoutError' ? 'timeout' : e.message);
		}
		if (!res.ok) {
			const detail = (await res.text().catch(() => '')).slice(0, 300);
			throw failed(detail ? `HTTP ${res.status} ${detail}` : `HTTP ${res.status}`);
		}

		// OpenAI 格式为 { data: [{ id }] }；也兼容 { models: [{ name }] } 和纯数组
		const json = await res.json().catch(() => null);
		const list = Array.isArray(json?.data) ? json.data : Array.isArray(json?.models) ? json.models : Array.isArray(json) ? json : [];
		const ids = list
			.map(item => (typeof item === 'string' ? item : item?.id || item?.name || ''))
			.filter(id => typeof id === 'string' && id);
		return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
	},

	// 后台「测试连接」：用表单里尚未保存的配置试翻一句；密钥留空时沿用已保存的
	async test(c, params = {}) {
		const lang = normalizeLang(params.lang || c.req.header('accept-language') || 'zh');
		const saved = await settingService.query(c);
		const setting = {
			...saved,
			translateBaseUrl: params.translateBaseUrl !== undefined ? normalizeBaseUrl(params.translateBaseUrl) : saved.translateBaseUrl,
			translateModel: params.translateModel !== undefined ? String(params.translateModel).trim() : saved.translateModel,
			translateApiKey: params.translateApiKey ? String(params.translateApiKey).trim() : saved.translateApiKey,
			translateFallbackAi: params.translateFallbackAi ?? saved.translateFallbackAi
		};
		const provider = resolveProvider(c.env, setting);
		if (!provider) throw new BizError(t('translateNotConfigured'));

		const start = Date.now();
		const output = await this.complete(c, provider, buildSystemPrompt(lang), TEST_SAMPLE, { verbose: true });
		return { provider: provider.type, model: provider.model, input: TEST_SAMPLE, output, ms: Date.now() - start };
	}
};

export default translateService;
