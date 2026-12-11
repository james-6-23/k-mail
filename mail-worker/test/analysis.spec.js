import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { and } from 'drizzle-orm';
import email from '../src/entity/email';
import orm from '../src/entity/orm';
import emailService from '../src/service/email-service';
import analysisService from '../src/service/analysis-service';
import { analysisPeriod, sqlTime } from '../src/service/analysis-period';

const now = Date.parse('2026-06-08T04:00:00Z');
const params = { view: 'dashboard', timeZone: 'Asia/Shanghai', range: '7' };

describe('analytics periods', () => {
	it('uses local midnight, excludes today, and aligns partial-day comparisons', () => {
		const week = analysisPeriod('7', 'Asia/Shanghai', now);
		expect(week.current[0]).toEqual(['2026-05-31 16:00:00', '2026-06-01 16:00:00']);
		expect(week.until).toBe('2026-06-07 16:00:00');
		expect(week.previous.at(-1)[1]).toBe(week.from);
		const today = analysisPeriod('today', 'Asia/Kathmandu', now);
		expect(today.from).toBe('2026-06-07 18:15:00');
		expect(today.previous.at(-1)[1]).toBe('2026-06-07 04:00:01');
		expect(today.current).toHaveLength(10);
		const rolling = analysisPeriod('24h', 'UTC', now);
		expect(rolling.current).toHaveLength(24);
		expect(rolling.from).toBe('2026-06-07 04:00:01');
		expect(rolling.until).toBe('2026-06-08 04:00:01');
	});

	it('handles DST instead of applying a fixed offset across the entire window', () => {
		const zone = 'America/New_York';
		const march = analysisPeriod('7', zone, Date.parse('2026-03-10T15:00:00Z'));
		expect(march.current[5]).toEqual(['2026-03-08 05:00:00', '2026-03-09 04:00:00']);
		expect(march.clock[0][1]).toBe('2026-03-08 07:00:00');
		const november = analysisPeriod('7', zone, Date.parse('2026-11-02T15:00:00Z'));
		expect(november.current.at(-1)).toEqual(['2026-11-01 04:00:00', '2026-11-02 05:00:00']);
		expect(() => analysisPeriod('7', 'Unknown/Zone')).toThrow();
		expect(() => analysisPeriod('999', 'UTC')).toThrow();
	});
});

describe('dashboard and exact drilldown', () => {
	let db, c;
	beforeEach(() => {
		vi.spyOn(Date, 'now').mockReturnValue(now);
		db = new DatabaseSync(':memory:');
		db.exec(`
			CREATE TABLE user (user_id INTEGER PRIMARY KEY, is_del INTEGER DEFAULT 0, create_time TEXT);
			CREATE TABLE account (account_id INTEGER PRIMARY KEY, email TEXT, is_del INTEGER, expire_time TEXT);
			CREATE TABLE email (email_id INTEGER PRIMARY KEY, account_id INTEGER, type INTEGER, status INTEGER,
				name TEXT, send_email TEXT, to_email TEXT, code TEXT DEFAULT '', create_time TEXT, is_del INTEGER DEFAULT 0);
			CREATE INDEX idx_email_create_time ON email(create_time);
			CREATE INDEX idx_email_type_create_time ON email(type, create_time);
			INSERT INTO user(create_time) VALUES ('2026-05-30 10:00:00'), ('2026-06-03 11:00:00');
			INSERT INTO account VALUES (1,'a@site.test',0,NULL), (2,'b@two.test',0,'2026-06-09 03:59:00'),
				(3,'c@two.test',0,'2026-06-08 03:59:00'), (4,'d@site.test',1,NULL);
			INSERT INTO email(account_id,type,status,name,send_email,to_email,code,create_time) VALUES
				(1,0,0,'A','a@origin.test','a@site.test','','2026-05-31 15:59:59'),
				(1,0,0,'A','a@origin.test','a+tag@site.test','321','2026-05-31 16:00:00'),
				(1,0,0,'A longer','a@origin.test.net','a@SITE.test','','2026-06-07 15:59:59'),
				(2,0,0,'A','a@ORIGIN.test','b@two.test','','2026-06-07 13:00:00'),
				(0,0,7,'B','b@other.test','unknown@site.test','','2026-06-07 05:00:00'),
				(0,0,7,'B','b@other.test','unknown2@site.test','','2026-06-07 06:00:00'),
				(1,0,6,'A','a@origin.test','a@site.test','','2026-06-07 09:00:00'),
				(1,0,0,'A','a@origin.test','a@site.test','','2026-06-07 16:00:00');
		`);
		for (const status of [1, 2, 3, 4, 5, 8]) {
			db.prepare("INSERT INTO email(account_id,type,status,create_time) VALUES (1,1,?,'2026-06-04 10:00:00')").run(status);
		}
		const prepare = (sql, args = []) => ({
			bind: (...values) => prepare(sql, values),
			all: async () => ({ results: db.prepare(sql).all(...args) })
		});
		const kv = new Map();
		c = {
			get: () => ({ envDomains: ['site.test'], extraDomains: ['idle.test'], subWorkers: [{ domains: ['two.test'] }] }),
			env: {
				db: { prepare, batch: vi.fn(stmts => Promise.all(stmts.map(stmt => stmt.all()))) },
				kv: { get: async key => kv.get(key), put: async (key, data) => kv.set(key, JSON.parse(data)) }
			}
		};
	});

	afterEach(() => {
		vi.restoreAllMocks();
		db.close();
	});

	it('excludes incomplete writes, separates delivery outcomes and counts active addresses only once', async () => {
		const report = await analysisService.echarts(c, params);
		expect(report.summary).toEqual({ received: 5, sent: 2, active: 2, users: 1 });
		expect(report.previous).toEqual({ received: 1, sent: 0, active: 1, users: 1 });
		expect(report.delivery).toEqual({ total: 6, delivered: 1, submitted: 1, bounced: 1, delayed: 1, failed: 1, complaints: 1, other: 0 });
		expect(report.mailboxes).toEqual({ permanent: 1, temporary: 1, expired: 1, expiring: 1, activeVolume: 3 });
		expect(report.unassigned).toBe(2);
		expect(report.codes).toBe(1);
		expect(report.series).toHaveLength(7);
		expect(report.accounts.map(row => row.accountId)).toEqual([1, 2]);
		expect(report.domains).toMatchObject([
			{ domain: 'site.test', source: 'main', received: 4, active: 1, accounts: 1, codes: 1 },
			{ domain: 'two.test', source: 'sub', received: 1, active: 1, accounts: 1 },
			{ domain: 'idle.test', source: 'main', received: 0, active: 0, accounts: 0 }
		]);
		expect(report.hours).toContainEqual({ weekday: 1, hour: 0, received: 1, sent: 0 });
		expect(c.env.db.batch).toHaveBeenCalledTimes(1);
		const volume = await analysisService.echarts(c, { ...params, view: 'domain', domain: 'site.test', at: now });
		expect(volume).toEqual([1, 0, 0, 0, 0, 0, 3]);
	});

	it('matches exact sender groups, recipient domains, aliases and delivery states in the admin list', async () => {
		const report = await analysisService.echarts(c, params);
		function detailCount(type, metric, match) {
			const conditions = emailService.allEmailListFilters({ type, metric, match, startDate: report.from,
				endDate: sqlTime(Date.parse(report.until.replace(' ', 'T') + 'Z') - 1000) });
			const query = orm(c).select({ id: email.emailId }).from(email).where(and(...conditions)).toSQL();
			return db.prepare(query.sql).all(...query.params).length;
		}
		for (const item of report.accounts) expect(detailCount('receive', 'mailbox', item.accountId)).toBe(item.total);
		for (const item of report.senders) expect(detailCount('receive', 'sender', item.name)).toBe(item.total);
		for (const item of report.origins) expect(detailCount('receive', 'origin', item.name)).toBe(item.total);
		for (const item of report.domains) expect(detailCount('receive', 'domain', item.domain)).toBe(item.received);
		expect(detailCount('receive', 'unassigned')).toBe(report.unassigned);
		expect(detailCount('send', 'sent')).toBe(report.summary.sent);
		for (const cell of report.hours) {
			const target = `${cell.weekday}:${String(cell.hour).padStart(2, '0')}@Asia/Shanghai`;
			expect(detailCount('receive', 'hour', target)).toBe(cell.received);
			expect(detailCount('send', 'hour', target)).toBe(cell.sent);
		}
		for (const key of Object.keys(report.delivery).filter(key => key !== 'total')) {
			expect(detailCount('send', key)).toBe(report.delivery[key]);
		}
	});

	it('preserves the snapshot timestamp on cache hits and recomputes when explicitly refreshed', async () => {
		c.env.analysis_cache = true;
		const request = { ...params, range: 'today' };
		const first = await analysisService.echarts(c, request);
		expect(first.summary.received).toBe(1);
		vi.spyOn(Date, 'now').mockReturnValue(now + 5000);
		db.exec("INSERT INTO email(account_id,type,status,to_email,create_time) VALUES(1,0,0,'a@site.test','2026-06-08 04:00:03')");
		expect(await analysisService.echarts(c, request)).toMatchObject({ generatedAt: now, cached: true, summary: { received: 1 } });
		expect(await analysisService.echarts(c, { ...request, refresh: '1' }))
			.toMatchObject({ generatedAt: now + 5000, cached: false, summary: { received: 2 } });
		expect(c.env.db.batch).toHaveBeenCalledTimes(2);
	});
});
