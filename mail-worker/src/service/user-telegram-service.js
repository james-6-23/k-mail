import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import settingService from './setting-service';
import telegramService from './telegram-service';
import permService from './perm-service';
import cryptoUtils from '../utils/crypto-utils';
import domainUtils from '../utils/domain-uitls';
import { settingConst } from '../const/entity-const';

/*
 * 用户自己的 Telegram 推送：用户在个人设置里一键绑定站点的机器人，之后只收到发给自己邮箱的新邮件。
 * 绑定流程：网站生成一次性 code → 用户打开 t.me/<bot>?start=<code> 按 Start → Telegram 把消息推到
 * /api/telegram/webhook → 校验 code 后记下 chat_id。在 Telegram 里发 /stop 即可解绑。
 */

export const TELEGRAM_PERM = 'my:telegram';
export const PUSH_MODES = ['all', 'code', 'paused'];

const BIND_TTL = 600;
const BIND_PREFIX = 'tg_bind:';
const BOT_PREFIX = 'tg_bot:';
const WEBHOOK_PREFIX = 'tg_webhook:';
const CODE_RE = /^[a-f0-9]{32}$/;

// 每个 D1 实例只建一次表；失败后清掉缓存，下次请求重试
const ready = new WeakMap();

const toHex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async text => toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
const randomCode = () => toHex(crypto.getRandomValues(new Uint8Array(16)));

async function callBot(token, method, body) {
	const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body || {}),
		signal: AbortSignal.timeout(10_000)
	});
	const json = await res.json().catch(() => null);
	if (!res.ok || !json?.ok) throw new Error(json?.description || `HTTP ${res.status}`);
	return json.result;
}

const userTelegramService = {

	async ensure(c) {
		const db = c.env.db;
		if (!ready.has(db)) {
			const pending = db.batch([
				db.prepare(`CREATE TABLE IF NOT EXISTS user_telegram (
					user_id INTEGER PRIMARY KEY,
					chat_id TEXT NOT NULL,
					username TEXT NOT NULL DEFAULT '',
					first_name TEXT NOT NULL DEFAULT '',
					mode TEXT NOT NULL DEFAULT 'all',
					created_at INTEGER NOT NULL
				)`),
				db.prepare('CREATE INDEX IF NOT EXISTS idx_user_telegram_chat ON user_telegram(chat_id)')
			]).catch(error => {
				ready.delete(db);
				throw error;
			});
			ready.set(db, pending);
		}
		await ready.get(db);
	},

	/** Webhook 校验口令：由机器人 token 和 jwt_secret 派生，只含 Telegram 允许的字符 */
	async webhookSecret(c, token) {
		return (await sha256(`${token}|${c.env.jwt_secret}|tg-webhook`)).slice(0, 48);
	},

	/** 机器人用户名（getMe），按 token 缓存一天 */
	async botInfo(c, token) {
		const key = BOT_PREFIX + (await sha256(token)).slice(0, 16);
		const cached = await c.env.kv.get(key, { type: 'json' });
		if (cached?.username) return cached;
		const me = await callBot(token, 'getMe');
		const info = { username: me.username, name: me.first_name || '' };
		await c.env.kv.put(key, JSON.stringify(info), { expirationTtl: 86400 });
		return info;
	},

	/** 确保机器人的 Webhook 指向本站；地址或 token 变了才重新设置 */
	async ensureWebhook(c, token, origin) {
		const url = `${origin}/api/telegram/webhook`;
		const key = WEBHOOK_PREFIX + (await sha256(token)).slice(0, 16);
		if ((await c.env.kv.get(key)) === url) return;
		await callBot(token, 'setWebhook', {
			url,
			secret_token: await this.webhookSecret(c, token),
			allowed_updates: ['message']
		});
		await c.env.kv.put(key, url);
	},

	/** 站点对外地址：优先用后台填写的自定义域名，否则用当前请求的地址 */
	siteOrigin(c, customDomain) {
		const custom = domainUtils.toOssDomain(customDomain);
		if (custom) return custom.replace(/\/+$/, '');
		return new URL(c.req.url).origin;
	},

	async status(c, userId) {
		const { tgBotToken } = await settingService.query(c);
		if (!tgBotToken) return { available: false, botUsername: '', binding: null };
		await this.ensure(c);
		const row = await c.env.db.prepare(`SELECT username, first_name AS firstName, mode, created_at AS createdAt
			FROM user_telegram WHERE user_id = ?`).bind(userId).first();
		const bot = await this.botInfo(c, tgBotToken).catch(() => null);
		return { available: Boolean(bot), botUsername: bot?.username || '', binding: row || null };
	},

	async createBindLink(c, userId) {
		const { tgBotToken, customDomain } = await settingService.query(c);
		if (!tgBotToken) throw new BizError(t('tgBotNotConfigured'));
		let bot;
		try {
			bot = await this.botInfo(c, tgBotToken);
			await this.ensureWebhook(c, tgBotToken, this.siteOrigin(c, customDomain));
		} catch (e) {
			console.error('Telegram bot setup failed:', e.message);
			throw new BizError(t('tgBotUnavailable'));
		}
		const code = randomCode();
		await c.env.kv.put(BIND_PREFIX + code, String(userId), { expirationTtl: BIND_TTL });
		return { url: `https://t.me/${bot.username}?start=${code}`, expiresIn: BIND_TTL };
	},

	async setMode(c, userId, mode) {
		if (!PUSH_MODES.includes(mode)) throw new BizError(t('tgModeInvalid'));
		await this.ensure(c);
		await c.env.db.prepare('UPDATE user_telegram SET mode = ? WHERE user_id = ?').bind(mode, userId).run();
	},

	async unbind(c, userId) {
		await this.ensure(c);
		await c.env.db.prepare('DELETE FROM user_telegram WHERE user_id = ?').bind(userId).run();
	},

	/** 用户当前是否有使用权限：站点管理员，或角色里勾选了 Telegram 推送 */
	async allowed(c, userId, userEmail) {
		if (userEmail && userEmail === c.env.admin) return true;
		return (await permService.userPermKeys(c, userId)).includes(TELEGRAM_PERM);
	},

	/** Telegram Webhook：返回 false 表示口令不对 */
	async handleUpdate(c, secretHeader, update) {
		const { tgBotToken, title } = await settingService.query(c);
		if (!tgBotToken) return false;
		if (!cryptoUtils.safeEqual(String(secretHeader || ''), await this.webhookSecret(c, tgBotToken))) return false;

		const message = update?.message;
		const text = String(message?.text || '').trim();
		const chat = message?.chat;
		// 只处理私聊，避免把群聊绑定到个人账号
		if (!chat || chat.type !== 'private' || !text.startsWith('/')) return true;

		const site = title || 'K-Mail';
		const reply = body => callBot(tgBotToken, 'sendMessage', { chat_id: chat.id, text: body })
			.catch(e => console.error('Telegram reply failed:', e.message));
		const [command, arg = ''] = text.split(/\s+/, 2);

		if (command === '/stop') {
			await this.ensure(c);
			await c.env.db.prepare('DELETE FROM user_telegram WHERE chat_id = ?').bind(String(chat.id)).run();
			await reply(`已解绑，不会再收到 ${site} 的邮件推送。\nUnlinked. You will no longer receive emails from ${site}.`);
			return true;
		}

		if (command !== '/start') return true;

		if (!CODE_RE.test(arg)) {
			await reply(`请在 ${site} 的「个人设置 → Telegram 推送」里点击「绑定 Telegram」。\nOpen ${site} → Settings → Telegram and tap "Link Telegram".`);
			return true;
		}

		const key = BIND_PREFIX + arg;
		const userId = Number(await c.env.kv.get(key));
		await c.env.kv.delete(key);
		const user = userId
			? await c.env.db.prepare('SELECT user_id AS userId, email FROM user WHERE user_id = ? AND is_del = 0 AND status = 0').bind(userId).first()
			: null;
		if (!user || !(await this.allowed(c, user.userId, user.email))) {
			await reply(`绑定链接已失效，请回到 ${site} 重新点击「绑定 Telegram」。\nThis link has expired. Please start again from ${site}.`);
			return true;
		}

		await this.ensure(c);
		await c.env.db.prepare(`INSERT INTO user_telegram (user_id, chat_id, username, first_name, mode, created_at)
			VALUES (?, ?, ?, ?, 'all', ?)
			ON CONFLICT(user_id) DO UPDATE SET chat_id = excluded.chat_id, username = excluded.username,
				first_name = excluded.first_name, created_at = excluded.created_at`)
			.bind(user.userId, String(chat.id), message.from?.username || '', message.from?.first_name || '', Date.now())
			.run();
		await reply(`✅ 已绑定 ${site} 账号 ${user.email}，新邮件会推送到这里。发送 /stop 可解绑。\nLinked to ${user.email}. Send /stop to unlink.`);
		return true;
	},

	/** 新邮件到达后推送给收件人自己绑定的 Telegram */
	async notify(c, emailRow) {
		if (!emailRow?.userId || Number(emailRow.type) !== 0) return;
		const { tgBotToken, tgBotStatus, tgChatId } = await settingService.query(c);
		if (!tgBotToken) return;
		await this.ensure(c);
		const row = await c.env.db.prepare(`SELECT t.chat_id AS chatId, t.mode, u.email
			FROM user_telegram t JOIN user u ON u.user_id = t.user_id
			WHERE t.user_id = ? AND u.is_del = 0 AND u.status = 0`).bind(emailRow.userId).first();
		if (!row || row.mode === 'paused') return;
		if (row.mode === 'code' && !emailRow.code) return;
		// 管理员的全站推送已经发到这个 Chat 时不再重复发送
		const adminChats = String(tgChatId || '').split(',').map(id => id.trim());
		if (tgBotStatus === settingConst.tgBotStatus.OPEN && adminChats.includes(String(row.chatId))) return;
		if (!(await this.allowed(c, emailRow.userId, row.email))) return;

		const forbidden = await telegramService.sendEmailToChats(c, emailRow, [row.chatId]);
		// 用户屏蔽或删除了机器人：解除绑定，避免之后反复失败
		if (forbidden.length) {
			await c.env.db.prepare('DELETE FROM user_telegram WHERE user_id = ? AND chat_id = ?').bind(emailRow.userId, String(row.chatId)).run();
		}
	}
};

export default userTelegramService;
