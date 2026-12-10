const encoder = new TextEncoder();

const PBKDF2_PREFIX = 'pbkdf2$';
// workerd 不接受超过 100000 轮的 PBKDF2。
const PBKDF2_ITERATIONS = 100000;

function toBase64(buffer) {
	return btoa(String.fromCharCode(...new Uint8Array(buffer)));
}

// 取 [0, n) 内的均匀随机整数，拒绝采样避免取模偏差。
function randomIndex(n) {
	const limit = 256 - 256 % n;
	const byte = new Uint8Array(1);
	do {
		crypto.getRandomValues(byte);
	} while (byte[0] >= limit);
	return byte[0] % n;
}

const saltHashUtils = {

	generateSalt(length = 16) {
		const array = new Uint8Array(length);
		crypto.getRandomValues(array);
		return btoa(String.fromCharCode(...array));
	},

	async hashPassword(password) {
		const salt = this.generateSalt();
		const hash = await this.pbkdf2(password, salt, PBKDF2_ITERATIONS);
		return { salt, hash };
	},

	// 存储格式：pbkdf2$<轮数>$<base64>，轮数随哈希保存，便于以后调整。
	async pbkdf2(password, salt, iterations) {
		const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
		const bits = await crypto.subtle.deriveBits(
			{ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations },
			key,
			256
		);
		return PBKDF2_PREFIX + iterations + '$' + toBase64(bits);
	},

	// 旧版单轮 SHA-256，只用于校验并升级历史哈希。
	async genHashPassword(password, salt) {
		const data = encoder.encode(salt + password);
		const hashBuffer = await crypto.subtle.digest('SHA-256', data);
		return toBase64(hashBuffer);
	},

	async verifyPassword(inputPassword, salt, storedHash) {
		if (typeof inputPassword !== 'string' || typeof salt !== 'string' || typeof storedHash !== 'string') {
			return false;
		}
		if (storedHash.startsWith(PBKDF2_PREFIX)) {
			const iterations = Number(storedHash.slice(PBKDF2_PREFIX.length).split('$')[0]);
			if (!Number.isInteger(iterations) || iterations < 1 || iterations > PBKDF2_ITERATIONS) {
				return false;
			}
			return this.safeEqual(await this.pbkdf2(inputPassword, salt, iterations), storedHash);
		}
		return this.safeEqual(await this.genHashPassword(inputPassword, salt), storedHash);
	},

	needsRehash(storedHash) {
		return typeof storedHash !== 'string' || !storedHash.startsWith(PBKDF2_PREFIX + PBKDF2_ITERATIONS + '$');
	},

	// 常量时间比较，避免通过耗时差异推断内容。
	safeEqual(a, b) {
		if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
			return false;
		}
		let diff = 0;
		for (let i = 0; i < a.length; i++) {
			diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
		}
		return diff === 0;
	},

	genRandomPwd(length = 16) {
		const groups = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!#$%*+-_.'];
		const alphabet = groups.join('');
		const pick = chars => chars[randomIndex(chars.length)];
		// 每类字符至少一个，其余从全集补齐后洗牌。
		const result = groups.map(pick);
		while (result.length < length) {
			result.push(pick(alphabet));
		}
		for (let i = result.length - 1; i > 0; i--) {
			const j = randomIndex(i + 1);
			[result[i], result[j]] = [result[j], result[i]];
		}
		return result.join('');
	}
};

export default saltHashUtils;
