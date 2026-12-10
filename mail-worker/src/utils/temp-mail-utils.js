import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);

const ADJECTIVES = [
	'swift', 'bright', 'calm', 'crisp', 'clear', 'lucky', 'sunny', 'fresh',
	'quiet', 'quick', 'neat', 'pure', 'cool', 'mint', 'soft', 'bold',
	'blue', 'jade', 'amber', 'coral', 'nova', 'echo', 'aero', 'pixel'
];

const NOUNS = [
	'fox', 'owl', 'lynx', 'hawk', 'deer', 'seal', 'wren', 'kite',
	'leaf', 'wave', 'star', 'mist', 'pine', 'reed', 'plum', 'fern',
	'box', 'drop', 'mail', 'post', 'spark', 'cloud', 'pulse', 'beam'
];

const ALPHANUM = 'abcdefghijklmnopqrstuvwxyz0123456789';

// 允许的预设有效期（分钟），0 表示永久
export const ALLOWED_TTL_MINUTES = [0, 10, 60, 1440, 10080];

function randomInt(max) {
	const arr = new Uint32Array(1);
	crypto.getRandomValues(arr);
	return arr[0] % max;
}

function randomDigits(len = 3) {
	let out = '';
	for (let i = 0; i < len; i++) {
		out += String(randomInt(10));
	}
	return out;
}

function randomAlphanum(len = 8) {
	let out = '';
	for (let i = 0; i < len; i++) {
		out += ALPHANUM[randomInt(ALPHANUM.length)];
	}
	return out;
}

const tempMailUtils = {
	generatePrefix({ style = 'readable', minLength = 0, forbidden = [] } = {}) {
		const targetMin = Math.max(Number(minLength) || 0, 6);
		const filterList = Array.isArray(forbidden) ? forbidden.filter(Boolean) : [];

		for (let attempt = 0; attempt < 15; attempt++) {
			let prefix = '';
			if (style === 'random') {
				prefix = randomAlphanum(Math.max(8, targetMin));
			} else {
				const adj = ADJECTIVES[randomInt(ADJECTIVES.length)];
				const noun = NOUNS[randomInt(NOUNS.length)];
				prefix = `${adj}-${noun}-${randomDigits(3)}`;
				if (prefix.length < targetMin) {
					prefix += randomAlphanum(targetMin - prefix.length);
				}
			}

			if (!filterList.some(word => prefix.includes(word))) {
				return prefix;
			}
		}

		// 兜底：使用长随机字符串
		return `tmp${randomAlphanum(Math.max(10, targetMin))}`;
	},

	pickRandom(list) {
		return list.length ? list[randomInt(list.length)] : undefined;
	},

	normalizeTtlMinutes(ttlMinutes, defaultMinutes = 1440) {
		if (ttlMinutes === undefined || ttlMinutes === null || ttlMinutes === '') {
			return defaultMinutes;
		}
		const n = Number(ttlMinutes);
		if (!Number.isFinite(n) || n < 0) {
			return defaultMinutes;
		}
		if (n === 0) return 0;
		// 限制范围：最短 10 分钟，最长 30 天
		return Math.min(Math.max(Math.round(n), 10), 43200);
	},

	calcExpireTime(ttlMinutes, fromDate = undefined) {
		const normalized = this.normalizeTtlMinutes(ttlMinutes, 0);
		if (normalized === 0) {
			return null;
		}
		return dayjs(fromDate).utc().add(normalized, 'minute').format('YYYY-MM-DD HH:mm:ss');
	},

	isExpired(expireTime, now = undefined) {
		if (!expireTime) return false;
		const exp = dayjs.utc(expireTime);
		if (!exp.isValid()) return false;
		return !exp.isAfter(dayjs(now).utc());
	},

	parseEnvDomains(rawDomain) {
		if (!rawDomain) return [];
		if (Array.isArray(rawDomain)) return rawDomain.filter(Boolean);
		if (typeof rawDomain === 'string') {
			try {
				const parsed = JSON.parse(rawDomain);
				return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
			} catch {
				return [];
			}
		}
		return [];
	}
};

export default tempMailUtils;
