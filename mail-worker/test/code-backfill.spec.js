import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import codeBackfillService from '../src/service/code-backfill-service';

function fakeD1(db) {
	const prepare = (sql, args = []) => ({
		bind: (...values) => prepare(sql, values),
		run: async () => ({ meta: db.prepare(sql).run(...args) }),
		all: async () => ({ results: db.prepare(sql).all(...args) }),
		exec: () => db.prepare(sql).run(...args),
	});
	return { prepare, batch: async statements => statements.forEach(s => s.exec()) };
}

let db, c, store;

beforeEach(() => {
	db = new DatabaseSync(':memory:');
	store = new Map();
	db.exec(`CREATE TABLE email (email_id INTEGER PRIMARY KEY, subject TEXT, text TEXT, content TEXT,
		code TEXT NOT NULL DEFAULT '', type INTEGER NOT NULL DEFAULT 0)`);
	c = {
		env: {
			db: fakeD1(db),
			kv: { get: async k => store.get(k) ?? null, put: async (k, v) => store.set(k, v) },
		},
	};
});

afterEach(() => db.close());

const insert = (id, subject, text, extra = {}) =>
	db.prepare('INSERT INTO email (email_id, subject, text, content, code, type) VALUES (?, ?, ?, ?, ?, ?)')
		.run(id, subject, text, extra.content ?? '', extra.code ?? '', extra.type ?? 0);

describe('verification code backfill', () => {
	it('fills codes for old incoming mail that AI failed to recognize', async () => {
		insert(1, '你的临时 ChatGPT 登录代码', '输入此临时验证码以继续：\n\n099950\n\n未请求验证码？请忽略此邮件。');
		insert(2, '你的临时 OpenAI 登录代码', '输入此临时验证码以继续：019394', { code: '019394' });
		insert(3, 'Weekly newsletter', 'Nothing to verify here, see you next week.');
		insert(4, 'Your code', 'Your verification code is 482910', { type: 1 });
		insert(5, 'Sign in', '', { content: '<p>Your login code is <b>731942</b></p>' });

		const result = await codeBackfillService.run(c, { limit: 2, maxBatches: 10 });
		expect(result).toMatchObject({ done: true, updated: 2 });

		const codes = Object.fromEntries(db.prepare('SELECT email_id, code FROM email').all().map(r => [r.email_id, r.code]));
		expect(codes).toEqual({ 1: '099950', 2: '019394', 3: '', 4: '', 5: '731942' });
		expect(store.get('code_backfill:cursor')).toBe('done');

		// 跑完后不再扫描
		insert(6, 'Code', 'Your verification code is 112233');
		expect(await codeBackfillService.run(c)).toMatchObject({ processed: 0, done: true });
	});

	it('resumes from the saved cursor across runs', async () => {
		for (let i = 1; i <= 5; i++) insert(i, 'Code', `Your verification code is 10000${i}`);
		expect(await codeBackfillService.run(c, { limit: 2, maxBatches: 1 })).toMatchObject({ processed: 2, done: false });
		expect(store.get('code_backfill:cursor')).toBe('2');
		expect(await codeBackfillService.run(c, { limit: 2, maxBatches: 5 })).toMatchObject({ processed: 3, done: true });
		expect(db.prepare("SELECT COUNT(*) AS n FROM email WHERE code != ''").get().n).toBe(5);
	});
});
