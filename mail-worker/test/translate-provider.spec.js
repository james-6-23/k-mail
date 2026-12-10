import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import translateProviderService from '../src/service/translate-provider-service';
import settingService from '../src/service/setting-service';
import { parseProviders } from '../src/utils/translate-utils';
import { dbInit } from '../src/init/init';

function fakeD1(db) {
	const prepare = (sql, args = []) => ({
		bind: (...values) => prepare(sql, values),
		run: async () => ({ success: true, meta: db.prepare(sql).run(...args) }),
		first: async () => db.prepare(sql).get(...args) || null,
		all: async () => ({ results: db.prepare(sql).all(...args) }),
	});
	return { prepare };
}

let db, c;
const stored = () => parseProviders(db.prepare('SELECT translate_providers AS p FROM setting').get().p);

beforeEach(() => {
	db = new DatabaseSync(':memory:');
	db.exec(`CREATE TABLE setting (title TEXT, translate_base_url TEXT NOT NULL DEFAULT '', translate_api_key TEXT NOT NULL DEFAULT '',
		translate_model TEXT NOT NULL DEFAULT ''); INSERT INTO setting (title) VALUES ('K-Mail');`);
	c = { env: { db: fakeD1(db) } };
});

afterEach(() => {
	vi.restoreAllMocks();
	db.close();
});

describe('v4_2DB 迁移', () => {
	it('把原来的单个接口配置迁移为列表第一项，并清空旧字段', async () => {
		db.exec(`UPDATE setting SET translate_base_url = 'https://api.deepseek.com/v1', translate_api_key = 'sk-old', translate_model = 'deepseek-chat'`);
		await dbInit.v4_2DB(c);
		expect(stored()).toEqual([{ id: 'default', name: 'api.deepseek.com', baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-old', model: 'deepseek-chat', enabled: true }]);
		expect(db.prepare('SELECT translate_base_url AS u FROM setting').get().u).toBe('');
		// 再跑一次不会重复迁移
		await dbInit.v4_2DB(c);
		expect(stored()).toHaveLength(1);
	});

	it('没有旧配置时列表为空', async () => {
		await dbInit.v4_2DB(c);
		expect(stored()).toEqual([]);
	});
});

describe('translateProviderService', () => {
	beforeEach(async () => {
		await dbInit.v4_2DB(c);
		vi.spyOn(settingService, 'query').mockImplementation(async () => ({ translateProviders: db.prepare('SELECT translate_providers AS p FROM setting').get().p }));
		vi.spyOn(settingService, 'refresh').mockImplementation(async () => {});
	});

	it('新增时校验地址和模型，名称默认取域名，返回脱敏的列表', async () => {
		await expect(translateProviderService.save(c, { baseUrl: '', model: 'm' })).rejects.toThrow();
		await expect(translateProviderService.save(c, { baseUrl: 'https://a.com/v1', model: '' })).rejects.toThrow();
		const list = await translateProviderService.save(c, { baseUrl: 'https://a.com/v1/', apiKey: 'sk-1234567890', model: 'm1' });
		expect(list).toEqual([expect.objectContaining({ name: 'a.com', baseUrl: 'https://a.com/v1', apiKey: 'sk-123******', model: 'm1', enabled: true })]);
		expect(stored()[0].apiKey).toBe('sk-1234567890');
	});

	it('编辑时密钥留空保持不变', async () => {
		const [{ id }] = await translateProviderService.save(c, { name: 'A', baseUrl: 'https://a.com/v1', apiKey: 'sk-keep', model: 'm1' });
		await translateProviderService.save(c, { id, name: 'A2', baseUrl: 'https://a.com/v1', apiKey: '', model: 'm2' });
		expect(stored()[0]).toMatchObject({ id, name: 'A2', model: 'm2', apiKey: 'sk-keep' });
		await expect(translateProviderService.save(c, { id: 'missing', baseUrl: 'https://a.com/v1', model: 'm' })).rejects.toThrow();
	});

	it('启停、排序、删除', async () => {
		await translateProviderService.save(c, { name: 'A', baseUrl: 'https://a.com/v1', model: 'm' });
		await translateProviderService.save(c, { name: 'B', baseUrl: 'https://b.com/v1', model: 'm' });
		await translateProviderService.save(c, { name: 'C', baseUrl: 'https://c.com/v1', model: 'm' });
		const [a, b, cc] = stored();

		await translateProviderService.toggle(c, { id: b.id, enabled: false });
		expect(stored()[1].enabled).toBe(false);

		await translateProviderService.sort(c, { ids: [cc.id, a.id] });
		expect(stored().map(item => item.name)).toEqual(['C', 'A', 'B']);

		await translateProviderService.remove(c, { id: a.id });
		expect(stored().map(item => item.name)).toEqual(['C', 'B']);
	});

	it('最多 10 个', async () => {
		for (let i = 0; i < 10; i++) await translateProviderService.save(c, { baseUrl: `https://p${i}.com/v1`, model: 'm' });
		await expect(translateProviderService.save(c, { baseUrl: 'https://x.com/v1', model: 'm' })).rejects.toThrow();
	});
});
