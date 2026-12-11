/*
 * K-Mail 收信子服务器：只负责收信并暂存，没有用户系统和页面。
 * 主站凭 api_token 增量拉取（/api/pull），导入后确认（/api/ack），子服务器随即删掉已拉取的邮件。
 * 配了 main_url 时，收到新邮件会通知主站马上来拉。
 */

const VERSION = '1.0.0';
const SERVICE = 'k-mail-sub';
const MIN_TOKEN_LENGTH = 32;
// D1 单行最大约 2MB：原始邮件转成 base64 后按这个长度切块存，多大的邮件都能完整保留（含附件）
const PART_CHARS = 1_500_000;
// 一次拉取返回的邮件总大小上限（base64 字符数）；单封超过上限时也会单独返回
const MAX_PULL_CHARS = 8_000_000;
const DEFAULT_RETENTION_DAYS = 7;

let schemaReady = null;

function ensureSchema(env) {
	if (!schemaReady) {
		schemaReady = env.db.batch([
			env.db.prepare(`CREATE TABLE IF NOT EXISTS sub_mail (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				recipient TEXT NOT NULL,
				sender TEXT NOT NULL DEFAULT '',
				size INTEGER NOT NULL DEFAULT 0,
				parts INTEGER NOT NULL DEFAULT 0,
				created_at INTEGER NOT NULL
			)`),
			env.db.prepare('CREATE INDEX IF NOT EXISTS idx_sub_mail_created ON sub_mail(created_at)'),
			env.db.prepare(`CREATE TABLE IF NOT EXISTS sub_mail_part (
				mail_id INTEGER NOT NULL,
				seq INTEGER NOT NULL,
				data TEXT NOT NULL,
				PRIMARY KEY (mail_id, seq)
			)`)
		]).catch(error => {
			schemaReady = null;
			throw error;
		});
	}
	return schemaReady;
}

/** domain 变量：JSON 数组（["a.com"]）或逗号分隔（a.com,b.com）都可以 */
function parseDomains(raw) {
	let list = raw;
	if (typeof raw === 'string') {
		try {
			list = JSON.parse(raw);
		} catch {
			list = raw.split(',');
		}
	}
	if (typeof list === 'string') list = [list];
	if (!Array.isArray(list)) return [];
	return [...new Set(list.map(item => String(item).trim().replace(/^@/, '').toLowerCase()).filter(Boolean))];
}

function json(data, status = 200) {
	return new Response(JSON.stringify({ service: SERVICE, ...data }), {
		status,
		headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
	});
}

function safeEqual(a, b) {
	if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

function tokenReady(env) {
	return typeof env.api_token === 'string' && env.api_token.length >= MIN_TOKEN_LENGTH;
}

function authorized(request, env) {
	const header = request.headers.get('authorization') || '';
	const token = header.replace(/^Bearer\s+/i, '').trim() || request.headers.get('x-api-token') || '';
	return safeEqual(token, env.api_token);
}

function toBase64(bytes) {
	let binary = '';
	for (let i = 0; i < bytes.length; i += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	}
	return btoa(binary);
}

async function handleEmail(message, env, ctx) {
	await ensureSchema(env);
	const raw = new Uint8Array(await new Response(message.raw).arrayBuffer());
	const recipient = String(message.to || '').toLowerCase();
	const sender = String(message.from || '');

	// base64 后切块：D1 单行最大约 2MB。batch 在一个事务里执行，主站不会拉到写了一半的邮件
	const base64 = toBase64(raw);
	const parts = [];
	for (let i = 0; i < base64.length; i += PART_CHARS) parts.push(base64.slice(i, i + PART_CHARS));
	await env.db.batch([
		env.db.prepare('INSERT INTO sub_mail (recipient, sender, size, parts, created_at) VALUES (?, ?, ?, ?, ?)')
			.bind(recipient, sender, raw.byteLength, parts.length, Date.now()),
		...parts.map((data, seq) => env.db
			.prepare('INSERT INTO sub_mail_part (mail_id, seq, data) VALUES ((SELECT MAX(id) FROM sub_mail), ?, ?)')
			.bind(seq, data))
	]);

	if (env.main_url && tokenReady(env)) {
		const url = String(env.main_url).trim().replace(/\/+$/, '') + '/api/subWorker/notify';
		ctx.waitUntil(
			fetch(url, {
				method: 'POST',
				headers: { authorization: `Bearer ${env.api_token}` },
				signal: AbortSignal.timeout(10_000)
			})
				.then(res => {
					if (!res.ok) console.warn(`notify main failed: HTTP ${res.status}`);
				})
				.catch(e => console.warn('notify main failed:', e.message))
		);
	}
}

async function info(env) {
	await ensureSchema(env);
	const row = await env.db.prepare('SELECT COUNT(*) AS n, MIN(created_at) AS oldest FROM sub_mail').first();
	return json({
		ok: true,
		name: env.name || 'K-Mail Sub',
		version: VERSION,
		domains: parseDomains(env.domain),
		pending: Number(row?.n) || 0,
		oldest: Number(row?.oldest) || 0
	});
}

async function pull(env, url) {
	await ensureSchema(env);
	const after = Math.max(0, Number(url.searchParams.get('after')) || 0);
	const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 20, 1), 50);

	const { results = [] } = await env.db.prepare(
		'SELECT id, recipient, sender, size, parts, created_at FROM sub_mail WHERE id > ? ORDER BY id LIMIT ?'
	).bind(after, limit + 1).all();

	const items = [];
	let chars = 0;
	for (const row of results.slice(0, limit)) {
		// 按大小估算，超过上限就留到下一次；但至少返回一封
		const estimate = Math.ceil(row.size / 3) * 4;
		if (items.length && chars + estimate > MAX_PULL_CHARS) break;
		const { results: parts = [] } = await env.db
			.prepare('SELECT data FROM sub_mail_part WHERE mail_id = ? ORDER BY seq')
			.bind(row.id)
			.all();
		const raw = parts.map(part => part.data).join('');
		chars += raw.length;
		items.push({ id: row.id, to: row.recipient, from: row.sender, size: row.size, createdAt: row.created_at, raw });
	}

	const countRow = await env.db.prepare('SELECT COUNT(*) AS n FROM sub_mail WHERE id > ?').bind(after).first();
	return json({
		ok: true,
		version: VERSION,
		domains: parseDomains(env.domain),
		items,
		more: results.length > items.length,
		pending: Number(countRow?.n) || 0
	});
}

async function ack(env, request) {
	await ensureSchema(env);
	const body = await request.json().catch(() => ({}));
	const upTo = Number(body.upTo);
	if (!Number.isSafeInteger(upTo) || upTo <= 0) return json({ ok: false, error: 'upTo is required' }, 400);
	const [, res] = await env.db.batch([
		env.db.prepare('DELETE FROM sub_mail_part WHERE mail_id <= ?').bind(upTo),
		env.db.prepare('DELETE FROM sub_mail WHERE id <= ?').bind(upTo)
	]);
	return json({ ok: true, deleted: res.meta?.changes || 0 });
}

export default {
	async fetch(request, env) {
		const url = new URL(request.url);

		if (url.pathname === '/' || url.pathname === '/health') {
			return json({ ok: true, version: VERSION });
		}

		if (!url.pathname.startsWith('/api/')) {
			return json({ ok: false, error: 'Not found' }, 404);
		}

		if (!tokenReady(env)) {
			return json({ ok: false, error: `api_token is not configured (at least ${MIN_TOKEN_LENGTH} characters)` }, 503);
		}

		if (!authorized(request, env)) {
			return json({ ok: false, error: 'Invalid API token' }, 401);
		}

		try {
			if (url.pathname === '/api/info' && request.method === 'GET') return await info(env);
			if (url.pathname === '/api/pull' && request.method === 'GET') return await pull(env, url);
			if (url.pathname === '/api/ack' && request.method === 'POST') return await ack(env, request);
			return json({ ok: false, error: 'Not found' }, 404);
		} catch (e) {
			console.error(e);
			return json({ ok: false, error: e.message || 'Internal error' }, 500);
		}
	},

	async email(message, env, ctx) {
		try {
			await handleEmail(message, env, ctx);
		} catch (e) {
			console.error('sub worker receive failed:', e);
			// 抛出后发件方会收到退信，比静默丢信好
			throw e;
		}
	},

	// 主站长时间没来拉取的邮件，超过保留天数后删除，避免占满 D1
	async scheduled(event, env) {
		await ensureSchema(env);
		const days = Number(env.retention_days ?? DEFAULT_RETENTION_DAYS);
		if (!(days > 0)) return;
		const before = Date.now() - days * 86_400_000;
		await env.db.batch([
			env.db.prepare('DELETE FROM sub_mail_part WHERE mail_id IN (SELECT id FROM sub_mail WHERE created_at < ?)').bind(before),
			env.db.prepare('DELETE FROM sub_mail WHERE created_at < ?').bind(before)
		]);
	}
};
