import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';

const LOGIN_WINDOW_SECONDS = 15 * 60;
const LOGIN_PAIR_LIMIT = 8;
const LOGIN_ACCOUNT_LIMIT = 20;

// 每个 D1 实例只建一次表；失败后清掉缓存，下次请求重试。
const ready = new WeakMap();

function clientIp(c) {
	// 只信任 Cloudflare 写入的头，X-Forwarded-For 可被客户端伪造。
	return c.req?.header('CF-Connecting-IP') || 'unknown';
}

function normalizeEmail(email) {
	return String(email ?? '').trim().toLowerCase();
}

const securityRateLimit = {

	async ensure(c) {
		const db = c.env.db;
		if (!ready.has(db)) {
			const pending = db.prepare(`CREATE TABLE IF NOT EXISTS security_rate_limit (
				bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at INTEGER NOT NULL)`).run()
				.then(() => db.prepare('CREATE INDEX IF NOT EXISTS idx_security_rate_expiry ON security_rate_limit(expires_at)').run())
				.catch(error => {
					ready.delete(db);
					throw error;
				});
			ready.set(db, pending);
		}
		await ready.get(db);
	},

	// 桶名只存哈希，表里不留邮箱和 IP 明文。
	async key(scope, subject) {
		const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(scope + ':' + subject));
		return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
	},

	async consume(c, scope, subject, limit, windowSeconds) {
		await this.ensure(c);
		const key = await this.key(scope, subject);
		const now = Math.floor(Date.now() / 1000);
		// 单条语句完成计数，多个 Worker 实例并发时也不会少记；KV 的读改写做不到这一点。
		const row = await c.env.db.prepare(`INSERT INTO security_rate_limit(bucket, attempts, expires_at) VALUES (?, 1, ?)
			ON CONFLICT(bucket) DO UPDATE SET
				attempts = CASE WHEN expires_at <= ? THEN 1 ELSE attempts + 1 END,
				expires_at = CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END
			RETURNING attempts, expires_at`).bind(key, now + windowSeconds, now, now).first();
		if (row.attempts > limit) {
			const retryAfter = Math.max(1, row.expires_at - now);
			const error = new BizError(t('tooManyAttempts', { msg: Math.ceil(retryAfter / 60) }), 429);
			error.retryAfter = retryAfter;
			throw error;
		}
	},

	async clear(c, scope, subject) {
		await this.ensure(c);
		await c.env.db.prepare('DELETE FROM security_rate_limit WHERE bucket = ?').bind(await this.key(scope, subject)).run();
	},

	// 密码登录前调用：同一 IP 对同一邮箱 15 分钟内最多 8 次，同一邮箱不分 IP 最多 20 次。
	async loginCredentials(c, email) {
		const account = normalizeEmail(email);
		await this.consume(c, 'login-pair', clientIp(c) + ':' + account, LOGIN_PAIR_LIMIT, LOGIN_WINDOW_SECONDS);
		await this.consume(c, 'login-account', account, LOGIN_ACCOUNT_LIMIT, LOGIN_WINDOW_SECONDS);
	},

	async loginSuccess(c, email) {
		const account = normalizeEmail(email);
		await this.clear(c, 'login-pair', clientIp(c) + ':' + account);
		await this.clear(c, 'login-account', account);
	},

	async cleanup(c) {
		await this.ensure(c);
		await c.env.db.prepare('DELETE FROM security_rate_limit WHERE expires_at <= ?').bind(Math.floor(Date.now() / 1000)).run();
	}
};

export default securityRateLimit;
