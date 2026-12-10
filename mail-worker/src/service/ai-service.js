import emailUtils from '../utils/email-utils';
import { settingConst } from '../const/entity-const';
import { extractVerificationCode, isValidCandidateCode } from '../utils/code-extractor';

function parseAiJsonResponse(content) {
	if (!content) return null;
	if (typeof content === 'object') return content;
	const trimmed = String(content).trim();
	try {
		return JSON.parse(trimmed);
	} catch {
		// 容错：剥离 Markdown 代码块或提取首个 JSON 对象
		const stripped = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
		try {
			return JSON.parse(stripped);
		} catch {
			const match = stripped.match(/\{[\s\S]*?"code"\s*:\s*"[^"]*"[\s\S]*?\}/);
			if (match) {
				try {
					return JSON.parse(match[0]);
				} catch {
					return null;
				}
			}
			return null;
		}
	}
}

const aiService = {
	extractCodeByRegex(subject = '', body = '', html = '') {
		return extractVerificationCode({ subject, text: body, html });
	},

	async extractCode(c, email, options = {}) {
		const subject = email.subject || '';
		const text = emailUtils.formatText(email.text || '');
		const htmlText = emailUtils.htmlToText(email.html || '');
		const body = (htmlText || text).slice(0, 6000);

		if (!subject && !body) {
			return '';
		}

		// 1. 高精度多语言规则优先（零延迟、零额度消耗）；HTML 与纯文本都参与，取上下文得分最高者
		const regexCode = this.extractCodeByRegex(subject, text, email.html || '');
		if (regexCode) {
			return regexCode;
		}

		// 2. 未命中时，若启用了 AI 提取且绑定了 Workers AI，则回退到 AI 提取
		if (!this.shouldExtractCode(options.aiCode, options.aiCodeFilter, email)) {
			return '';
		}

		const ai = c.env?.ai;
		if (!ai) {
			return '';
		}

		try {
			const result = await ai.run(c.env.ai_model || '@cf/meta/llama-3.1-8b-instruct-fast', {
				messages: [
					{
						role: 'system',
						content: 'You extract verification codes from emails. Return only JSON like {"code":"123456"} or {"code":""}. The code must be 4-8 characters and must not contain spaces. If no verification code exists, return {"code":""}. Do not explain.'
					},
					{
						role: 'user',
						content: `Subject: ${subject}\n\n${body}`
					}
				],
				temperature: 0,
				max_tokens: 32
			});

			const content = typeof result === 'string' ? result : result?.response || '';
			const json = parseAiJsonResponse(content);
			if (!json || typeof json.code !== 'string') {
				return '';
			}

			const cleaned = json.code.trim();
			if (!isValidCandidateCode(cleaned)) {
				return '';
			}

			return cleaned;
		} catch (e) {
			console.error('验证码提取失败: ', e);
			return '';
		}
	},

	shouldExtractCode(aiCode, aiCodeFilterStr, email) {
		if (aiCode !== settingConst.aiCode.OPEN) {
			return false;
		}

		const filterList = aiCodeFilterStr ? aiCodeFilterStr.split(',').map(item => item.trim().toLowerCase()).filter(Boolean) : [];

		if (filterList.length === 0) {
			return true;
		}

		const fromEmail = (email.from?.address || '').trim().toLowerCase();
		const fromDomain = emailUtils.getDomain(fromEmail).toLowerCase();

		return filterList.some(item => item === fromEmail || item === fromDomain);
	}
};

export default aiService;
