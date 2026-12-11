import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import settingService from './setting-service';
import mailDomainStore from '../utils/mail-domain-store';

/*
 * 邮箱域名管理：部署变量 domain 里的域名只读，后台可以再添加 / 删除域名。
 * 收信靠 Cloudflare 的邮件路由（Email Routing）把邮件交给本 Worker，需要在 Cloudflare 里自己配置；
 * 这里用 DNS 查询 MX 记录，提示这个域名是否已经接入了 Cloudflare 邮件路由。
 */

const DOMAIN_RE = /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const CLOUDFLARE_MX = /\.mx\.cloudflare\.net\.?$/i;

/** 用户可能粘贴 https://example.com/ 或 @example.com，统一成 example.com */
export function normalizeDomain(input) {
	return String(input || '')
		.trim()
		.toLowerCase()
		.replace(/^[a-z]+:\/\//, '')
		.replace(/^@/, '')
		.replace(/[/?#].*$/, '')
		.replace(/\.$/, '');
}

const mailDomainService = {

	/** 全部域名：来源（部署配置 / 后台添加）和使用中的邮箱数 */
	async list(c) {
		const setting = await settingService.query(c);
		const envDomains = setting.envDomains || [];
		const extra = await mailDomainStore.list(c);
		const rows = [
			...envDomains.map(domain => ({ domain, source: 'env', createdAt: 0 })),
			...extra.filter(row => !envDomains.includes(row.domain)).map(row => ({ ...row, source: 'admin' }))
		];
		// 收信子服务器提供的域名：只读，随子服务器的 domain 变量变化
		for (const sub of setting.subWorkers || []) {
			for (const domain of sub.domains || []) {
				if (!rows.some(row => row.domain === domain)) rows.push({ domain, source: 'sub', subName: sub.name, createdAt: 0 });
			}
		}
		const counts = await Promise.all(rows.map(row => c.env.db
			.prepare(`SELECT COUNT(*) AS n FROM account WHERE email LIKE ? AND is_del = 0`)
			.bind(`%@${row.domain}`).first()
			.then(r => Number(r?.n) || 0)
			.catch(() => 0)));
		return rows.map((row, i) => ({ ...row, accounts: counts[i] }));
	},

	async add(c, input) {
		const domain = normalizeDomain(input);
		if (!DOMAIN_RE.test(domain)) throw new BizError(t('domainInvalid'));
		if ((await settingService.domains(c).catch(() => [])).includes(domain)) throw new BizError(t('domainExists'));
		await mailDomainStore.add(c, domain);
		await settingService.refresh(c);
		return { domain, mx: await this.checkMx(domain) };
	},

	async remove(c, input) {
		const domain = normalizeDomain(input);
		const { envDomains = [], extraDomains = [], subWorkers = [] } = await settingService.query(c);
		if (envDomains.includes(domain)) throw new BizError(t('domainFromEnv'));
		if (!extraDomains.includes(domain) && subWorkers.some(sub => (sub.domains || []).includes(domain))) {
			throw new BizError(t('domainFromSub'));
		}
		const remaining = (await settingService.domains(c)).filter(item => item !== domain);
		if (remaining.length === 0) throw new BizError(t('domainLastOne'));
		await mailDomainStore.remove(c, domain);
		await settingService.refresh(c);
	},

	/**
	 * 查 MX 记录，判断是否已接入 Cloudflare 邮件路由。
	 * status：ok（MX 指向 Cloudflare）、other（指向别处）、none（没有 MX）、unknown（查询失败）
	 */
	async checkMx(input) {
		const domain = normalizeDomain(input);
		try {
			const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`, {
				headers: { accept: 'application/dns-json' },
				signal: AbortSignal.timeout(5000)
			});
			const json = await res.json();
			const records = (json.Answer || [])
				.filter(item => item.type === 15)
				.map(item => String(item.data || '').split(/\s+/).pop().replace(/\.$/, ''))
				.filter(Boolean);
			if (!records.length) return { status: 'none', records };
			return { status: records.every(host => CLOUDFLARE_MX.test(host)) ? 'ok' : 'other', records };
		} catch (e) {
			console.error('MX lookup failed:', e.message);
			return { status: 'unknown', records: [] };
		}
	}
};

export default mailDomainService;
