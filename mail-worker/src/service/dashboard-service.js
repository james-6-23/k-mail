import { dashboardRows, domainTraffic } from '../dao/dashboard-dao';
import { analysisPeriod } from './analysis-period';
import settingService from './setting-service';
import BizError from '../error/biz-error';

function sum(rows, field) {
	return rows.reduce((total, row) => total + (row[field] ?? 0), 0);
}

function buildDomains(settings, mailboxes, sources) {
	const rows = new Map();
	function get(domain) {
		if (!rows.has(domain)) {
			rows.set(domain, { domain, source: 'history', accounts: 0, active: 0, received: 0, codes: 0 });
		}
		return rows.get(domain);
	}
	for (const sub of settings.subWorkers || []) {
		for (const domain of sub.domains) get(domain).source = 'sub';
	}
	for (const domain of [...(settings.envDomains || []), ...(settings.extraDomains || [])]) get(domain).source = 'main';
	for (const item of mailboxes) {
		const row = get(item.domain);
		row.accounts = item.permanent + item.temporary;
		row.active = item.active;
	}
	for (const item of sources) {
		if (item.kind !== 'recipient' || !item.name) continue;
		const row = get(item.name);
		row.received = item.total;
		row.codes = item.codes;
	}
	return [...rows.values()].sort((a, b) => b.received - a.received || a.domain.localeCompare(b.domain));
}

function points(bounds, traffic, users, offset = 0) {
	return bounds.map(([from, until], index) => {
		const row = traffic.get(index + offset);
		return {
			from, until, received: row?.received ?? 0, sent: row?.sent ?? 0,
			active: row?.active ?? 0, users: users.get(index + offset) ?? 0
		};
	});
}

function metrics(series, active) {
	return { received: sum(series, 'received'), sent: sum(series, 'sent'), users: sum(series, 'users'), active };
}

async function queryDashboard(c, period) {
	const [[traffic, users, boxes, sources, accounts, hours, [retained]], settings] = await Promise.all([
		dashboardRows(c.env.db, period), settingService.query(c)
	]);
	const offset = period.previous.length;
	const bySlot = new Map(traffic.map(row => [row.slot, row]));
	const userCounts = new Map(users.map(row => [row.slot, row.users]));
	const series = points(period.current, bySlot, userCounts, offset);
	const prior = points(period.previous, bySlot, userCounts);
	const current = traffic.filter(row => row.slot >= offset);
	const summary = metrics(series, sum(boxes, 'active'));
	const delivery = {
		total: sum(current, 'attempts'), delivered: sum(current, 'delivered'),
		bounced: sum(current, 'bounced'), delayed: sum(current, 'delayed'),
		complaints: sum(current, 'complaints'), failed: sum(current, 'failed')
	};
	const ranking = kind => sources.filter(row => row.kind === kind).map(({ name, total }) => ({ name, total }));
	return {
		range: period.range, timeZone: period.timeZone, from: period.from, until: period.until,
		series, prior, summary, previous: metrics(prior, sum(boxes, 'previousActive')),
		userBase: userCounts.get(-1) ?? 0, retained,
		codes: sum(current, 'codes'), unassigned: sum(current, 'unassigned'),
		delivery: {
			...delivery, submitted: summary.sent - delivery.delivered,
			other: delivery.total - summary.sent - delivery.failed - delivery.bounced - delivery.delayed - delivery.complaints
		},
		mailboxes: {
			permanent: sum(boxes, 'permanent'), temporary: sum(boxes, 'temporary'),
			expired: sum(boxes, 'expired'), expiring: sum(boxes, 'expiring'),
			activeVolume: sum(boxes, 'activeVolume')
		},
		domains: buildDomains(settings, boxes, sources),
		senders: ranking('sender'), origins: ranking('origin'), accounts, hours
	};
}

// 与旧版定时预热的 key 隔离。只有实际访问的时区与窗口才会写入，过期后自动淘汰。
export async function dashboard(c, params, cacheEnabled) {
	const now = Date.now();
	if (params.view === 'domain') {
		const at = Number(params.at);
		const domain = String(params.domain || '').toLowerCase();
		if (!domain || domain.length > 253 || !Number.isSafeInteger(at) || at > now || now - at > 86_400_000) {
			throw new BizError('Invalid domain or expired snapshot', 400);
		}
		const period = analysisPeriod(params.range, params.timeZone, at);
		const rows = await domainTraffic(c.env.db, period, domain);
		const counts = new Map(rows.map(row => [row.slot, row.received]));
		return period.current.map((_, i) => counts.get(i) ?? 0);
	}

	const period = analysisPeriod(params.range, params.timeZone, now);
	const key = `analytics:v2:${period.timeZone}:${period.range}`;
	const ttl = period.range === 'today' || period.range === '24h' ? 60 : 600;
	if (cacheEnabled && params.refresh !== '1') {
		const cached = await c.env.kv.get(key, { type: 'json' });
		if (cached && now - cached.generatedAt < ttl * 1000 && (period.range === '24h' || cached.from === period.from)) {
			return { ...cached, cached: true };
		}
	}
	const report = { ...await queryDashboard(c, period), generatedAt: now, cached: false };
	if (cacheEnabled) {
		// 即使 KV 写入暂时不可用，也应返回本次已成功生成的快照。
		await c.env.kv.put(key, JSON.stringify(report), { expirationTtl: ttl })
			.catch(error => console.warn('Analytics cache write failed', error.message));
	}
	return report;
}
