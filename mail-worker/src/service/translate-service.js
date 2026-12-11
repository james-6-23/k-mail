import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import { settingConst } from '../const/entity-const';
import settingService from './setting-service';
import securityRateLimit from './security-rate-limit-service';
import translateCacheService from './translate-cache-service';
import emailUtils from '../utils/email-utils';
import {
	TRANSLATE_LANGS,
	buildHtmlSystemPrompt,
	buildSystemPrompt,
	cleanOutput,
	normalizeBaseUrl,
	hostOf,
	parseProviders,
	resolveProviders,
	splitChunks,
	translateAvailable
} from '../utils/translate-utils';
import { batchSegments, extractSegments, parseJsonArray, sameStructure } from '../utils/html-segments';

const CHUNK_SIZE = 3000;
const MAX_CHARS = 15000;
const REQUEST_TIMEOUT = 45_000;
const BATCH_CHARS = 2500;
const BATCH_COUNT = 40;
// 整批解析失败时对半拆开重试，失败的单条再重试一次；最多重试两层
const MAX_RETRY_DEPTH = 2;
const DAY = 86400;
const TEST_SAMPLE = 'Hello! Your order #1024 has shipped and should arrive within 3 business days. Track it at https://example.com/track.';

// 翻译用不到推理：关闭 Qwen3 / DeepSeek 等模型的“思考”，实测快 30%～45%。
// 两个参数分别对应 vLLM / SGLang / llama.cpp 的模板开关和 OpenAI 风格的推理强度；不认识它们的接口返回 400 时去掉重试。
const NO_THINKING = { chat_template_kwargs: { enable_thinking: false }, reasoning_effort: 'none' };
// 偶发错误（断连、5xx、429）先原地重试一次，再换下一个服务
const RETRY_DELAY = 400;
// 出过错的服务在这段时间内排到最后，避免后续每次翻译都先等它出错或超时
const DOWN_MS = 2 * 60_000;

// 同一个 Worker 实例内共享的服务状态
const downUntil = new Map();
const noThinkingUnsupported = new Set();
const providerKey = provider => `${provider.type}|${provider.baseUrl || ''}|${provider.model}`;

const isId = value => Number.isSafeInteger(Number(value)) && Number(value) > 0;

// 错误详情里可能有引号等字符，不做 HTML 转义
const failed = (msg, transient = false) => {
	const error = new BizError(t('translateFailed', { msg, interpolation: { escapeValue: false } }));
	error.transient = transient;
	return error;
};

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** 最近出过错的服务排到后面；全部都出过错时保持原顺序 */
function orderByHealth(providers) {
	const now = Date.now();
	const healthy = providers.filter(p => !(downUntil.get(providerKey(p)) > now));
	const down = providers.filter(p => downUntil.get(providerKey(p)) > now);
	return healthy.length ? [...healthy, ...down] : providers;
}

/** 本次翻译主要由哪个服务完成（调用次数最多的） */
function mainProvider(used) {
	let best = '';
	let count = 0;
	for (const [name, n] of used) {
		if (n > count) {
			best = name;
			count = n;
		}
	}
	return best;
}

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
	 * format 为 html 时按段落翻译并保留排版；提取不到段落时退回纯文本翻译。
	 */
	async translate(c, email, lang, quota, format = 'text') {
		lang = normalizeLang(lang);
		const setting = await settingService.query(c);
		if (setting.aiTranslate !== settingConst.aiTranslate.OPEN) {
			throw new BizError(t('translateDisabled'));
		}
		const providers = resolveProviders(c.env, setting);
		if (!providers.length) throw new BizError(t('translateNotConfigured'));
		// 同一次翻译里，出过错的服务后续请求直接跳过；used 记录各服务完成的调用次数
		const chain = { providers: orderByHealth(providers), skip: new Set(), used: new Map(), calls: 0 };

		const html = format === 'html' && !!email.content;
		// html 请求的缓存里可能是退回的纯文本译文，所以按请求的格式存取
		const cacheFormat = html ? 'html' : 'text';
		const cached = await translateCacheService.get(c, email.emailId, lang, cacheFormat, setting.translateCacheDays);
		if (cached) return { format: 'text', ...cached, lang, cached: true };

		if (quota) await this.consumeQuota(c, setting, quota);

		const start = Date.now();
		const result = (html && await this.translateHtml(c, chain, lang, email))
			|| { format: 'text', ...await this.translateContent(c, chain, lang, email) };
		const ms = Date.now() - start;
		const provider = mainProvider(chain.used);
		console.log(`translate email=${email.emailId} lang=${lang} format=${result.format} provider=${provider} calls=${chain.calls} ms=${ms}`
			+ (chain.skip.size ? ` failed=${[...chain.skip].map(p => p.name).join(',')}` : ''));
		await translateCacheService.put(c, email.emailId, lang, cacheFormat, result);
		return { ...result, lang, cached: false, provider, ms };
	},

	/** 清空实例内记住的服务状态（测试用） */
	resetProviderState() {
		downUntil.clear();
		noThinkingUnsupported.clear();
	},

	async cacheStats(c) {
		const setting = await settingService.query(c);
		return { ...await translateCacheService.stats(c), days: setting.translateCacheDays ?? 7 };
	},

	async clearCache(c) {
		return { cleared: await translateCacheService.clear(c) };
	},

	// 定时任务调用：按当前设置的天数清理
	async cleanupCache(c) {
		const setting = await settingService.query(c);
		await translateCacheService.cleanup(c, setting.translateCacheDays);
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

	async translateContent(c, chain, lang, email) {
		const source = emailUtils.formatText(emailUtils.decodeEntities(email.text || '')) || emailUtils.htmlToText(email.content || '');
		const subject = String(email.subject || '').trim();
		const truncated = source.length > MAX_CHARS;
		const chunks = source ? splitChunks(truncated ? source.slice(0, MAX_CHARS) : source, CHUNK_SIZE) : [];
		const system = buildSystemPrompt(lang);

		const [subjectOut, ...parts] = await Promise.all([
			subject ? this.complete(c, chain, system, subject) : '',
			...chunks.map(chunk => this.complete(c, chain, system, chunk))
		]);

		return { subject: subjectOut, text: parts.join('\n'), truncated };
	},

	async translateHtml(c, chain, lang, email) {
		const { segments, truncated } = extractSegments(email.content, MAX_CHARS);
		if (!segments.length) return null;

		const subject = String(email.subject || '').trim();
		const system = buildHtmlSystemPrompt(lang);
		const [subjectOut, ...results] = await Promise.all([
			subject ? this.complete(c, chain, buildSystemPrompt(lang), subject) : '',
			...batchSegments(segments, BATCH_CHARS, BATCH_COUNT).map(batch => this.translateBatch(c, chain, system, batch))
		]);

		const pairs = results.flat().filter(item => item.dst !== null);
		// 几乎全部失败时，交给纯文本翻译
		if (!pairs.length) return null;
		return { format: 'html', subject: subjectOut, segments: pairs, truncated };
	},

	/** 返回 [{ src, dst }]，翻译失败的条目 dst 为 null；接口本身出错直接抛出 */
	async translateBatch(c, chain, system, srcs, depth = 0) {
		const output = parseJsonArray(cleanOutput(await this.call(c, chain, system, JSON.stringify(srcs))), srcs.length);

		if (!output) {
			if (depth >= MAX_RETRY_DEPTH) return srcs.map(src => ({ src, dst: null }));
			if (srcs.length === 1) return this.translateBatch(c, chain, system, srcs, MAX_RETRY_DEPTH);
			const mid = Math.ceil(srcs.length / 2);
			const halves = await Promise.all([
				this.translateBatch(c, chain, system, srcs.slice(0, mid), depth + 1),
				this.translateBatch(c, chain, system, srcs.slice(mid), depth + 1)
			]);
			return halves.flat();
		}

		const pairs = srcs.map((src, i) => {
			const dst = output[i].trim();
			return { src, dst: dst && sameStructure(src, dst) ? dst : null };
		});
		const bad = pairs.filter(item => item.dst === null).map(item => item.src);
		if (!bad.length || depth >= MAX_RETRY_DEPTH) return pairs;

		const retried = new Map((await this.translateBatch(c, chain, system, bad, MAX_RETRY_DEPTH)).map(item => [item.src, item.dst]));
		return pairs.map(item => (item.dst === null ? { src: item.src, dst: retried.get(item.src) ?? null } : item));
	},

	/** 按顺序尝试 chain 里的服务：超时、报错或返回空内容时换下一个，全部失败抛出最后一个错误 */
	async call(c, chain, system, input, verbose = false) {
		const messages = [
			{ role: 'system', content: system },
			{ role: 'user', content: input }
		];
		const remaining = chain.providers.filter(item => !chain.skip.has(item));
		const candidates = remaining.length ? remaining : chain.providers;
		let lastError;
		for (const [index, provider] of candidates.entries()) {
			try {
				const content = await this.callWithRetry(c, provider, messages, verbose);
				if (!String(content ?? '').trim()) throw failed('empty response');
				downUntil.delete(providerKey(provider));
				chain.calls = (chain.calls || 0) + 1;
				chain.used?.set(provider.name, (chain.used.get(provider.name) || 0) + 1);
				return content;
			} catch (e) {
				lastError = e;
				downUntil.set(providerKey(provider), Date.now() + DOWN_MS);
				if (index < candidates.length - 1) {
					chain.skip.add(provider);
					console.warn(`translate provider ${provider.name} failed, trying next: ${e.message}`);
				}
			}
		}
		throw lastError;
	},

	/** 偶发错误原地重试一次；超时不重试，已经等得够久了 */
	async callWithRetry(c, provider, messages, verbose) {
		const once = () => (provider.type === 'workers-ai'
			? this.callWorkersAi(c, provider, messages, verbose)
			: this.callApi(provider, messages, verbose));
		try {
			return await once();
		} catch (e) {
			if (!e?.transient) throw e;
			console.warn(`translate provider ${provider.name} transient error, retrying: ${e.message}`);
			await sleep(RETRY_DELAY);
			return once();
		}
	},

	async complete(c, chain, system, input, { verbose = false } = {}) {
		const output = cleanOutput(await this.call(c, chain, system, input, verbose));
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

	async callApi(provider, messages, verbose, noThinking = !noThinkingUnsupported.has(providerKey(provider))) {
		const headers = { 'Content-Type': 'application/json' };
		if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;

		let res;
		try {
			res = await fetch(`${provider.baseUrl}/chat/completions`, {
				method: 'POST',
				headers,
				body: JSON.stringify({ model: provider.model, messages, temperature: 0.2, stream: false, ...(noThinking ? NO_THINKING : {}) }),
				signal: AbortSignal.timeout(REQUEST_TIMEOUT)
			});
		} catch (e) {
			console.error('Translate API request failed: ', e);
			const timeout = e?.name === 'TimeoutError';
			throw failed(timeout ? 'timeout' : (verbose ? e.message : 'network error'), !timeout);
		}

		if (!res.ok) {
			const detail = (await res.text().catch(() => '')).slice(0, 300);
			// 接口不认识关闭思考的参数：去掉参数再试，成功了就记住以后不再发送
			if (noThinking && res.status === 400) {
				const content = await this.callApi(provider, messages, verbose, false);
				noThinkingUnsupported.add(providerKey(provider));
				console.warn(`translate provider ${provider.name} rejected no-thinking params, sending without them`);
				return content;
			}
			console.error(`Translate API HTTP ${res.status}: ${detail}`);
			const transient = res.status === 429 || (res.status >= 500 && res.status !== 501);
			throw failed(verbose && detail ? `HTTP ${res.status} ${detail}` : `HTTP ${res.status}`, transient);
		}

		const json = await res.json().catch(() => null);
		const content = json?.choices?.[0]?.message?.content;
		if (Array.isArray(content)) return content.map(part => part?.text || '').join('');
		return content ?? '';
	},

	// 表单里的接口配置：密钥留空时沿用已保存的同一服务（按 id）
	async formProvider(c, params = {}) {
		const baseUrl = normalizeBaseUrl(params.baseUrl);
		if (!baseUrl) throw new BizError(t('translateBaseUrlRequired'));
		let apiKey = String(params.apiKey ?? '').trim();
		if (!apiKey && params.id) {
			const saved = parseProviders((await settingService.query(c)).translateProviders).find(item => item.id === String(params.id));
			apiKey = saved?.apiKey || '';
		}
		return { type: 'api', name: hostOf(baseUrl), baseUrl, apiKey, model: String(params.model ?? '').trim() };
	},

	// 后台「拉取模型」：请求 {baseUrl}/models
	async models(c, params = {}) {
		const { baseUrl, apiKey } = await this.formProvider(c, params);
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

	// 后台「测试连接」：只测表单里这一个服务，不做故障转移
	async test(c, params = {}) {
		const lang = normalizeLang(params.lang || c.req.header('accept-language') || 'zh');
		const provider = await this.formProvider(c, params);
		if (!provider.model) throw new BizError(t('translateModelRequired'));

		const start = Date.now();
		const chain = { providers: [provider], skip: new Set() };
		const output = await this.complete(c, chain, buildSystemPrompt(lang), TEST_SAMPLE, { verbose: true });
		return { provider: provider.type, model: provider.model, input: TEST_SAMPLE, output, ms: Date.now() - start };
	}
};

export default translateService;
