import ipaddr from 'ipaddr.js';

// 只接受单个地址。IPv4 必须是四段十进制，IPv6 不接受本地网卡标识。
function addressKey(value) {
	if (typeof value !== 'string') return null;
	const ip = value.trim();
	if (!ip || ip.length > 45 || ip.includes('%')) return null;
	if (!ip.includes(':')) return ipaddr.IPv4.isValidFourPartDecimal(ip) ? ip : null;
	if (ip.includes('.') && !ipaddr.IPv4.isValidFourPartDecimal(ip.slice(ip.lastIndexOf(':') + 1))) return null;
	return ipaddr.process(ip).toString();
}

// 控制台 JSON 绑定是数组，文本绑定需要先解析。只有删除变量才关闭限制。
export function ipAllowed(whitelist, clientIp) {
	if (whitelist === undefined) return true;
	try {
		const entries = typeof whitelist === 'string' ? JSON.parse(whitelist) : whitelist;
		if (!Array.isArray(entries) || !entries.length) return false;
		const client = addressKey(clientIp);
		if (!client) return false;
		let matched = false;
		for (const entry of entries) {
			const address = addressKey(entry);
			if (!address) return false;
			if (address === client) matched = true;
		}
		return matched;
	} catch {
		return false;
	}
}
