import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import emailService from '../src/service/email-service';
import settingService from '../src/service/setting-service';
import orm from '../src/entity/orm';
import email from '../src/entity/email';
import { eq } from 'drizzle-orm';

function fakeD1(db) {
	const prepare = (sql, args = []) => ({
		bind: (...values) => prepare(sql, values),
		run: async () => ({ success: true, meta: db.prepare(sql).run(...args) }),
		first: async () => db.prepare(sql).get(...args) || null,
		all: async () => ({ results: db.prepare(sql).all(...args) }),
		raw: async () => db.prepare(sql).all(...args).map(row => Object.values(row)),
	});
	return { prepare };
}

const ADMIN = 'admin@site.com';
let db, c;

beforeEach(() => {
	db = new DatabaseSync(':memory:');
	db.exec(`
		CREATE TABLE user (user_id INTEGER PRIMARY KEY, email TEXT NOT NULL, type INTEGER NOT NULL DEFAULT 1, password TEXT NOT NULL DEFAULT '',
			salt TEXT NOT NULL DEFAULT '', status INTEGER NOT NULL DEFAULT 0, create_time TEXT, active_time TEXT, create_ip TEXT, active_ip TEXT,
			os TEXT, browser TEXT, device TEXT, sort TEXT DEFAULT 0, send_count TEXT DEFAULT 0, reg_key_id INTEGER NOT NULL DEFAULT 0, is_del INTEGER NOT NULL DEFAULT 0);
		CREATE TABLE role (role_id INTEGER PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL DEFAULT '', description TEXT, ban_email TEXT NOT NULL DEFAULT '',
			ban_email_type INTEGER NOT NULL DEFAULT 0, avail_domain TEXT DEFAULT '', sort INTEGER, is_default INTEGER DEFAULT 0,
			create_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, user_id INTEGER, send_count INTEGER, send_type TEXT DEFAULT 'count', account_count INTEGER);
		CREATE TABLE account (account_id INTEGER PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', status INTEGER NOT NULL DEFAULT 0,
			latest_email_time TEXT, create_time TEXT, user_id INTEGER NOT NULL, all_receive INTEGER NOT NULL DEFAULT 0, sort INTEGER NOT NULL DEFAULT 0,
			is_del INTEGER NOT NULL DEFAULT 0, expire_time TEXT, is_temp INTEGER NOT NULL DEFAULT 0);
		CREATE TABLE email (email_id INTEGER PRIMARY KEY AUTOINCREMENT, send_email TEXT, name TEXT, sender_email TEXT NOT NULL DEFAULT '',
			account_id INTEGER NOT NULL, user_id INTEGER NOT NULL, subject TEXT, code TEXT NOT NULL DEFAULT '', text TEXT, content TEXT,
			cc TEXT DEFAULT '[]', bcc TEXT DEFAULT '[]', recipient TEXT, to_email TEXT NOT NULL DEFAULT '', to_name TEXT NOT NULL DEFAULT '',
			in_reply_to TEXT DEFAULT '', relation TEXT DEFAULT '', message_id TEXT DEFAULT '', type INTEGER NOT NULL DEFAULT 0,
			status INTEGER NOT NULL DEFAULT 0, resend_email_id TEXT, message TEXT, unread INTEGER NOT NULL DEFAULT 0,
			create_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, is_del INTEGER NOT NULL DEFAULT 0);
		-- 普通用户角色只允许 site.com；管理员的用户行在数据库里也挂着这个角色
		INSERT INTO role (role_id, name, avail_domain) VALUES (1, '普通用户', 'site.com');
		INSERT INTO user (user_id, email, type) VALUES (1, '${ADMIN}', 1), (2, 'bob@site.com', 1);
		INSERT INTO account (account_id, email, user_id) VALUES
			(10, '${ADMIN}', 1), (11, 'extra@newdomain.com', 1), (20, 'bob@site.com', 2), (21, 'bob@newdomain.com', 2);
		-- 发件记录
		INSERT INTO email (email_id, send_email, name, account_id, user_id, subject, text, content, type, status)
			VALUES (100, '${ADMIN}', 'admin', 10, 1, 'Hi', 'hello', '<p>hello</p>', 1, 1);
	`);
	c = { env: { db: fakeD1(db), admin: ADMIN } };
	vi.spyOn(settingService, 'query').mockImplementation(async () => ({ noRecipient: 0 }));
});

afterEach(() => {
	vi.restoreAllMocks();
	db.close();
});

// 与线上一致：发件记录是 drizzle 查出的驼峰字段对象
const sentRow = () => orm(c).select().from(email).where(eq(email.emailId, 100)).get();
const sent = () => db.prepare('SELECT * FROM email WHERE email_id = 100').get();
const inbox = (accountId) => db.prepare('SELECT * FROM email WHERE account_id = ? AND type = 0').all(accountId);

describe('站内邮件投递', () => {
	it('邮箱属于站点管理员时，不受其角色的可用域名限制', async () => {
		await emailService.HandleOnSiteEmail(c, ['extra@newdomain.com'], await sentRow(), []);
		expect(inbox(11)).toHaveLength(1);
		expect(sent()).toMatchObject({ status: 2, message: '' });
	});

	it('普通用户的邮箱不在角色可用域名内时照常拒收', async () => {
		await emailService.HandleOnSiteEmail(c, ['bob@newdomain.com'], await sentRow(), []);
		expect(inbox(21)).toHaveLength(0);
		const row = sent();
		expect(row.status).toBe(3);
		expect(JSON.parse(row.message).message).toContain('not authorized to use this domain');
	});

	it('普通用户在可用域名内的邮箱正常收信', async () => {
		await emailService.HandleOnSiteEmail(c, ['bob@site.com'], await sentRow(), []);
		expect(inbox(20)).toHaveLength(1);
		expect(sent().status).toBe(2);
	});
});
