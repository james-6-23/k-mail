/*
 * 收信子服务器（mail-sub-worker）的连接信息，存在 sub_worker 表里。
 * 表在第一次读写时自动创建，不需要重新跑初始化。
 */

const ready = new WeakMap();

async function ensure(c) {
	const db = c.env.db;
	if (!ready.has(db)) {
		const pending = db.prepare(`CREATE TABLE IF NOT EXISTS sub_worker (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			name TEXT NOT NULL DEFAULT '',
			url TEXT NOT NULL,
			api_token TEXT NOT NULL,
			domains TEXT NOT NULL DEFAULT '[]',
			status INTEGER NOT NULL DEFAULT 1,
			cursor INTEGER NOT NULL DEFAULT 0,
			pending INTEGER NOT NULL DEFAULT 0,
			synced_total INTEGER NOT NULL DEFAULT 0,
			last_sync_at INTEGER NOT NULL DEFAULT 0,
			last_ok_at INTEGER NOT NULL DEFAULT 0,
			last_error TEXT NOT NULL DEFAULT '',
			lock_until INTEGER NOT NULL DEFAULT 0,
			dirty INTEGER NOT NULL DEFAULT 0,
			created_at INTEGER NOT NULL
		)`).run().catch(error => {
			ready.delete(db);
			throw error;
		});
		ready.set(db, pending);
	}
	await ready.get(db);
}

const COLUMNS = `id, name, url, api_token AS apiToken, domains, status, cursor, pending,
	synced_total AS syncedTotal, last_sync_at AS lastSyncAt, last_ok_at AS lastOkAt, last_error AS lastError, created_at AS createdAt`;

function parseRow(row) {
	if (!row) return null;
	let domains = [];
	try {
		domains = JSON.parse(row.domains || '[]');
	} catch {
		domains = [];
	}
	return { ...row, domains: Array.isArray(domains) ? domains : [] };
}

const subWorkerStore = {
	ensure,

	async list(c) {
		await ensure(c);
		const { results = [] } = await c.env.db.prepare(`SELECT ${COLUMNS} FROM sub_worker ORDER BY id`).all();
		return results.map(parseRow);
	},

	async get(c, id) {
		await ensure(c);
		return parseRow(await c.env.db.prepare(`SELECT ${COLUMNS} FROM sub_worker WHERE id = ?`).bind(id).first());
	},

	async add(c, { name, url, apiToken, domains }) {
		await ensure(c);
		return parseRow(await c.env.db.prepare(
			`INSERT INTO sub_worker (name, url, api_token, domains, created_at) VALUES (?, ?, ?, ?, ?) RETURNING ${COLUMNS}`
		).bind(name, url, apiToken, JSON.stringify(domains || []), Date.now()).first());
	},

	async update(c, id, patch) {
		await ensure(c);
		const map = {
			name: 'name',
			url: 'url',
			apiToken: 'api_token',
			domains: 'domains',
			status: 'status',
			cursor: 'cursor',
			pending: 'pending',
			lastSyncAt: 'last_sync_at',
			lastOkAt: 'last_ok_at',
			lastError: 'last_error'
		};
		const keys = Object.keys(patch).filter(key => map[key] && patch[key] !== undefined);
		if (!keys.length) return;
		const values = keys.map(key => (key === 'domains' ? JSON.stringify(patch[key] || []) : patch[key]));
		await c.env.db.prepare(`UPDATE sub_worker SET ${keys.map(key => `${map[key]} = ?`).join(', ')} WHERE id = ?`)
			.bind(...values, id).run();
	},

	async remove(c, id) {
		await ensure(c);
		await c.env.db.prepare('DELETE FROM sub_worker WHERE id = ?').bind(id).run();
	},

	/** 同步进度：每导入一封就前移，中途失败下次从这里接着拉 */
	async advance(c, id, cursor, owner) {
		const res = await c.env.db.prepare('UPDATE sub_worker SET cursor = ? WHERE id = ? AND cursor < ? AND last_sync_at = ?')
			.bind(cursor, id, cursor, owner).run();
		if (!res.meta?.changes) throw new Error('Sync lease lost');
	},

	/**
	 * 抢同步锁：D1 单点写入是强一致的，同一时间只有一个请求能把 lock_until 改成功，
	 * 避免定时任务、子服务器通知和打开收件箱同时拉取导致重复入库。
	 * minInterval：距上次同步不到这么久就跳过（毫秒）
	 */
	async tryLock(c, id, ttl, minInterval = 0) {
		const now = Date.now();
		const res = await c.env.db.prepare(
			`UPDATE sub_worker SET lock_until = ?, last_sync_at = ?
			 WHERE id = ? AND status = 1 AND lock_until < ? AND last_sync_at <= ?`
		).bind(now + ttl, now, id, now, now - minInterval).run();
		return res.meta?.changes ? now : null;
	},

	/** 子服务器通知有新邮件：标记一下，正在进行的同步跑完这一轮后会再拉一次 */
	async markDirty(c, id) {
		await c.env.db.prepare('UPDATE sub_worker SET dirty = 1 WHERE id = ?').bind(id).run();
	},

	/** 取出并清掉标记；返回取出前是否有标记 */
	async takeDirty(c, id) {
		const res = await c.env.db.prepare('UPDATE sub_worker SET dirty = 0 WHERE id = ? AND dirty = 1').bind(id).run();
		return (res.meta?.changes || 0) > 0;
	},

	async unlock(c, id, owner) {
		await c.env.db.prepare('UPDATE sub_worker SET lock_until = 0 WHERE id = ? AND last_sync_at = ?').bind(id, owner).run();
	}
};

export default subWorkerStore;
