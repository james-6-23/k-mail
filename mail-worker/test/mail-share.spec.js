import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import mailShareService from '../src/service/mail-share-service';
import permService from '../src/service/perm-service';
import app from '../src/hono/webs';
import { dbInit } from '../src/init/init';

// 用内存 SQLite 模拟 D1 的 prepare / bind / run / first / all / batch。
function fakeD1(db) {
	const prepare = (sql, args = []) => ({
		bind: (...values) => prepare(sql, values),
		run: async () => ({ success: true, meta: db.prepare(sql).run(...args) }),
		first: async () => db.prepare(sql).get(...args) || null,
		all: async () => ({ results: db.prepare(sql).all(...args) }),
		exec: () => db.prepare(sql).run(...args),
	});
	return {
		prepare,
		batch: async statements => {
			db.exec('BEGIN');
			try {
				statements.forEach(s => s.exec());
				db.exec('COMMIT');
			} catch (e) {
				db.exec('ROLLBACK');
				throw e;
			}
		},
	};
}

let db, c, perms;

beforeEach(() => {
	db = new DatabaseSync(':memory:');
	perms = ['account:share'];
	db.exec(`
		CREATE TABLE user (user_id INTEGER PRIMARY KEY, email TEXT, status INTEGER DEFAULT 0, is_del INTEGER DEFAULT 0);
		CREATE TABLE account (account_id INTEGER PRIMARY KEY, user_id INTEGER, email TEXT, is_del INTEGER DEFAULT 0, expire_time TEXT);
		CREATE TABLE email (email_id INTEGER PRIMARY KEY, account_id INTEGER, user_id INTEGER,
			name TEXT DEFAULT 'Sender', send_email TEXT DEFAULT 'sender@example.org', subject TEXT DEFAULT 'Code',
			code TEXT DEFAULT '123456', to_email TEXT DEFAULT 'box@example.com', create_time TEXT DEFAULT CURRENT_TIMESTAMP,
			type INTEGER DEFAULT 0, is_del INTEGER DEFAULT 0, content TEXT DEFAULT '<p>PRIVATE BODY</p>', text TEXT DEFAULT 'Preview text');
		CREATE TABLE attachments (att_id INTEGER PRIMARY KEY, email_id INTEGER, account_id INTEGER, user_id INTEGER,
			key TEXT, filename TEXT, size INTEGER, type INTEGER DEFAULT 0);
		INSERT INTO user (user_id, email) VALUES (1, 'owner@example.com'), (2, 'other@example.com');
		INSERT INTO account (account_id, user_id, email) VALUES (10, 1, 'box@example.com'), (11, 1, 'second@example.com'), (20, 2, 'other@example.com');
		INSERT INTO email (email_id, account_id, user_id, subject) VALUES (1, 10, 1, 'Before share');
	`);
	c = {
		env: { db: fakeD1(db), admin: 'admin@example.com' },
		req: { header: () => '203.0.113.9' },
	};
	vi.spyOn(permService, 'userPermKeys').mockImplementation(async () => perms);
});

afterEach(() => {
	vi.restoreAllMocks();
	db.close();
});

const create = (hours = 1, accountId = 10) => mailShareService.create(c, { accountId, hours }, 1);

describe('mailbox share links', () => {
	it('stores only a token digest and returns only incoming mail received after sharing', async () => {
		const link = await create();
		expect(link.token).toMatch(/^[a-f0-9]{64}$/);
		expect(link.expiresAt - link.createdAt).toBe(3600_000);

		const stored = db.prepare('SELECT * FROM mail_share').get();
		expect(JSON.stringify(stored)).not.toContain(link.token);

		db.exec(`
			INSERT INTO email (email_id, account_id, user_id) VALUES (2, 10, 1);
			INSERT INTO email (email_id, account_id, user_id, type) VALUES (3, 10, 1, 1);
			INSERT INTO email (email_id, account_id, user_id, text, code) VALUES (4, 10, 1, '', '');
			INSERT INTO email (email_id, account_id, user_id) VALUES (5, 11, 1);
			INSERT INTO email (email_id, account_id, user_id) VALUES (6, 20, 2);
			INSERT INTO email (email_id, account_id, user_id, is_del) VALUES (7, 10, 1, 1);
		`);

		const data = await mailShareService.read(c, { token: link.token });
		expect(data.email).toBe('box@example.com');
		expect(data.createdAt).toBe(link.createdAt);
		expect(data.list.map(item => item.emailId)).toEqual([4, 2]);
		expect(data.list[0].listText).toBe('PRIVATE BODY');
		expect(data.list[1].listText).toBe('Preview text');
		expect(data.list[0]).not.toHaveProperty('content');
		expect(data.list[0]).not.toHaveProperty('userId');

		const newer = await mailShareService.read(c, { token: link.token, after: 2 });
		expect(newer.list.map(item => item.emailId)).toEqual([4]);

		const listed = await mailShareService.list(c, { accountId: 10 }, 1);
		expect(listed).toHaveLength(1);
		expect(JSON.stringify(listed)).not.toContain(link.token);
	});

	it('returns content and regular attachments only for shared mail', async () => {
		const link = await create();
		db.exec(`
			INSERT INTO email (email_id, account_id, user_id) VALUES (2, 10, 1);
			INSERT INTO attachments (att_id, email_id, account_id, user_id, key, filename, size, type) VALUES
				(1, 2, 10, 1, 'attachments/a.pdf', 'a.pdf', 10, 0),
				(2, 2, 10, 1, 'attachments/inline.png', 'inline.png', 10, 1);
		`);

		const mail = await mailShareService.content(c, { token: link.token, emailId: 2 });
		expect(mail.content).toContain('PRIVATE BODY');
		expect(mail.attList.map(att => att.filename)).toEqual(['a.pdf']);

		await expect(mailShareService.content(c, { token: link.token, emailId: 1 })).rejects.toMatchObject({ code: 404 });
	});

	it('stops working after revoke, expiry, deletion, ban or losing the permission', async () => {
		const revoked = await create();
		await mailShareService.revoke(c, { shareId: revoked.shareId }, 1);
		await expect(mailShareService.read(c, { token: revoked.token })).rejects.toMatchObject({ code: 404 });

		const expired = await create();
		db.prepare('UPDATE mail_share SET expires_at = ? WHERE share_id = ?').run(Date.now() - 1, expired.shareId);
		await expect(mailShareService.read(c, { token: expired.token })).rejects.toMatchObject({ code: 404 });

		const noPerm = await create();
		perms = [];
		await expect(mailShareService.read(c, { token: noPerm.token })).rejects.toMatchObject({ code: 404 });
		perms = ['account:share'];

		const tempExpired = await create(1, 11);
		db.exec(`UPDATE account SET expire_time = datetime('now', '-1 minute') WHERE account_id = 11`);
		await expect(mailShareService.read(c, { token: tempExpired.token })).rejects.toMatchObject({ code: 404 });

		const deleted = await create();
		db.exec('UPDATE account SET is_del = 1 WHERE account_id = 10');
		db.exec('UPDATE account SET is_del = 0 WHERE account_id = 10');
		await expect(mailShareService.read(c, { token: deleted.token })).rejects.toMatchObject({ code: 404 });

		const banned = await create();
		db.exec('UPDATE user SET status = 1 WHERE user_id = 1');
		db.exec('UPDATE user SET status = 0 WHERE user_id = 1');
		await expect(mailShareService.read(c, { token: banned.token })).rejects.toMatchObject({ code: 404 });
	});

	it('uses the temporary mailbox expiry when it comes before the link expiry', async () => {
		db.exec(`UPDATE account SET expire_time = datetime('now', '+10 minutes') WHERE account_id = 10`);
		const link = await create(24);
		const data = await mailShareService.read(c, { token: link.token });
		expect(data.expiresAt).toBeLessThan(link.expiresAt);
		expect(data.expiresAt - Date.now()).toBeLessThanOrEqual(600_000);
	});

	it('validates input and limits active links', async () => {
		await expect(create(0)).rejects.toThrow(/1 and 168/);
		await expect(create(169)).rejects.toThrow(/1 and 168/);
		await expect(create(1.5)).rejects.toThrow(/1 and 168/);
		await expect(mailShareService.create(c, { accountId: 20, hours: 1 }, 1)).rejects.toThrow(/does not belong/);
		await expect(mailShareService.read(c, { token: 'x'.repeat(64) })).rejects.toMatchObject({ code: 404 });

		for (let i = 0; i < 10; i++) await create();
		await expect(create()).rejects.toThrow(/at most 10 active links/);
	});

	it('does not let another user revoke a link', async () => {
		const link = await create();
		await mailShareService.revoke(c, { shareId: link.shareId }, 2);
		await expect(mailShareService.read(c, { token: link.token })).resolves.toMatchObject({ email: 'box@example.com' });
	});
});

describe('mailbox share migration', () => {
	it('adds the permission group and key once', async () => {
		db.exec(`CREATE TABLE perm (perm_id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, perm_key TEXT,
			pid INTEGER NOT NULL DEFAULT 0, type INTEGER NOT NULL DEFAULT 2, sort INTEGER);
			INSERT INTO perm (perm_id, name, perm_key, pid, type, sort) VALUES (36, '密钥删除', 'reg-key:delete', 33, 2, 2);`);
		await dbInit.v3_8DB(c);
		await dbInit.v3_8DB(c);
		const rows = db.prepare(`SELECT perm_id, name, perm_key, pid FROM perm WHERE perm_id > 36 ORDER BY perm_id`).all();
		expect(rows).toHaveLength(2);
		expect(rows[1]).toMatchObject({ name: '分享收件箱', perm_key: 'account:share', pid: rows[0].perm_id });
	});
});

describe('mailbox share routes', () => {
	const call = (path, body) => app.fetch(new Request('https://mail.example' + path, {
		method: body ? 'POST' : 'GET',
		headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' },
		...(body ? { body: JSON.stringify(body) } : {}),
	}), c.env);

	it('serves read without login and keeps management behind login', async () => {
		const link = await create();
		const read = await call('/mail-share/read', { token: link.token });
		expect(read.headers.get('Referrer-Policy')).toBe('no-referrer');
		expect((await read.json()).code).toBe(200);

		const list = await call('/mail-share/list?accountId=10');
		expect((await list.json()).code).toBe(401);
		const createResp = await call('/mail-share/create', { accountId: 10, hours: 1 });
		expect((await createResp.json()).code).toBe(401);
	});
});
