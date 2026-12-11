import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import emailService from '../src/service/email-service';
import { dbInit } from '../src/init/init';
import { recoverReceived, saveReceived } from '../src/service/receive-service';
import accountService from '../src/service/account-service';
import starService from '../src/service/star-service';
import attService from '../src/service/att-service';
import subWorkerStore from '../src/utils/sub-worker-store';

function createFakeD1(db) {
	const prepare = (sql, args = []) => {
		const stmt = {
			bind: (...values) => prepare(sql, values),
			all: async () => ({ results: db.prepare(sql).all(...args), success: true }),
			raw: async () => {
				const prepared = db.prepare(sql);
				const rows = prepared.all(...args);
				const cols = prepared.columns().map((col) => col.name);
				return rows.map((row) => cols.map((col) => row[col]));
			},
			first: async () => db.prepare(sql).get(...args) ?? null,
			run: async () => ({ meta: db.prepare(sql).run(...args), success: true }),
			_exec: () => db.prepare(sql).all(...args),
		};
		return stmt;
	};
	return {
		prepare,
		batch: async statements => {
			db.exec('BEGIN');
			try {
				const rows = statements.map(s => ({ results: s._exec(), success: true }));
				db.exec('COMMIT');
				return rows;
			} catch (e) {
				db.exec('ROLLBACK');
				throw e;
			}
		},
	};
}

let db;
let c;

beforeEach(async () => {
	db = new DatabaseSync(':memory:');
	db.exec(`
		CREATE TABLE account (
			account_id INTEGER PRIMARY KEY AUTOINCREMENT,
			email TEXT NOT NULL,
			name TEXT NOT NULL DEFAULT '',
			status INTEGER NOT NULL DEFAULT 0,
			latest_email_time TEXT,
			create_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
			user_id INTEGER NOT NULL,
			is_del INTEGER NOT NULL DEFAULT 0,
			all_receive INTEGER NOT NULL DEFAULT 0,
			sort INTEGER NOT NULL DEFAULT 0,
			expire_time TEXT,
			is_temp INTEGER NOT NULL DEFAULT 0
		);
		CREATE TABLE email (
			email_id INTEGER PRIMARY KEY AUTOINCREMENT,
			send_email TEXT,
			name TEXT,
			sender_email TEXT NOT NULL DEFAULT '',
			account_id INTEGER NOT NULL,
			user_id INTEGER NOT NULL,
			subject TEXT,
			code TEXT NOT NULL DEFAULT '',
			text TEXT,
			content TEXT,
			cc TEXT DEFAULT '[]',
			bcc TEXT DEFAULT '[]',
			recipient TEXT,
			to_email TEXT NOT NULL DEFAULT '',
			to_name TEXT NOT NULL DEFAULT '',
			in_reply_to TEXT DEFAULT '',
			relation TEXT DEFAULT '',
			message_id TEXT DEFAULT '',
			type INTEGER NOT NULL DEFAULT 0,
			status INTEGER NOT NULL DEFAULT 0,
			resend_email_id TEXT,
			message TEXT,
			unread INTEGER NOT NULL DEFAULT 0,
			create_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
			is_del INTEGER NOT NULL DEFAULT 0
		);
		CREATE TABLE star (
			star_id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			email_id INTEGER NOT NULL,
			create_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
		CREATE TABLE attachments (
			att_id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			email_id INTEGER NOT NULL,
			account_id INTEGER NOT NULL,
			key TEXT NOT NULL,
			filename TEXT,
			mime_type TEXT,
			size INTEGER,
			disposition TEXT,
			related TEXT,
			content_id TEXT,
			encoding TEXT,
			create_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
			status INTEGER NOT NULL DEFAULT 0,
			type INTEGER NOT NULL DEFAULT 0
		);
		CREATE INDEX idx_email_list_user ON email(user_id, type, is_del, email_id);
		CREATE INDEX idx_email_list_account ON email(user_id, account_id, type, is_del, email_id);
	`);

	c = { env: { db: createFakeD1(db) } };
	await dbInit.v3_9DB(c);

	// 账号 1、2 正常，账号 3 已软删
	db.prepare(`INSERT INTO account (account_id, email, user_id, is_del) VALUES (1, 'a@test.com', 1, 0)`).run();
	db.prepare(`INSERT INTO account (account_id, email, user_id, is_del) VALUES (2, 'b@test.com', 1, 0)`).run();
	db.prepare(`INSERT INTO account (account_id, email, user_id, is_del) VALUES (3, 'deleted@test.com', 1, 1)`).run();

	const insertEmail = db.prepare(`
		INSERT INTO email (email_id, account_id, user_id, subject, text, content, to_email, send_email, name, type, unread, is_del)
		VALUES (?, ?, 1, ?, '', '', 'a@test.com', 'sender@ext.com', 'Sender', ?, ?, ?)
	`);

	// 账号 1：共 10 封收件，其中旧的 6 封（id 1..6）未读，最新的 4 封（id 7..10）已读
	for (let id = 1; id <= 10; id++) {
		insertEmail.run(id, 1, `acc1-${id}`, 0, id <= 6 ? 0 : 1, 0);
	}
	// 账号 2：共 4 封收件，其中 3 封未读（id 11..13），1 封已读（id 14）
	for (let id = 11; id <= 14; id++) {
		insertEmail.run(id, 2, `acc2-${id}`, 0, id <= 13 ? 0 : 1, 0);
	}
	// 已软删邮件（id 15，未读，不应计入）
	insertEmail.run(15, 1, 'deleted-mail', 0, 0, 1);
	// 已软删账号的邮件（id 16，未读，不应计入）
	insertEmail.run(16, 3, 'deleted-acc-mail', 0, 0, 0);
	// 已发送邮件（id 17，unread=0，不应计入收件未读）
	insertEmail.run(17, 1, 'sent-mail', 1, 0, 0);
});

afterEach(() => {
	vi.restoreAllMocks();
	db.close();
});

describe('mailbox paging, summary and delivery', () => {
	it('keeps the legacy array and restores a mailbox outside the first page only for its owner', async () => {
		db.exec("INSERT INTO account (account_id, email, user_id) VALUES (4, 'private@example.com', 2)");
		expect((await accountService.list(c, { size: 30 }, 1)).map(a => a.accountId)).toEqual([1, 2]);
		const page = await accountService.list(c, { paged: 1, size: 1, focus: 2 }, 1);
		expect(page).toMatchObject({ more: true, counts: { all: 2, temp: 0 }, selected: { accountId: 2 } });
		expect((await accountService.list(c, { paged: 1, size: 1, focus: 4 }, 1)).selected).toBeFalsy();
		const next = await accountService.list(c, { paged: 1, size: 1, accountId: 1, lastSort: 0 }, 1);
		expect(next).toMatchObject({ more: false, list: [{ accountId: 2 }] });
	});

	it('omits bodies and attachment keys in summaries, retaining links, stars and attachment counts', async () => {
		const html = '<a href="https://test.com/verify?id=123">Verify email</a>';
		db.prepare('UPDATE email SET content = ? WHERE email_id = 10').run(html);
		db.exec(`INSERT INTO attachments(user_id, email_id, account_id, key) VALUES (1, 10, 1, 'key');
			INSERT INTO star(user_id, email_id) VALUES (1, 10)`);
		const page = await emailService.list(c, { accountId: 1, size: 1, summary: 1 }, 1);
		const starred = await starService.list(c, { size: 10, summary: 1 }, 1);
		for (const row of [page.list[0], starred.list[0]]) {
			expect(row).toMatchObject({ isStar: 1, accountId: 1, attCount: 1, listText: 'Verify email', actionLink: { kind: 'verify' } });
			expect(row).not.toHaveProperty('content');
			expect(row).not.toHaveProperty('text');
			expect(row).not.toHaveProperty('attList');
		}
		expect(page.latestEmail.emailId).toBe(10);
		expect(await emailService.detail(c, 10, 1)).toMatchObject({ content: html, attList: [{ key: 'key' }] });
		await expect(emailService.detail(c, 10, 2)).rejects.toThrow();
		await expect(emailService.detail(c, 15, 1)).rejects.toThrow();
		await expect(emailService.detail(c, 16, 1)).rejects.toThrow();
	});

	it('drains more than 50 new emails in order without skipping any; legacy latest remains descending', async () => {
		for (let i = 0; i < 65; i++) db.exec('INSERT INTO email(user_id, account_id) VALUES (1,1)');
		const params = { accountId: 1, allReceive: 0, emailId: 17 };
		expect((await emailService.latest(c, params, 1))[0].emailId).toBe(82);
		const first = await emailService.latest(c, { ...params, forward: 1, summary: 1 }, 1);
		const second = await emailService.latest(c, { ...params, forward: 1, summary: 1, emailId: first.at(-1).emailId }, 1);
		expect([...first, ...second].map(m => m.emailId)).toEqual(Array.from({ length: 65 }, (_, i) => 18 + i));
	});

	it('recovers interrupted deliveries without resurrecting deletions or touching recent writes', async () => {
		db.exec(`UPDATE email SET is_del = 1, status = 6 WHERE email_id IN (1,2);
			UPDATE email SET create_time = datetime('now', '-1 hour') WHERE email_id = 1`);
		await recoverReceived(c);
		expect(db.prepare('SELECT status, is_del FROM email WHERE email_id IN (1,2,15) ORDER BY email_id').all())
			.toEqual([{ status: 0, is_del: 0 }, { status: 6, is_del: 1 }, { status: 0, is_del: 1 }]);
	});

	it('commits attachments, message and sub-worker progress once and rolls back a bad batch', async () => {
		await subWorkerStore.ensure(c);
		db.exec("INSERT INTO sub_worker (id, url, api_token, last_sync_at, created_at) VALUES (1, 'example', 'test', 10, 1)");
		const params = { accountId: 1, userId: 1, content: 'body' };
		const source = { id: 1, cursor: 7, owner: 10 };
		vi.spyOn(attService, 'uploadReceived').mockResolvedValue(new Set());
		await expect(saveReceived(c.env, params, [{ key: null }], source)).rejects.toThrow();
		expect((await subWorkerStore.get(c, 1)).cursor).toBe(0);
		const saved = await saveReceived(c.env, params, Array.from({ length: 7 }, (_, i) => ({ key: `file-${i}` })), source);
		expect((await emailService.detail(c, saved.emailId, 1)).attList).toHaveLength(7);
		await expect(saveReceived(c.env, params, [], source)).rejects.toThrow();
		await expect(saveReceived(c.env, params, [], { ...source, owner: 9, cursor: 8 })).rejects.toThrow();
		expect(await subWorkerStore.get(c, 1)).toMatchObject({ cursor: 7, syncedTotal: 1 });
		expect(db.prepare("SELECT COUNT(*) AS n FROM email WHERE content = 'body'").get().n).toBe(1);
	});

	it('keeps good attachments on direct delivery but leaves the source copy pending on sync failure', async () => {
		const attachments = [{ key: 'ok' }, { key: 'missing' }];
		const params = { accountId: 1, userId: 1, content: 'partial' };
		vi.spyOn(attService, 'uploadReceived').mockResolvedValue(new Set(['missing']));
		await expect(saveReceived(c.env, params, attachments, { id: 1, owner: 1, cursor: 1 })).rejects.toThrow('Attachment');
		const saved = await saveReceived(c.env, params, attachments);
		expect(await emailService.detail(c, saved.emailId, 1)).toMatchObject({
			message: 'attachment_upload_failed', content: 'partial', attList: [{ key: 'ok' }]
		});
		expect(db.prepare("SELECT COUNT(*) AS n FROM email WHERE content = 'partial'").get().n).toBe(1);
	});
});

describe('emailService.list unread total & unread filter', () => {
	it('returns full unreadTotal across all pages for unified inbox even when page 1 only has part of them', async () => {
		const page1 = await emailService.list(
			c,
			{ accountId: 1, allReceive: 1, emailId: 0, size: 5, type: 0, full: 1 },
			1
		);
		// 最新 5 封：14(已读), 13(未读), 12(未读), 11(未读), 10(已读) -> 当页仅 3 封未读
		expect(page1.list.map((m) => m.emailId)).toEqual([14, 13, 12, 11, 10]);
		expect(page1.list.filter((m) => m.unread === 0)).toHaveLength(3);
		// 全量统计：有效收件 14 封，其中全部未读 6 + 3 = 9 封（不含已删邮件/已删账号/已发送）
		expect(page1.total).toBe(14);
		expect(page1.unreadTotal).toBe(9);

		// 翻页 skipMeta=1 不再重复统计
		const page2 = await emailService.list(
			c,
			{ accountId: 1, allReceive: 1, emailId: 10, size: 5, type: 0, full: 1, skipMeta: 1 },
			1
		);
		expect(page2.list.map((m) => m.emailId)).toEqual([9, 8, 7, 6, 5]);
		expect(page2.total).toBeNull();
		expect(page2.unreadTotal).toBeNull();
	});

	it('returns full unreadTotal for a single account even when page 1 has zero unread emails', async () => {
		// 账号 1 最新 4 封（10, 9, 8, 7）全已读，未读的 6 封在更早的页里
		const page1 = await emailService.list(
			c,
			{ accountId: 1, allReceive: 0, emailId: 0, size: 4, type: 0, full: 1 },
			1
		);
		expect(page1.list.map((m) => m.emailId)).toEqual([10, 9, 8, 7]);
		expect(page1.list.filter((m) => m.unread === 0)).toHaveLength(0);
		expect(page1.total).toBe(10);
		expect(page1.unreadTotal).toBe(6);
	});

	it('filters unread=0 directly on the server with pagination while keeping scope total and unreadTotal', async () => {
		const unreadPage1 = await emailService.list(
			c,
			{ accountId: 1, allReceive: 0, emailId: 0, size: 4, type: 0, full: 1, unread: 0 },
			1
		);
		// 虽然最新 4 封都是已读，unread=0 仍直接返回最新的 4 封未读邮件
		expect(unreadPage1.list.map((m) => m.emailId)).toEqual([6, 5, 4, 3]);
		expect(unreadPage1.total).toBe(10);
		expect(unreadPage1.unreadTotal).toBe(6);

		const unreadPage2 = await emailService.list(
			c,
			{ accountId: 1, allReceive: 0, emailId: 3, size: 4, type: 0, full: 1, unread: 0, skipMeta: 1 },
			1
		);
		expect(unreadPage2.list.map((m) => m.emailId)).toEqual([2, 1]);
		expect(unreadPage2.unreadTotal).toBeNull();
	});

	it('returns unreadTotal = 0 for sent emails', async () => {
		const sent = await emailService.list(
			c,
			{ accountId: 1, allReceive: 0, emailId: 0, size: 10, type: 1, full: 1 },
			1
		);
		expect(sent.total).toBe(1);
		expect(sent.unreadTotal).toBe(0);
	});

	it('uses the unread partial indexes for unread count and unread listing queries', () => {
		const unifiedPlan = db
			.prepare(
				`EXPLAIN QUERY PLAN SELECT count(*) FROM email INNER JOIN account ON account.account_id = email.account_id
				 WHERE email.user_id = 1 AND email.type = 0 AND email.is_del = 0 AND account.is_del = 0 AND email.unread = 0`
			)
			.all()
			.map((r) => r.detail)
			.join('\n');
		expect(unifiedPlan).toContain('idx_email_unread_user');

		const accountPlan = db
			.prepare(
				`EXPLAIN QUERY PLAN SELECT email.email_id FROM email INNER JOIN account ON account.account_id = email.account_id
				 WHERE email.user_id = 1 AND email.account_id = 1 AND email.type = 0 AND email.is_del = 0 AND account.is_del = 0 AND email.unread = 0
				 ORDER BY email.email_id DESC LIMIT 30`
			)
			.all()
			.map((r) => r.detail)
			.join('\n');
		expect(accountPlan).toContain('idx_email_unread_account');
	});
});
