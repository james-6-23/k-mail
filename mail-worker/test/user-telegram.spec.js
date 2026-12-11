import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import userTelegramService from '../src/service/user-telegram-service';
import settingService from '../src/service/setting-service';
import permService from '../src/service/perm-service';
import telegramService from '../src/service/telegram-service';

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
		batch: async statements => statements.forEach(s => s.exec()),
	};
}

function fakeKV() {
	const map = new Map();
	return {
		map,
		get: async (key, opts) => {
			const value = map.get(key);
			if (value == null) return null;
			return opts?.type === 'json' ? JSON.parse(value) : value;
		},
		put: async (key, value) => void map.set(key, value),
		delete: async key => void map.delete(key),
	};
}

const ADMIN = 'admin@site.com';
let db, c, setting, perms, fetchMock, telegramCalls;

beforeEach(() => {
	db = new DatabaseSync(':memory:');
	db.exec(`
		CREATE TABLE user (user_id INTEGER PRIMARY KEY, email TEXT NOT NULL, status INTEGER NOT NULL DEFAULT 0, is_del INTEGER NOT NULL DEFAULT 0);
		INSERT INTO user (user_id, email) VALUES (1, 'alice@site.com'), (2, '${ADMIN}');
		INSERT INTO user (user_id, email, status) VALUES (3, 'banned@site.com', 1);
	`);
	c = {
		env: { db: fakeD1(db), kv: fakeKV(), admin: ADMIN, jwt_secret: 'jwt-secret-for-test' },
		req: { url: 'https://mail.example.com/telegram/webhook' },
	};
	setting = { tgBotToken: '123:abc', tgBotStatus: 1, tgChatId: '', customDomain: 'mail.example.com', title: 'K-Mail' };
	perms = { 1: ['my:telegram'], 3: ['my:telegram'] };
	vi.spyOn(settingService, 'query').mockImplementation(async () => setting);
	vi.spyOn(permService, 'userPermKeys').mockImplementation(async (_, userId) => perms[userId] || []);
	telegramCalls = [];
	fetchMock = vi.fn(async (url, init) => {
		const method = url.split('/').pop();
		const body = init?.body ? JSON.parse(init.body) : {};
		telegramCalls.push({ method, body });
		const result = method === 'getMe' ? { username: 'kmail_bot', first_name: 'K-Mail' } : true;
		return new Response(JSON.stringify({ ok: true, result }));
	});
	vi.stubGlobal('fetch', fetchMock);
	return userTelegramService.ensure(c);
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	db.close();
});

const secret = () => userTelegramService.webhookSecret(c, setting.tgBotToken);
const start = async (text, chatId = 555, type = 'private') => userTelegramService.handleUpdate(c, await secret(), {
	message: { text, chat: { id: chatId, type }, from: { username: 'alice_tg', first_name: 'Alice' } },
});
const binding = userId => db.prepare('SELECT * FROM user_telegram WHERE user_id = ?').get(userId);
const replies = () => telegramCalls.filter(call => call.method === 'sendMessage').map(call => call.body.text);

describe('个人 Telegram 推送：绑定', () => {
	it('生成绑定链接时设置 Webhook，按 Start 后绑定成功并回复', async () => {
		const { url } = await userTelegramService.createBindLink(c, 1);
		expect(url).toMatch(/^https:\/\/t\.me\/kmail_bot\?start=[a-f0-9]{32}$/);
		const webhook = telegramCalls.find(call => call.method === 'setWebhook');
		expect(webhook.body.url).toBe('https://mail.example.com/api/telegram/webhook');
		expect(webhook.body.secret_token).toBe(await secret());

		await start(`/start ${url.split('=')[1]}`);
		expect(binding(1)).toMatchObject({ chat_id: '555', username: 'alice_tg', mode: 'all' });
		expect(replies().at(-1)).toContain('alice@site.com');
		// 绑定码只能用一次
		expect(c.env.kv.map.size).toBe(2);
	});

	it('Webhook 口令不对时拒绝', async () => {
		expect(await userTelegramService.handleUpdate(c, 'wrong', { message: { text: '/start x', chat: { id: 1, type: 'private' } } })).toBe(false);
	});

	it('绑定码无效、过期、用户已停用或没有权限时不绑定', async () => {
		await start('/start ' + 'f'.repeat(32));
		expect(db.prepare('SELECT COUNT(*) AS n FROM user_telegram').get().n).toBe(0);
		expect(replies().at(-1)).toContain('已失效');

		for (const userId of [3, 1]) {
			if (userId === 1) perms[1] = [];
			const { url } = await userTelegramService.createBindLink(c, userId);
			await start(`/start ${url.split('=')[1]}`);
			expect(binding(userId)).toBeUndefined();
		}
	});

	it('群聊里的消息不处理', async () => {
		const { url } = await userTelegramService.createBindLink(c, 1);
		await start(`/start ${url.split('=')[1]}`, -100, 'group');
		expect(binding(1)).toBeUndefined();
	});

	it('在 Telegram 里发 /stop 解绑', async () => {
		const { url } = await userTelegramService.createBindLink(c, 1);
		await start(`/start ${url.split('=')[1]}`);
		await start('/stop');
		expect(binding(1)).toBeUndefined();
	});

	it('Webhook 只在地址变化时重新设置', async () => {
		await userTelegramService.createBindLink(c, 1);
		await userTelegramService.createBindLink(c, 1);
		expect(telegramCalls.filter(call => call.method === 'setWebhook')).toHaveLength(1);
	});

	it('没配置机器人时提示', async () => {
		setting.tgBotToken = '';
		await expect(userTelegramService.createBindLink(c, 1)).rejects.toThrow();
		expect(await userTelegramService.status(c, 1)).toMatchObject({ available: false, binding: null });
	});
});

describe('个人 Telegram 推送：推送', () => {
	let sent;
	const bind = (userId, mode = 'all', chatId = '555') => {
		db.prepare(`INSERT INTO user_telegram (user_id, chat_id, mode, created_at) VALUES (?, ?, ?, 0)`).run(userId, chatId, mode);
	};

	beforeEach(() => {
		sent = [];
		vi.spyOn(telegramService, 'sendEmailToChats').mockImplementation(async (_, email, chats) => {
			sent.push({ emailId: email.emailId, chats });
			return [];
		});
	});

	it('按推送方式过滤：全部、仅验证码、暂停', async () => {
		bind(1, 'all');
		await userTelegramService.notify(c, { emailId: 1, userId: 1, type: 0, code: '' });
		await userTelegramService.setMode(c, 1, 'code');
		await userTelegramService.notify(c, { emailId: 2, userId: 1, type: 0, code: '' });
		await userTelegramService.notify(c, { emailId: 3, userId: 1, type: 0, code: '123456' });
		await userTelegramService.setMode(c, 1, 'paused');
		await userTelegramService.notify(c, { emailId: 4, userId: 1, type: 0, code: '123456' });
		expect(sent.map(item => item.emailId)).toEqual([1, 3]);
		await expect(userTelegramService.setMode(c, 1, 'loud')).rejects.toThrow();
	});

	it('权限被收回、用户停用、无人收件或发件记录时不推送；管理员不需要角色权限', async () => {
		bind(1);
		bind(2, 'all', '777');
		bind(3, 'all', '888');
		perms[1] = [];
		await userTelegramService.notify(c, { emailId: 1, userId: 1, type: 0 });
		await userTelegramService.notify(c, { emailId: 2, userId: 3, type: 0 });
		await userTelegramService.notify(c, { emailId: 3, userId: 0, type: 0 });
		await userTelegramService.notify(c, { emailId: 4, userId: 2, type: 1 });
		await userTelegramService.notify(c, { emailId: 5, userId: 2, type: 0 });
		expect(sent).toEqual([{ emailId: 5, chats: ['777'] }]);
	});

	it('Chat 已在管理员的全站推送列表里时不重复发送', async () => {
		bind(1);
		setting.tgBotStatus = 0;
		setting.tgChatId = '111,555';
		await userTelegramService.notify(c, { emailId: 1, userId: 1, type: 0 });
		expect(sent).toEqual([]);
	});

	it('用户屏蔽了机器人时自动解绑', async () => {
		bind(1);
		telegramService.sendEmailToChats.mockImplementation(async (_, email, chats) => chats);
		await userTelegramService.notify(c, { emailId: 1, userId: 1, type: 0 });
		expect(binding(1)).toBeUndefined();
	});
});
