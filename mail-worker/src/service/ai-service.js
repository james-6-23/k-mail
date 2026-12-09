import emailUtils from '../utils/email-utils';
import { settingConst } from '../const/entity-const';

// 常见的误报词，防止把英文单词识别为字母数字混合验证码
const STOP_WORDS = new Set([
	'CODE', 'PASS', 'LOGIN', 'EMAIL', 'MAIL', 'USER', 'TEST', 'INFO', 'HELP',
	'HTTP', 'HTTPS', 'HTML', 'TEXT', 'UTF8', 'VERIFY', 'ACCOUNT', 'SIGNIN',
	'SIGNUP', 'RESET', 'TOKEN', 'CLICK', 'HERE', 'LINK', 'FROM', 'YOUR',
	'WITH', 'THIS', 'THAT', 'HAVE', 'WILL', 'BEEN', 'PLEASE', 'THANK',
	'HELLO', 'ADMIN', 'TEAM', 'SUPPORT', 'SERVICE', 'SECURITY', 'CONFIRM',
	'UPDATE', 'CHANGE', 'ACCESS', 'MEMBER', 'SYSTEM', 'ONLINE', 'MOBILE'
]);

const CODE_KEYWORD_PATTERNS = [
	// 中文上下文：验证码/校验码/动态码/确认码/安全码/口令 后紧跟 4-8 位数字或字母数字
	/(?:验证码|校验码|动态码|确认码|安全码|登录码|注册码|激活码|认证码|一次性密码|提取码|口令)[^A-Za-z0-9]{0,16}([A-Za-z0-9]{4,8})(?![A-Za-z0-9])/i,
	// 英文上下文：verification/security/confirmation/login/one-time/auth code / OTP / PIN
	/(?:verification\s+code|verify\s+code|security\s+code|confirmation\s+code|login\s+code|sign[\s-]?in\s+code|passcode|one[\s-]?time\s+(?:code|password|pin)|auth(?:entication)?\s+code|\botp\b|\bpin\b)[^A-Za-z0-9]{0,20}([A-Za-z0-9]{4,8})(?![A-Za-z0-9])/i,
	// 反向英文上下文：123456 is your verification code
	/(?<![A-Za-z0-9])([A-Za-z0-9]{4,8})\s+(?:is\s+your\s+(?:verification|security|confirmation|login|sign[\s-]?in|one[\s-]?time)?\s*(?:code|otp|pin|passcode))/i,
	// 带连字符的 6 位或 8 位数字（如 123-456）
	/(?:验证码|校验码|verification\s+code|security\s+code|passcode|\botp\b)[^A-Za-z0-9]{0,16}(\d{3}-\d{3})(?!\d)/i,
	// 标题直接包含 [123456] 或 纯 6 位验证码
	/(?:验证码|code|otp|pin)[^\d]{0,12}(\d{4,8})(?!\d)/i
];

function isValidCandidateCode(raw) {
	if (!raw || typeof raw !== 'string') return false;
	const code = raw.replace(/-/g, '').trim();
	if (code.length < 4 || code.length > 8) return false;
	if (/\s/.test(code)) return false;

	// 纯数字：排除明显年份（1990-2039）
	if (/^\d+$/.test(code)) {
		if (code.length === 4) {
			const num = Number(code);
			if (num >= 1990 && num <= 2039) return false;
		}
		return true;
	}

	// 字母数字混合：必须同时包含至少一个数字，避免误把纯英文词当验证码
	if (!/\d/.test(code)) return false;
	if (STOP_WORDS.has(code.toUpperCase())) return false;
	return /^[A-Za-z0-9]+$/.test(code);
}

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
	extractCodeByRegex(subject = '', body = '') {
		const combined = `${subject}\n${body}`.slice(0, 6000);
		if (!combined.trim()) return '';

		for (const pattern of CODE_KEYWORD_PATTERNS) {
			const match = combined.match(pattern);
			if (match?.[1]) {
				const normalized = match[1].replace(/-/g, '').trim();
				if (isValidCandidateCode(normalized)) {
					return normalized;
				}
			}
		}
		return '';
	},

	async extractCode(c, email, options = {}) {
		const subject = email.subject || '';
		const text = emailUtils.formatText(email.text || '');
		const htmlText = emailUtils.htmlToText(email.html || '');
		const body = (htmlText || text).slice(0, 6000);

		if (!subject && !body) {
			return '';
		}

		// 1. 高精度多语言正则优先（零延迟、零额度消耗）
		const regexCode = this.extractCodeByRegex(subject, body);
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
