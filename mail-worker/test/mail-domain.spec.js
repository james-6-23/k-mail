import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import settingService from '../src/service/setting-service';
import mailDomainService, { normalizeDomain } from '../src/service/mail-domain-service';
import mailDomainStore from '../src/utils/mail-domain-store';
import KvConst from '../src/const/kv-const';

function fakeD1(db) {
	const prepare = (sql, args = []) => ({
		bind: (...values) => prepare(sql, values),
		run: async () => ({ success: true, meta: db.prepare(sql).run(...args) }),
		first: async () => db.prepare(sql).get(...args) || null,
		all: async () => ({ results: db.prepare(sql).all(...args) }),
	});
	return { prepare };
}

function fakeKV() {
	const map = new Map();
	return {
		get: async (key, opts) => {
			const value = map.get(key);
			if (value == null) return null;
			return opts?.type === 'json' ? JSON.parse(value) : value;
		},
		put: async (key, value) => void map.set(key, value),
		delete: async key => void map.delete(key),
	};
}

let db, c, store;
const newContext = () => {
	const values = new Map();
	return { env: { db: fakeD1(db), kv: store, domain: '["example.com","Example2.com"]' }, get: k => values.get(k), set: (k, v) => values.set(k, v) };
};
const writeSetting = async extraDomains => store.put(KvConst.SETTING, JSON.stringify({ emailPrefixFilter: '', translateProviders: '[]', extraDomains }));

beforeEach(async () => {
	db = new DatabaseSync(':memory:');
	db.exec(`CREATE TABLE account (account_id INTEGER PRIMARY KEY, email TEXT, is_del INTEGER NOT NULL DEFAULT 0);
		INSERT INTO account (email) VALUES ('a@example.com'), ('b@example.com'), ('c@new.com');`);
	store = fakeKV();
	await writeSetting([]);
	c = newContext();
	// refresh 读数据库原始行；这里只模拟把后台域名写回设置缓存
	vi.spyOn(settingService, 'refresh').mockImplementation(async ctx => {
		await writeSetting((await mailDomainStore.list(ctx)).map(row => row.domain));
	});
	vi.stubGlobal('fetch', vi.fn(async url => new Response(JSON.stringify(
		String(url).includes('name=new.com')
			? { Answer: [{ type: 15, data: '13 route1.mx.cloudflare.net.' }, { type: 15, data: '24 route2.mx.cloudflare.net.' }] }
			: String(url).includes('name=other.com') ? { Answer: [{ type: 15, data: '10 mx.other-host.com.' }] } : {}
	))));
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	db.close();
});

describe('邮箱域名', () => {
	it('部署变量和后台添加的域名合并，大小写不敏感', async () => {
		await writeSetting(['new.com', 'example.com']);
		expect(await settingService.domains(c)).toEqual(['example.com', 'example2.com', 'new.com']);
		expect(await settingService.hasDomain(c, 'x@NEW.com')).toBe(true);
		expect(await settingService.hasDomain(c, 'x@nope.com')).toBe(false);
	});

	it('没有部署变量时只用后台添加的域名；都没有时报错', async () => {
		c.env.domain = undefined;
		await expect(settingService.query(c)).rejects.toThrow();
		await writeSetting(['new.com']);
		c = { ...newContext(), env: { ...newContext().env, domain: undefined } };
		expect(await settingService.domains(c)).toEqual(['new.com']);
	});

	it('添加：规范化输入、校验格式和重复，并检查 MX 是否接入 Cloudflare 邮件路由', async () => {
		expect(normalizeDomain(' https://New.com/path ')).toBe('new.com');
		await expect(mailDomainService.add(c, 'not a domain')).rejects.toThrow();
		await expect(mailDomainService.add(c, '@example.com')).rejects.toThrow();

		expect(await mailDomainService.add(c, 'https://new.com/')).toEqual({
			domain: 'new.com',
			mx: { status: 'ok', records: ['route1.mx.cloudflare.net', 'route2.mx.cloudflare.net'] },
		});
		expect(await settingService.domains(newContext())).toContain('new.com');
		expect((await mailDomainService.checkMx('other.com')).status).toBe('other');
		expect((await mailDomainService.checkMx('empty.com')).status).toBe('none');
	});

	it('列表带来源和邮箱数；部署配置里的域名不能删除', async () => {
		await mailDomainService.add(c, 'new.com');
		const list = await mailDomainService.list(newContext());
		expect(list).toEqual([
			{ domain: 'example.com', source: 'env', createdAt: 0, accounts: 2 },
			{ domain: 'example2.com', source: 'env', createdAt: 0, accounts: 0 },
			expect.objectContaining({ domain: 'new.com', source: 'admin', accounts: 1 }),
		]);
		await expect(mailDomainService.remove(newContext(), 'example.com')).rejects.toThrow();
		await mailDomainService.remove(newContext(), 'new.com');
		expect(await settingService.domains(newContext())).toEqual(['example.com', 'example2.com']);
	});
});
