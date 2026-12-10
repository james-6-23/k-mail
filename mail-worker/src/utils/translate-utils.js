import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import { settingConst } from '../const/entity-const';

export const TRANSLATE_LANGS = {
	zh: 'Simplified Chinese',
	en: 'English'
};

export const DEFAULT_WORKERS_AI_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

export function normalizeBaseUrl(value) {
	const url = String(value ?? '').trim().replace(/\/+$/, '');
	if (!url) return '';
	if (!/^https?:\/\/[^\s/]+/i.test(url)) {
		throw new BizError(t('translateBaseUrlInvalid'));
	}
	return url;
}

export const MAX_PROVIDERS = 10;

export function hostOf(url) {
	try {
		return new URL(url).hostname;
	} catch {
		return String(url || '');
	}
}

/** 解析设置里的翻译服务列表（JSON 字符串或数组），丢弃格式不对的项 */
export function parseProviders(raw) {
	let list = raw;
	if (typeof raw === 'string') {
		try {
			list = JSON.parse(raw || '[]');
		} catch {
			list = [];
		}
	}
	if (!Array.isArray(list)) return [];
	return list
		.filter(item => item && typeof item === 'object' && item.id)
		.map(item => ({
			id: String(item.id),
			name: String(item.name || ''),
			baseUrl: String(item.baseUrl || ''),
			apiKey: String(item.apiKey || ''),
			model: String(item.model || ''),
			enabled: item.enabled !== false
		}));
}

// 按顺序排好的可用服务：列表里已启用且填了地址和模型的接口，最后按开关追加 Workers AI
export function resolveProviders(env, setting) {
	const list = parseProviders(setting?.translateProviders)
		.filter(item => item.enabled && item.baseUrl && item.model)
		.map(item => ({
			type: 'api',
			id: item.id,
			name: item.name || hostOf(item.baseUrl),
			baseUrl: item.baseUrl,
			apiKey: item.apiKey,
			model: item.model
		}));
	if (setting?.translateFallbackAi === settingConst.translateFallbackAi.OPEN && env?.ai) {
		list.push({ type: 'workers-ai', name: 'Workers AI', model: env.ai_translate_model || DEFAULT_WORKERS_AI_MODEL });
	}
	return list;
}

export function translateAvailable(env, setting) {
	return setting?.aiTranslate === settingConst.aiTranslate.OPEN && resolveProviders(env, setting).length > 0;
}

// 按行累积成段，单行过长时再硬切；保留原有换行，拼回去时用 '\n' 连接
export function splitChunks(text, size) {
	const chunks = [];
	let current = '';
	const push = () => {
		if (current) chunks.push(current);
		current = '';
	};
	for (const line of text.split('\n')) {
		if (line.length > size) {
			push();
			for (let i = 0; i < line.length; i += size) {
				chunks.push(line.slice(i, i + size));
			}
			continue;
		}
		const next = current ? `${current}\n${line}` : line;
		if (next.length > size) {
			push();
			current = line;
		} else {
			current = next;
		}
	}
	push();
	return chunks;
}

// 部分模型会先输出 <think> 推理过程，或把结果包在代码块里
export function cleanOutput(content) {
	return String(content ?? '')
		.replace(/<think>[\s\S]*?<\/think>/gi, '')
		.replace(/^\s*```[a-z]*\n([\s\S]*?)\n```\s*$/i, '$1')
		.trim();
}

export function buildHtmlSystemPrompt(lang) {
	const name = TRANSLATE_LANGS[lang];
	return `You are a professional email translator. The user sends a JSON array of text segments taken from one HTML email. Translate every segment into ${name}.
Rules:
- Reply with only a JSON array of strings, with the same length and order as the input. No explanations or code fences.
- Segments contain placeholder tags like <1>…</1> and <2/>. Keep every placeholder exactly once, keep paired tags properly nested, and place the translated words that belong to them inside them. Never add new tags.
- &lt; &gt; &amp; are escaped characters; keep them escaped.
- Keep URLs, email addresses, numbers, verification codes, and product or brand names unchanged.
- Return a segment unchanged if it is already in ${name} or cannot be translated.`;
}

export function buildSystemPrompt(lang) {
	const name = TRANSLATE_LANGS[lang];
	return `You are a professional email translator. Translate the user's message into ${name}.
Rules:
- Output only the translation. No explanations, notes, quotes or prefixes.
- Keep the original line breaks, blank lines and list structure.
- Keep URLs, email addresses, numbers, verification codes, code snippets, and product or brand names unchanged.
- Text that is already in ${name} stays as it is.`;
}
