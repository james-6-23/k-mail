// 验证码提取：先收集所有“长得像验证码”的候选，再按上下文打分取最高分。
// 纯函数、无依赖，不构造 DOM，可直接在 Worker 收信路径上同步执行。

const MAX_SCAN_LENGTH = 8000;
const ACCEPT_SCORE = 50;

// 常见的误报词，防止把英文单词识别为字母数字混合验证码
const STOP_WORDS = new Set([
	'CODE', 'PASS', 'LOGIN', 'EMAIL', 'MAIL', 'USER', 'TEST', 'INFO', 'HELP',
	'HTTP', 'HTTPS', 'HTML', 'TEXT', 'UTF8', 'VERIFY', 'ACCOUNT', 'SIGNIN',
	'SIGNUP', 'RESET', 'TOKEN', 'CLICK', 'HERE', 'LINK', 'FROM', 'YOUR',
	'WITH', 'THIS', 'THAT', 'HAVE', 'WILL', 'BEEN', 'PLEASE', 'THANK',
	'HELLO', 'ADMIN', 'TEAM', 'SUPPORT', 'SERVICE', 'SECURITY', 'CONFIRM',
	'UPDATE', 'CHANGE', 'ACCESS', 'MEMBER', 'SYSTEM', 'ONLINE', 'MOBILE'
]);

// 明确指向“这是一个验证码”的措辞
const STRONG_KEYWORD_SOURCE = [
	// 中文（简 / 繁）
	'(?:邮箱|邮件|短信|手机|登录|登入|注册|安全|动态|身份|二次)?(?:验证码|驗證碼|校验码|校驗碼|验证代码|驗證代碼)',
	'动态码|動態碼|动态密码|動態密碼|确认码|確認碼|安全码|安全碼|安全代码|登录码|登入碼|注册码|註冊碼|激活码|啟用碼|认证码|認證碼|授权码|授權碼|识别码|一次性(?:密码|密碼|代码|代碼|验证码)|提取码|口令',
	// 日文 / 韩文
	'認証コード|確認コード|検証コード|セキュリティコード|ワンタイム(?:パスワード|コード)|認証番号|暗証番号|パスコード',
	'인증\\s?번호|인증\\s?코드|확인\\s?코드|보안\\s?코드',
	// 英文
	'(?:verification|verify|verifying|security|confirmation|confirm|log[\\s-]?in|sign[\\s-]?in|sign[\\s-]?up|access|auth|authentication|authorization|activation|validation|magic|secret|reset|recovery|guard|2fa|two[\\s-]factor|two[\\s-]step|single[\\s-]use|temporary|one[\\s-]?time)\\s+(?:pass)?code',
	'one[\\s-]?time\\s+(?:password|passcode|pin)|temporary\\s+(?:password|pin)|\\bpasscode\\b|\\botp\\b|\\bpin\\b',
	'\\byour\\s+code\\b|\\bcode\\s+is\\b|\\bcode\\s+below\\b|\\bfollowing\\s+code\\b',
	'(?:here(?:\'s|\\s+is)|below\\s+is|enter|use|input|type|copy|paste|submit)\\b[^.\\n]{0,40}?\\bcode\\b',
	// 西 / 葡 / 法 / 德 / 意 / 俄 / 波兰 / 土 / 荷 / 泰 / 越 / 印尼 / 阿
	'c[oó]digo\\s+de\\s+(?:verificaci[oó]n|verifica[cç][aã]o|confirmaci[oó]n|confirma[cç][aã]o|seguridad|seguran[cç]a|acceso|acesso|autenticaci[oó]n|autentica[cç][aã]o)',
	'code\\s+de\\s+(?:v[eé]rification|confirmation|s[eé]curit[eé]|connexion|validation)',
	'(?:best[aä]tigungs|verifizierungs|sicherheits|zugangs|einmal|anmelde|pr[uü]f)code',
	'codice\\s+di\\s+(?:verifica|conferma|sicurezza|accesso)',
	'код\\s+(?:подтверждения|проверки|верификации|безопасности|доступа|для\\s+входа)',
	'kod\\s+weryfikacyjny|do[gğ]rulama\\s+kodu|verificatiecode|รหัสยืนยัน|mã\\s+xác\\s+(?:minh|nhận)|kode\\s+verifikasi|رمز\\s+التحقق'
].join('|');

// 候选在前、说明在后的措辞：123456 is your verification code / 123456 是您的验证码
const STRONG_AFTER_SOURCE = [
	'^[\\s\\p{P}]{0,4}(?:is|are|-|—|–|:)\\s+(?:your|the)\\b[^.\\n]{0,40}?(?:code|otp|pin|passcode|password)\\b',
	'^[\\s\\p{P}]{0,4}(?:是|为|為|即)(?:您|你|本次)?的?[^。\\n]{0,10}?(?:验证码|驗證碼|校验码|校驗碼|动态码|動態碼|确认码|確認碼|安全码|认证码|認證碼|口令)',
	'^[\\s\\p{P}]{0,4}(?:est\\s+votre|es\\s+tu|es\\s+su|é\\s+(?:o\\s+)?seu|ist\\s+(?:dein|ihr)|è\\s+il\\s+tuo)\\b[^.\\n]{0,30}?(?:code|c[oó]digo|codice)',
	'^[\\s\\p{P}]{0,4}(?:が|は)[^。\\n]{0,10}?(?:認証|確認)コード'
].join('|');

const WEAK_KEYWORD_SOURCE = '\\bcodes?\\b|\\bc[oó]digo\\b|\\bcodice\\b|\\bkod\\b|код|コード|코드|码|碼|\\btoken\\b';

// 邮件整体在谈“验证 / 登录 / 注册”
const INTENT_SOURCE = 'verif|confirm|authenticat|sign[\\s-]?in|log[\\s-]?in|sign[\\s-]?up|register|registration|two[\\s-]factor|\\b2fa\\b|one[\\s-]?time|验证|驗證|确认|確認|登录|登入|注册|註冊|认证|認證|認証|確認|ログイン|인증|로그인';

const EXPIRY_SOURCE = 'expire|expir(?:es|ing|y)|valid\\s+for|valid\\s+until|within\\s+\\d|有效|失效|过期|過期|分钟内|分鐘內|有効|만료|caduca|expira|g[uü]ltig';

// 这些词是数字的“标签”时（订单号 / 邮编 / 优惠码…），该数字基本不是验证码
const NEGATIVE_SOURCE = [
	'order|invoice|receipt|tracking|booking|reservation|reference|\\bref\\b|ticket|\\bcase\\b|customer|member|account\\s+(?:number|no|id)|\\bid\\b|zip|postal|phone|\\btel\\b|\\bfax\\b|copyright|©|promo|coupon|discount|voucher|gift|referral|\\bpo\\s+box\\b',
	'订单|訂單|单号|單號|编号|編號|编码|編碼|工单|流水|账单|帳單|发票|發票|快递|运单|電話|电话|手机号|手機號|尾号|尾號|邮编|郵編|邮政|卡号|卡號|账号|帳號|学号|工号|房间|优惠|折扣|邀请码|邀請碼|推荐码'
].join('|');
const NEGATIVE_LABEL_REACH = 10;

// 单字中文单位后面若还跟着汉字，多半是别的词（“分享”“天猫”），不按单位处理
const UNIT_AFTER = /^\s?(?:秒|分钟|分鐘|小时|小時|(?:分|天|日|年|月)(?=[内內后後前之以])|(?:分|天|日|年|月|个|個|位|次|元|円|원)(?![\u4e00-\u9fff])|%|seconds?\b|secs?\b|minutes?\b|mins?\b|hours?\b|hrs?\b|days?\b|weeks?\b|months?\b|years?\b|px\b|pt\b|kb\b|mb\b|gb\b|ms\b|times\b|users\b|people\b|points\b|items\b|usd\b|eur\b|cny\b|rmb\b)/i;
// SAVE20 / WELCOME10：单词 + 一两位数字，是优惠码的典型长相
const PROMO_LIKE_TOKEN = /^[A-Za-z]{3,}\d{1,3}$/;
const CURRENCY_BEFORE = /(?:[$¥€£₹₩￥]|\b(?:usd|eur|cny|rmb|hkd|jpy))\s?$/i;
const UNIT_LIKE_TOKEN = /^(?:\d+(?:st|nd|rd|th|px|pt|em|rem|ms|s|h|d|k|m|x|min|mins|hr|hrs|gb|mb|kb|fa|fps|hz|khz|mhz|ghz|mah|mp|kg|km|cm|mm|ml)|(?:v|ver|utf|ipv|mp|h|win|ios|web|covid|top|no|iso|rfc|sha|md|aes|rsa|es|http|ie|gpt|wifi)\d+)$/i;

const STRONG_KEYWORD = new RegExp(STRONG_KEYWORD_SOURCE, 'giu');
const STRONG_AFTER = new RegExp(STRONG_AFTER_SOURCE, 'iu');
const WEAK_KEYWORD = new RegExp(WEAK_KEYWORD_SOURCE, 'giu');
const INTENT = new RegExp(INTENT_SOURCE, 'iu');
const EXPIRY = new RegExp(EXPIRY_SOURCE, 'iu');
const NEGATIVE = new RegExp(NEGATIVE_SOURCE, 'giu');

const NAMED_ENTITIES = {
	amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ',
	ndash: '–', mdash: '—', hellip: '…', copy: '©', reg: '®', trade: '™'
};

function decodeEntities(text) {
	return text.replace(/&(#(?:x[\da-f]+|\d+)|[a-z]+);/gi, (entity, name) => {
		if (name[0] !== '#') return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
		const codePoint = name[1]?.toLowerCase() === 'x'
			? Number.parseInt(name.slice(2), 16)
			: Number.parseInt(name.slice(1), 10);
		try {
			return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : entity;
		} catch {
			return entity;
		}
	});
}

// 保留版式信息的 HTML 转文本：块级元素与单元格各占一行；
// 行内标签两侧都是数字时直接拼接（逐位包在 <span>/<b> 里的验证码），否则当作空格。
export function htmlToStructuredText(html) {
	if (!html) return '';
	const text = String(html)
		.replace(/<!--[\s\S]*?-->/g, ' ')
		.replace(/<(script|style|title|head|svg|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
		.replace(/<(?:br|hr)\b[^>]*>/gi, '\n')
		.replace(/<\/?(?:td|th)\b[^>]*>/gi, '\t')
		.replace(/<\/?(?:p|div|li|tr|h[1-6]|blockquote|section|article|table|tbody|thead|tfoot|ul|ol|center|pre|header|footer|main|dd|dt|dl|address|figure|form)\b[^>]*>/gi, '\n')
		.replace(/<[^>]*>/g, '\u0001');
	return decodeEntities(text)
		.replace(/(?<=\d)\u0001+(?=\d)/g, '')
		.replace(/\u0001+/g, ' ');
}

function normalize(text) {
	return String(text || '')
		.slice(0, MAX_SCAN_LENGTH * 2)
		.normalize('NFKC')
		.replace(/[\u200B-\u200F\uFEFF\u034F\u00AD\u2060]/g, '')
		.replace(/[\u00A0\u3000\u2000-\u200A\u202F]/g, ' ')
		.replace(/\r\n?/g, '\n')
		// 逐位分隔的验证码：2 6 1 9 5 2 / 每位一个单元格
		.replace(/(?<![^\s])(?:[A-Z0-9][ \t]{1,3}){3,7}[A-Z0-9](?![^\s])/g, (group) => (/\d/.test(group) ? group.replace(/[ \t]/g, '') : group))
		.replace(/\t/g, '\n')
		.replace(/[ \f\v]+/g, ' ')
		.replace(/ ?\n ?/g, '\n')
		.replace(/\n{2,}/g, '\n')
		// 链接与邮箱地址里的数字不是验证码，原位抹掉以保持其余位置不变
		.replace(/https?:\/\/[^\s<>"')\]]+/gi, (url) => ' '.repeat(url.length))
		.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, (addr) => ' '.repeat(addr.length))
		.slice(0, MAX_SCAN_LENGTH)
		.trim();
}

function isYearLike(code) {
	if (!/^\d{4}$/.test(code)) return false;
	const num = Number(code);
	return num >= 1990 && num <= 2039;
}

export function isValidCandidateCode(raw) {
	if (!raw || typeof raw !== 'string') return false;
	const code = raw.replace(/-/g, '').trim();
	if (code.length < 4 || code.length > 8) return false;
	if (/\s/.test(code)) return false;

	// 纯数字：排除明显年份（1990-2039）
	if (/^\d+$/.test(code)) return !isYearLike(code);

	// 字母数字混合：必须同时包含至少一个数字，避免误把纯英文词当验证码
	if (!/\d/.test(code)) return false;
	if (STOP_WORDS.has(code.toUpperCase())) return false;
	return /^[A-Za-z0-9]+$/.test(code);
}

function collectCandidates(text) {
	const candidates = [];
	const taken = [];
	const overlaps = (start, end) => taken.some(([s, e]) => start < e && end > s);
	const add = (start, end, code, shape) => {
		if (overlaps(start, end)) return;
		taken.push([start, end]);
		candidates.push({ start, end, code, shape });
	};

	// G-123456 / FB-12345：前缀只是品牌标记，实际输入的是数字
	for (const m of text.matchAll(/(?<![A-Za-z0-9-])[A-Z]{1,3}-(\d{4,8})(?![A-Za-z0-9-])/g)) {
		add(m.index, m.index + m[0].length, m[1], 'digits');
	}
	// 123-456 / 123 456 / 1234-5678
	for (const m of text.matchAll(/(?<![A-Za-z0-9])(?<!\d[ -])(\d{3})[ -](\d{3})(?![A-Za-z0-9])(?![ -]\d)|(?<![A-Za-z0-9])(?<!\d[ -])(\d{4})[ -](\d{4})(?![A-Za-z0-9])(?![ -]\d)/g)) {
		add(m.index, m.index + m[0].length, (m[1] || m[3]) + (m[2] || m[4]), 'digits');
	}
	// X7K-9QP：大写字母数字分组
	for (const m of text.matchAll(/(?<![A-Za-z0-9-])([A-Z0-9]{3,4})-([A-Z0-9]{3,4})(?![A-Za-z0-9-])/g)) {
		add(m.index, m.index + m[0].length, m[1] + m[2], /\d/.test(m[0]) ? 'mixed' : 'letters');
	}
	for (const m of text.matchAll(/(?<![A-Za-z0-9])[A-Za-z0-9]{4,8}(?![A-Za-z0-9])/g)) {
		if (!/\d/.test(m[0])) continue;
		add(m.index, m.index + m[0].length, m[0], /^\d+$/.test(m[0]) ? 'digits' : 'mixed');
	}
	return candidates;
}

function lastMatchEnd(regex, text) {
	let end = -1;
	regex.lastIndex = 0;
	for (const m of text.matchAll(regex)) {
		end = m.index + m[0].length;
	}
	return end;
}

function scoreCandidate(text, candidate, doc) {
	const { start, end, code, shape } = candidate;
	const prev = text[start - 1] || '';
	const next = text[end] || '';
	const before = text.slice(Math.max(0, start - 160), start);
	const after = text.slice(end, end + 120);

	// 形态排除：小数 / 日期 / 路径 / 参数 / 电话分段 / 金额 / 数量
	if ('-_/@=&?%+~\\'.includes(prev) && prev !== '') return -Infinity;
	if ('-_/@=&%+~\\'.includes(next) && next !== '') return -Infinity;
	if (/\d[.:]$/.test(before) || /^[.:]\d/.test(after)) return -Infinity;
	if (CURRENCY_BEFORE.test(before) || UNIT_AFTER.test(after)) return -Infinity;
	if (shape === 'mixed' && (STOP_WORDS.has(code.toUpperCase()) || UNIT_LIKE_TOKEN.test(code))) return -Infinity;

	const strongEnd = lastMatchEnd(STRONG_KEYWORD, before);
	const strongDistance = strongEnd === -1 ? Infinity : before.length - strongEnd;
	const strongAfter = STRONG_AFTER.test(after);

	if (isYearLike(code) && !(strongDistance <= 12 || strongAfter)) return -Infinity;

	const lineStart = text.lastIndexOf('\n', start - 1) + 1;
	const lineEndIndex = text.indexOf('\n', end);
	const line = text.slice(lineStart, lineEndIndex === -1 ? text.length : lineEndIndex);
	const standalone = line.replace(/[\s\p{P}\p{S}]/gu, '') === text.slice(start, end).replace(/[\s-]/g, '');

	// 纯字母分组（ABC-DEF）歧义大，只有独占一行且紧跟强关键词才考虑
	if (shape === 'letters' && !(standalone && strongDistance <= 80)) return -Infinity;

	let score = 0;

	if (strongDistance <= 30) score += 60;
	else if (strongDistance <= 80) score += 45;
	else if (strongDistance <= 160) score += 30;

	if (strongAfter) score += 60;

	if (strongDistance === Infinity && !strongAfter) {
		const weakEnd = lastMatchEnd(WEAK_KEYWORD, before);
		if (weakEnd !== -1 && before.length - weakEnd <= 40) score += 25;
		else {
			WEAK_KEYWORD.lastIndex = 0;
			const weakAfter = WEAK_KEYWORD.exec(after);
			if (weakAfter && weakAfter.index <= 30) score += 15;
		}
	}

	if (standalone) score += 25;

	if (shape === 'digits') {
		if (code.length === 6) score += 12;
		else if (code.length === 7) score += 3;
		else score += 6;
	} else if (/^[A-Z0-9]+$/.test(code) && code.length >= 5) {
		score += 6;
	} else if (/[a-z]/.test(code)) {
		score -= 15;
	}
	if (shape === 'mixed' && PROMO_LIKE_TOKEN.test(code)) score -= 30;

	if (EXPIRY.test(after) || EXPIRY.test(before.slice(-80))) score += 8;
	if (doc.intent) score += 12;
	if (doc.subjectStrong) score += 15;

	if (prev === '#') score -= 25;

	// 负面词必须是离候选最近的标签：“Zip code 94107”扣分，“Apple ID verification code is 123456”不扣
	const negativeEnd = lastMatchEnd(NEGATIVE, before);
	if (negativeEnd !== -1) {
		const negativeDistance = before.length - negativeEnd;
		const strongInBetween = strongDistance < negativeDistance;
		if (negativeDistance <= NEGATIVE_LABEL_REACH && !strongInBetween) score -= 50;
	}

	return score;
}

function bestCandidate(text, doc) {
	let best = null;
	for (const candidate of collectCandidates(text)) {
		const score = scoreCandidate(text, candidate, doc);
		if (score >= ACCEPT_SCORE && (!best || score > best.score)) {
			best = { code: candidate.code, score };
		}
	}
	return best;
}

/**
 * 从邮件主题与正文中提取验证码，未找到返回空字符串。
 * html 与 text 都会参与：HTML 能提供“独占一行/单元格”的版式信号，纯文本用于兜底。
 */
export function extractVerificationCode({ subject = '', text = '', html = '' } = {}) {
	const subjectText = normalize(subject);
	const bodies = [normalize(htmlToStructuredText(html)), normalize(text)].filter(Boolean);
	if (!subjectText && bodies.length === 0) return '';

	STRONG_KEYWORD.lastIndex = 0;
	const subjectStrong = STRONG_KEYWORD.test(subjectText);
	const doc = {
		subjectStrong,
		intent: INTENT.test(subjectText) || bodies.some((body) => INTENT.test(body))
	};

	let best = null;
	const sources = [
		// 主题自身不再叠加“主题含关键词”的加分，避免重复计分
		{ text: subjectText, doc: { ...doc, subjectStrong: false } },
		...bodies.map((body) => ({ text: body, doc }))
	];
	for (const source of sources) {
		if (!source.text) continue;
		const found = bestCandidate(source.text, source.doc);
		if (found && (!best || found.score > best.score)) best = found;
	}

	return best ? best.code : '';
}
