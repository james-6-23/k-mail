import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import translateService from '../src/service/translate-service';
import translateCacheService from '../src/service/translate-cache-service';
import settingService from '../src/service/setting-service';
import {
	cleanOutput,
	normalizeBaseUrl,
	resolveProvider,
	splitChunks,
	translateAvailable,
	DEFAULT_WORKERS_AI_MODEL
} from '../src/utils/translate-utils';

function fakeD1(db) {
	const prepare = (sql, args = []) => ({
		bind: (...values) => prepare(sql, values),
		run: async () => ({ success: true, meta: db.prepare(sql).run(...args) }),
		first: async () => db.prepare(sql).get(...args) || null,
		all: async () => ({ results: db.prepare(sql).all(...args) }),
	});
	return { prepare };
}

const apiSetting = (extra = {}) => ({
	aiTranslate: 0,
	translateBaseUrl: 'https://llm.example.com/v1',
	translateApiKey: 'sk-test',
	translateModel: 'demo-model',
	translateFallbackAi: 1,
	translateDailyLimit: 50,
	...extra,
});

describe('translate-utils', () => {
	it('splitChunks 不超过上限，拼回去与原文一致', () => {
		const text = Array.from({ length: 80 }, (_, i) => `line ${i} `.repeat(8)).join('\n');
		const chunks = splitChunks(text, 500);
		expect(chunks.length).toBeGreaterThan(1);
		chunks.forEach(chunk => expect(chunk.length).toBeLessThanOrEqual(500));
		expect(chunks.join('\n')).toBe(text);
	});

	it('splitChunks 单行过长时硬切', () => {
		const chunks = splitChunks('x'.repeat(1250), 500);
		expect(chunks.map(c => c.length)).toEqual([500, 500, 250]);
	});

	it('cleanOutput 去掉推理过程和代码块', () => {
		expect(cleanOutput('<think>hmm</think>\n你好')).toBe('你好');
		expect(cleanOutput('```\n你好\n世界\n```')).toBe('你好\n世界');
		expect(cleanOutput(null)).toBe('');
	});

	it('normalizeBaseUrl 去掉末尾斜杠，拒绝非 http 地址', () => {
		expect(normalizeBaseUrl(' https://api.example.com/v1/ ')).toBe('https://api.example.com/v1');
		expect(normalizeBaseUrl('')).toBe('');
		expect(() => normalizeBaseUrl('ftp://x')).toThrow();
		expect(() => normalizeBaseUrl('api.example.com')).toThrow();
	});

	it('resolveProvider：接口优先，未配置时按开关回退 Workers AI', () => {
		const env = { ai: {} };
		expect(resolveProvider(env, apiSetting())).toMatchObject({ type: 'api', model: 'demo-model' });
		expect(resolveProvider(env, apiSetting({ translateBaseUrl: '', translateFallbackAi: 0 })))
			.toEqual({ type: 'workers-ai', model: DEFAULT_WORKERS_AI_MODEL });
		expect(resolveProvider({ ai: {}, ai_translate_model: '@cf/x' }, apiSetting({ translateModel: '', translateFallbackAi: 0 })).model)
			.toBe('@cf/x');
		expect(resolveProvider(env, apiSetting({ translateBaseUrl: '', translateFallbackAi: 1 }))).toBeNull();
		expect(resolveProvider({}, apiSetting({ translateBaseUrl: '', translateFallbackAi: 0 }))).toBeNull();
	});

	it('translateAvailable 需要开关打开且有可用服务', () => {
		expect(translateAvailable({}, apiSetting())).toBe(true);
		expect(translateAvailable({}, apiSetting({ aiTranslate: 1 }))).toBe(false);
		expect(translateAvailable({}, apiSetting({ translateBaseUrl: '' }))).toBe(false);
		expect(translateAvailable({}, {})).toBe(false);
	});
});

describe('translateService', () => {
	let db, c, setting, fetchMock;

	beforeEach(() => {
		db = new DatabaseSync(':memory:');
		db.exec(`
			CREATE TABLE email (email_id INTEGER PRIMARY KEY, user_id INTEGER, subject TEXT, text TEXT, content TEXT, is_del INTEGER DEFAULT 0);
			INSERT INTO email (email_id, user_id, subject, text, content) VALUES
				(1, 1, 'Hi', 'Hello\nWorld', ''),
				(2, 1, 'Html only', '', '<p>From <b>HTML</b></p>'),
				(3, 2, 'Other', 'Not yours', '');
			INSERT INTO email (email_id, user_id, subject, text, is_del) VALUES (4, 1, 'Deleted', 'x', 1);
		`);
		c = { env: { db: fakeD1(db) }, req: { header: () => '203.0.113.9' } };
		setting = apiSetting();
		vi.spyOn(settingService, 'query').mockImplementation(async () => setting);
		fetchMock = vi.fn(async (url, init) => {
			const { messages } = JSON.parse(init.body);
			return new Response(JSON.stringify({ choices: [{ message: { content: `[T] ${messages[1].content}` } }] }));
		});
		vi.stubGlobal('fetch', fetchMock);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		db.close();
	});

	const cacheRows = () => db.prepare('SELECT COUNT(*) AS n FROM translate_cache').get().n;

	it('userEmail 只能取自己未删除的邮件', async () => {
		expect((await translateService.userEmail(c, 1, 1)).subject).toBe('Hi');
		await expect(translateService.userEmail(c, 3, 1)).rejects.toThrow();
		await expect(translateService.userEmail(c, 4, 1)).rejects.toThrow();
		await expect(translateService.userEmail(c, 'abc', 1)).rejects.toThrow();
	});

	it('调用 OpenAI 兼容接口翻译主题和正文，并写入缓存', async () => {
		const email = await translateService.userEmail(c, 1, 1);
		const data = await translateService.translate(c, email, 'zh', null);
		expect(data).toMatchObject({ subject: '[T] Hi', text: '[T] Hello\nWorld', truncated: false, cached: false, lang: 'zh' });
		expect(fetchMock).toHaveBeenCalledTimes(2);
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://llm.example.com/v1/chat/completions');
		expect(init.headers.Authorization).toBe('Bearer sk-test');
		expect(JSON.parse(init.body).messages[0].content).toContain('Simplified Chinese');

		const again = await translateService.translate(c, email, 'zh', null);
		expect(again).toMatchObject({ subject: '[T] Hi', cached: true });
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it('没有纯文本时从 HTML 提取', async () => {
		const email = await translateService.userEmail(c, 2, 1);
		const data = await translateService.translate(c, email, 'en', null);
		expect(data.text).toBe('[T] From HTML');
	});

	it('超长正文截断并分段', async () => {
		const text = Array.from({ length: 400 }, (_, i) => `Paragraph ${i} `.repeat(5)).join('\n');
		const data = await translateService.translate(c, { emailId: 9, subject: '', text, content: '' }, 'zh', null);
		expect(data.truncated).toBe(true);
		const inputs = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).messages[1].content);
		expect(inputs.length).toBeGreaterThan(1);
		inputs.forEach(input => expect(input.length).toBeLessThanOrEqual(3000));
		expect(inputs.join('\n').length).toBeLessThanOrEqual(15000);
	});

	it('每日次数用完后返回 429，命中缓存不计次数', async () => {
		setting = apiSetting({ translateDailyLimit: 1 });
		const quota = { scope: 'translate-user', subject: 1 };
		const first = await translateService.userEmail(c, 1, 1);
		await translateService.translate(c, first, 'zh', quota);
		await translateService.translate(c, first, 'zh', quota);
		const second = await translateService.userEmail(c, 2, 1);
		await expect(translateService.translate(c, second, 'zh', quota)).rejects.toMatchObject({ code: 429 });
		// 不同用户单独计数
		await translateService.translate(c, second, 'zh', { scope: 'translate-user', subject: 2 });
	});

	it('上限为 0 表示不限次数', async () => {
		setting = apiSetting({ translateDailyLimit: 0 });
		const quota = { scope: 'translate-user', subject: 1 };
		await translateService.translate(c, await translateService.userEmail(c, 1, 1), 'zh', quota);
		await translateService.translate(c, await translateService.userEmail(c, 2, 1), 'zh', quota);
	});

	it('关闭、未配置、语言不支持时报错', async () => {
		const email = await translateService.userEmail(c, 1, 1);
		await expect(translateService.translate(c, email, 'fr', null)).rejects.toThrow();
		setting = apiSetting({ aiTranslate: 1 });
		await expect(translateService.translate(c, email, 'zh', null)).rejects.toThrow();
		setting = apiSetting({ translateBaseUrl: '' });
		await expect(translateService.translate(c, email, 'zh', null)).rejects.toThrow();
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('接口报错时抛出业务错误，不写缓存', async () => {
		fetchMock.mockImplementation(async () => new Response('{"error":"bad key"}', { status: 401 }));
		const email = await translateService.userEmail(c, 1, 1);
		await expect(translateService.translate(c, email, 'zh', null)).rejects.toMatchObject({ name: 'BizError' });
		expect(cacheRows()).toBe(0);
	});

	describe('HTML 就地翻译', () => {
		const htmlEmail = {
			emailId: 20,
			subject: 'Verify',
			text: '',
			content: '<p>Click <a href="https://x.com">here</a> to verify.</p><p>Thanks</p>',
		};
		const reply = arr => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(arr) } }] }));
		const userInputs = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).messages[1].content);

		it('按段落批量翻译，返回原文与译文对照，并单独缓存', async () => {
			fetchMock.mockImplementation(async (url, init) => {
				const input = JSON.parse(init.body).messages[1].content;
				if (input === 'Verify') return new Response(JSON.stringify({ choices: [{ message: { content: '验证' } }] }));
				return reply(['点击<1>这里</1>完成验证。', '谢谢']);
			});
			const data = await translateService.translate(c, htmlEmail, 'zh', null, 'html');
			expect(data).toMatchObject({
				format: 'html',
				subject: '验证',
				segments: [
					{ src: 'Click <1>here</1> to verify.', dst: '点击<1>这里</1>完成验证。' },
					{ src: 'Thanks', dst: '谢谢' },
				],
				cached: false,
			});
			expect(userInputs()).toContain(JSON.stringify(['Click <1>here</1> to verify.', 'Thanks']));

			const again = await translateService.translate(c, htmlEmail, 'zh', null, 'html');
			expect(again).toMatchObject({ format: 'html', cached: true });
			// 纯文本翻译另有缓存
			await translateService.translate(c, htmlEmail, 'zh', null, 'text');
			expect(cacheRows()).toBe(2);
		});

		it('占位符被弄乱的条目单独重试，仍失败则丢弃', async () => {
			let batchCalls = 0;
			fetchMock.mockImplementation(async (url, init) => {
				const input = JSON.parse(init.body).messages[1].content;
				if (input === 'Verify') return new Response(JSON.stringify({ choices: [{ message: { content: '验证' } }] }));
				batchCalls++;
				const arr = JSON.parse(input);
				return reply(arr.map(src => (src === 'Thanks' ? '谢谢' : '点击这里完成验证')));
			});
			const data = await translateService.translate(c, htmlEmail, 'zh', null, 'html');
			expect(data.segments).toEqual([{ src: 'Thanks', dst: '谢谢' }]);
			expect(batchCalls).toBe(2);
		});

		it('整批返回格式不对时拆开重试', async () => {
			fetchMock.mockImplementation(async (url, init) => {
				const input = JSON.parse(init.body).messages[1].content;
				if (input === 'Verify') return new Response(JSON.stringify({ choices: [{ message: { content: '验证' } }] }));
				const arr = JSON.parse(input);
				if (arr.length > 1) return new Response(JSON.stringify({ choices: [{ message: { content: 'Sorry, here you go' } }] }));
				return reply([arr[0] === 'Thanks' ? '谢谢' : '点击<1>这里</1>完成验证。']);
			});
			const data = await translateService.translate(c, htmlEmail, 'zh', null, 'html');
			expect(data.segments.map(s => s.dst)).toEqual(['点击<1>这里</1>完成验证。', '谢谢']);
		});

		it('提取不到段落或全部失败时退回纯文本翻译', async () => {
			const imageOnly = { emailId: 21, subject: 'Promo', text: 'Big sale', content: '<p><img src="a.png"></p>' };
			const data = await translateService.translate(c, imageOnly, 'zh', null, 'html');
			expect(data).toMatchObject({ format: 'text', text: '[T] Big sale' });

			fetchMock.mockImplementation(async () => new Response(JSON.stringify({ choices: [{ message: { content: 'nope' } }] })));
			const fallback = await translateService.translate(c, { ...htmlEmail, emailId: 22, text: 'Thanks' }, 'zh', null, 'html');
			expect(fallback.format).toBe('text');
		});

		it('次数只计一次', async () => {
			setting = apiSetting({ translateDailyLimit: 1 });
			fetchMock.mockImplementation(async (url, init) => {
				const input = JSON.parse(init.body).messages[1].content;
				return input.startsWith('[') ? reply(JSON.parse(input).map(() => '好')) : new Response(JSON.stringify({ choices: [{ message: { content: '好' } }] }));
			});
			const quota = { scope: 'translate-user', subject: 1 };
			await translateService.translate(c, htmlEmail, 'zh', quota, 'html');
			await expect(translateService.translate(c, { ...htmlEmail, emailId: 23 }, 'zh', quota, 'html')).rejects.toMatchObject({ code: 429 });
		});
	});

	describe('翻译缓存', () => {
		it('按设置的天数判断过期，改短后立即不再命中', async () => {
			const email = await translateService.userEmail(c, 1, 1);
			await translateService.translate(c, email, 'zh', null);
			db.prepare('UPDATE translate_cache SET created_at = ?').run(Date.now() - 5 * 86400_000);

			setting = apiSetting({ translateCacheDays: 7 });
			expect((await translateService.translate(c, email, 'zh', null)).cached).toBe(true);

			setting = apiSetting({ translateCacheDays: 3 });
			expect((await translateService.translate(c, email, 'zh', null)).cached).toBe(false);
		});

		it('永久保留时不过期', async () => {
			setting = apiSetting({ translateCacheDays: 0 });
			const email = await translateService.userEmail(c, 1, 1);
			await translateService.translate(c, email, 'zh', null);
			db.prepare('UPDATE translate_cache SET created_at = 1').run();
			expect((await translateService.translate(c, email, 'zh', null)).cached).toBe(true);
		});

		it('统计条数和大小，按译文类型分开', async () => {
			await translateService.translate(c, await translateService.userEmail(c, 1, 1), 'zh', null);
			await translateService.translate(c, await translateService.userEmail(c, 2, 1), 'en', null);
			const stats = await translateService.cacheStats(c);
			expect(stats).toMatchObject({ count: 2, text: { count: 2 }, html: { count: 0, size: 0 }, days: 7 });
			expect(stats.size).toBeGreaterThan(0);
			expect(stats.size).toBe(stats.text.size);
			expect(stats.oldest).toBeTypeOf('number');
		});

		it('全部清除', async () => {
			await translateService.translate(c, await translateService.userEmail(c, 1, 1), 'zh', null);
			await translateService.translate(c, await translateService.userEmail(c, 1, 1), 'en', null);
			expect(await translateService.clearCache(c)).toEqual({ cleared: 2 });
			expect(cacheRows()).toBe(0);
			expect((await translateService.cacheStats(c)).count).toBe(0);
		});

		it('定时清理过期的和邮件已删除的缓存', async () => {
			const now = Date.now();
			await translateCacheService.ensure(c);
			const insert = db.prepare('INSERT INTO translate_cache (email_id, lang, format, content, size, created_at) VALUES (?, ?, ?, ?, 2, ?)');
			insert.run(1, 'zh', 'text', '{}', now);
			insert.run(2, 'zh', 'text', '{}', now - 10 * 86400_000);
			insert.run(999, 'zh', 'text', '{}', now);
			await translateService.cleanupCache(c);
			expect(db.prepare('SELECT email_id FROM translate_cache').all().map(r => r.email_id)).toEqual([1]);
		});
	});

	it('未配置接口时回退 Workers AI', async () => {
		setting = apiSetting({ translateBaseUrl: '', translateFallbackAi: 0 });
		c.env.ai = { run: vi.fn(async (model, { messages }) => ({ response: `<think>...</think>AI: ${messages[1].content}` })) };
		const email = await translateService.userEmail(c, 1, 1);
		const data = await translateService.translate(c, email, 'zh', null);
		expect(data.subject).toBe('AI: Hi');
		expect(c.env.ai.run).toHaveBeenCalledWith(DEFAULT_WORKERS_AI_MODEL, expect.objectContaining({ max_tokens: 4096 }));
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('拉取模型列表：去重排序，兼容多种返回格式', async () => {
		fetchMock.mockImplementation(async () => new Response(JSON.stringify({ data: [{ id: 'gpt-b' }, { id: 'gpt-a' }, { id: 'gpt-b' }] })));
		expect(await translateService.models(c, {})).toEqual(['gpt-a', 'gpt-b']);
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://llm.example.com/v1/models');
		expect(init.headers.Authorization).toBe('Bearer sk-test');

		fetchMock.mockImplementation(async () => new Response(JSON.stringify({ models: [{ name: 'qwen3' }] })));
		expect(await translateService.models(c, { translateBaseUrl: 'http://localhost:11434/v1', translateApiKey: 'k2' })).toEqual(['qwen3']);
		expect(fetchMock.mock.calls[1][0]).toBe('http://localhost:11434/v1/models');
		expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer k2');

		fetchMock.mockImplementation(async () => new Response('unauthorized', { status: 401 }));
		await expect(translateService.models(c, {})).rejects.toThrow(/401/);
		await expect(translateService.models(c, { translateBaseUrl: '' })).rejects.toThrow();
	});

	it('测试连接：密钥留空时沿用已保存的，并返回详细错误', async () => {
		c.req.header = () => 'zh';
		const data = await translateService.test(c, { translateBaseUrl: 'https://other.example.com/v1/', translateModel: 'm2', translateApiKey: '' });
		expect(data).toMatchObject({ provider: 'api', model: 'm2' });
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://other.example.com/v1/chat/completions');
		expect(init.headers.Authorization).toBe('Bearer sk-test');

		fetchMock.mockImplementation(async () => new Response('{"error":"bad key"}', { status: 401 }));
		await expect(translateService.test(c, {})).rejects.toThrow(/401.*bad key/);
	});
});
