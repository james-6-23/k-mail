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

// 接口地址和模型都填了才算配置了外部接口（有的自建服务不需要密钥）
export function resolveProvider(env, setting) {
	if (setting?.translateBaseUrl && setting?.translateModel) {
		return {
			type: 'api',
			baseUrl: setting.translateBaseUrl,
			apiKey: setting.translateApiKey || '',
			model: setting.translateModel
		};
	}
	if (setting?.translateFallbackAi === settingConst.translateFallbackAi.OPEN && env?.ai) {
		return {
			type: 'workers-ai',
			model: env.ai_translate_model || DEFAULT_WORKERS_AI_MODEL
		};
	}
	return null;
}

export function translateAvailable(env, setting) {
	return setting?.aiTranslate === settingConst.aiTranslate.OPEN && !!resolveProvider(env, setting);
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
