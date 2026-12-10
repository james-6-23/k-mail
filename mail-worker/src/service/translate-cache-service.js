// 翻译缓存存 D1：能直接统计占用、一条语句清空；过期按当前设置的天数在读取时判断
const DAY_MS = 86400_000;
const encoder = new TextEncoder();

/** 后台可选的缓存天数，0 表示永久保留 */
export const CACHE_DAY_OPTIONS = [1, 3, 7, 30, 90, 0];
export const DEFAULT_CACHE_DAYS = 7;

export function normalizeCacheDays(value) {
	const days = Number(value);
	return CACHE_DAY_OPTIONS.includes(days) ? days : DEFAULT_CACHE_DAYS;
}

const cutoff = days => (days > 0 ? Date.now() - days * DAY_MS : 0);

// 每个 D1 实例只建一次表；失败后清掉缓存，下次请求重试。
const ready = new WeakMap();

const translateCacheService = {

	async ensure(c) {
		const db = c.env.db;
		if (!ready.has(db)) {
			const pending = db.prepare(`CREATE TABLE IF NOT EXISTS translate_cache (
					email_id INTEGER NOT NULL,
					lang TEXT NOT NULL,
					format TEXT NOT NULL,
					content TEXT NOT NULL,
					size INTEGER NOT NULL,
					created_at INTEGER NOT NULL,
					PRIMARY KEY (email_id, lang, format)
				)`).run()
				.then(() => db.prepare('CREATE INDEX IF NOT EXISTS idx_translate_cache_created ON translate_cache(created_at)').run())
				.catch(error => {
					ready.delete(db);
					throw error;
				});
			ready.set(db, pending);
		}
		await ready.get(db);
	},

	async get(c, emailId, lang, format, days) {
		await this.ensure(c);
		const row = await c.env.db.prepare(`SELECT content FROM translate_cache
			WHERE email_id = ? AND lang = ? AND format = ? AND created_at > ?`)
			.bind(emailId, lang, format, cutoff(normalizeCacheDays(days))).first();
		if (!row) return null;
		try {
			return JSON.parse(row.content);
		} catch {
			return null;
		}
	},

	async put(c, emailId, lang, format, value) {
		await this.ensure(c);
		const content = JSON.stringify(value);
		await c.env.db.prepare(`INSERT INTO translate_cache (email_id, lang, format, content, size, created_at)
			VALUES (?, ?, ?, ?, ?, ?)
			ON CONFLICT(email_id, lang, format) DO UPDATE SET
				content = excluded.content, size = excluded.size, created_at = excluded.created_at`)
			.bind(emailId, lang, format, content, encoder.encode(content).length, Date.now()).run();
	},

	async stats(c) {
		await this.ensure(c);
		const { results, meta } = await c.env.db.prepare(`SELECT format, COUNT(*) AS count,
			COALESCE(SUM(size), 0) AS size, MIN(created_at) AS oldest
			FROM translate_cache GROUP BY format`).all();
		const pick = format => {
			const row = results.find(item => item.format === format);
			return { count: row?.count ?? 0, size: row?.size ?? 0 };
		};
		const oldest = results.reduce((min, row) => (row.oldest && (!min || row.oldest < min) ? row.oldest : min), null);
		const text = pick('text');
		const html = pick('html');
		return {
			count: text.count + html.count,
			size: text.size + html.size,
			text,
			html,
			oldest,
			// D1 在每次查询的 meta 里返回数据库当前大小
			databaseSize: meta?.size_after ?? null
		};
	},

	async clear(c) {
		await this.ensure(c);
		const res = await c.env.db.prepare('DELETE FROM translate_cache').run();
		return res?.meta?.changes ?? 0;
	},

	// 删掉过期的，以及邮件已被彻底删除的缓存
	async cleanup(c, days) {
		await this.ensure(c);
		const keep = normalizeCacheDays(days);
		if (keep > 0) {
			await c.env.db.prepare('DELETE FROM translate_cache WHERE created_at <= ?').bind(cutoff(keep)).run();
		}
		await c.env.db.prepare(`DELETE FROM translate_cache
			WHERE NOT EXISTS (SELECT 1 FROM email e WHERE e.email_id = translate_cache.email_id)`).run();
	}
};

export default translateCacheService;
