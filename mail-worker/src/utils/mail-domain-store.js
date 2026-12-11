/*
 * 后台添加的邮箱域名，存在 mail_domain 表里；部署变量 domain 里的域名不在这里。
 * 表在第一次读写时自动创建，不需要重新跑初始化。
 */

const ready = new WeakMap();

async function ensure(c) {
	const db = c.env.db;
	if (!ready.has(db)) {
		const pending = db.prepare(`CREATE TABLE IF NOT EXISTS mail_domain (
			domain TEXT PRIMARY KEY,
			created_at INTEGER NOT NULL
		)`).run().catch(error => {
			ready.delete(db);
			throw error;
		});
		ready.set(db, pending);
	}
	await ready.get(db);
}

const mailDomainStore = {
	ensure,

	async list(c) {
		await ensure(c);
		const { results = [] } = await c.env.db.prepare('SELECT domain, created_at AS createdAt FROM mail_domain ORDER BY created_at').all();
		return results;
	},

	async add(c, domain) {
		await ensure(c);
		await c.env.db.prepare('INSERT INTO mail_domain (domain, created_at) VALUES (?, ?)').bind(domain, Date.now()).run();
	},

	async remove(c, domain) {
		await ensure(c);
		await c.env.db.prepare('DELETE FROM mail_domain WHERE domain = ?').bind(domain).run();
	}
};

export default mailDomainStore;
