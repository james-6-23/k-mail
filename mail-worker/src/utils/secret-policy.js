// 密钥强度下限：至少 32 位、至少 12 种不同字符，且不是文档里的占位写法。
export function isSecureSecret(secret) {
	return typeof secret === 'string'
		&& secret.length >= 32
		&& new Set(secret).size >= 12
		&& !/(?:\$\{[^}]*\}|<[^>]+>|your[-_ ]|change[-_ ]?me|example)/i.test(secret);
}
