import PostalMime from 'postal-mime';
import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import KvConst from '../const/kv-const';
import { settingConst } from '../const/entity-const';
import cryptoUtils from '../utils/crypto-utils';
import subWorkerStore from '../utils/sub-worker-store';
import settingService from './setting-service';
import { deliverEmail } from '../email/email';
import { normalizeDomain } from './mail-domain-service';

/*
 * 收信子服务器：部署在其他 Worker（可以是另一个 Cloudflare 账号）上的 mail-sub-worker，只负责收信并暂存。
 * 主站按进度增量拉取，拉回来的邮件和本 Worker 直接收到的邮件走同一套收信规则（deliverEmail），
 * 导入后通知子服务器删掉已拉取的部分。
 *
 * 触发拉取的时机：子服务器收到新邮件后通知主站（实时）、有人打开收件箱、每小时的定时任务、后台手动同步。
 */

const PAGE_SIZE = 20;
// 单次同步最长占用锁的时间；超时后锁自动失效，下一次可以接着拉
const LOCK_TTL = 3 * 60_000;
// 打开收件箱触发的同步，距上次不到这么久就跳过
const LIST_SYNC_INTERVAL = 20_000;
// 同一封邮件导入失败这么多次后跳过，避免一封坏信卡住后面的邮件
const MAX_ITEM_FAILURES = 3;
const MIN_TOKEN_LENGTH = 32;

function executionCtx(c) {
	try {
		return c.executionCtx;
	} catch {
		return undefined;
	}
}

function runInBackground(c, task) {
	const ctx = executionCtx(c);
	const guarded = task.catch(e => console.error('sub worker sync failed:', e));
	if (ctx?.waitUntil) ctx.waitUntil(guarded);
}

/** 统一成 https://host[:port][/path]，去掉结尾的 / */
function normalizeUrl(input) {
	let text = String(input || '').trim();
	if (!text) throw new BizError(t('subWorkerUrlInvalid'));
	if (!/^https?:\/\//i.test(text)) text = 'https://' + text;
	let url;
	try {
		url = new URL(text);
	} catch {
		throw new BizError(t('subWorkerUrlInvalid'));
	}
	if (!['http:', 'https:'].includes(url.protocol)) throw new BizError(t('subWorkerUrlInvalid'));
	return (url.origin + url.pathname).replace(/\/+$/, '');
}

function normalizeDomains(list) {
	return [...new Set((Array.isArray(list) ? list : []).map(normalizeDomain).filter(Boolean))].sort();
}

function base64ToBytes(base64) {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return bytes;
}

/** 调用子服务器接口；把常见失败翻译成能看懂的提示 */
async function callSub(url, apiToken, path, { method = 'GET', body, timeout = 15_000 } = {}) {
	let res;
	try {
		res = await fetch(url + path, {
			method,
			headers: {
				authorization: `Bearer ${apiToken}`,
				accept: 'application/json',
				...(body ? { 'content-type': 'application/json' } : {})
			},
			body: body ? JSON.stringify(body) : undefined,
			signal: AbortSignal.timeout(timeout)
		});
	} catch (e) {
		throw new BizError(t('subWorkerUnreachable', { msg: e.message }));
	}
	const text = await res.text();
	// 同一账号下 Worker 之间用 workers.dev 地址互相请求会被 Cloudflare 拦下
	if (/error code: 1042/.test(text)) throw new BizError(t('subWorker1042'));
	let data = null;
	try {
		data = JSON.parse(text);
	} catch {
		data = null;
	}
	if (res.status === 401) throw new BizError(t('subWorkerTokenInvalid'));
	if (!data || data.service !== 'k-mail-sub') throw new BizError(t('subWorkerBadResponse', { status: res.status }));
	if (!res.ok || data.ok === false) throw new BizError(data.error || t('subWorkerBadResponse', { status: res.status }));
	return data;
}

/** 列表里返回给后台的样子：不带密钥 */
function publicRow(row) {
	const { apiToken, ...rest } = row;
	return { ...rest, apiTokenTail: apiToken ? apiToken.slice(-4) : '' };
}

const subWorkerService = {

	async list(c) {
		return (await subWorkerStore.list(c)).map(publicRow);
	},

	/** 测试连接：没填密钥时用已保存的（编辑时不改密钥） */
	async test(c, { id, url, apiToken }) {
		let token = String(apiToken || '').trim();
		if (!token && id) token = (await subWorkerStore.get(c, Number(id)))?.apiToken || '';
		if (!token) throw new BizError(t('subWorkerTokenRequired'));
		const info = await callSub(normalizeUrl(url), token, '/api/info');
		return { name: info.name || '', version: info.version || '', domains: normalizeDomains(info.domains), pending: Number(info.pending) || 0 };
	},

	async add(c, { name, url, apiToken }) {
		const token = String(apiToken || '').trim();
		if (token.length < MIN_TOKEN_LENGTH) throw new BizError(t('subWorkerTokenShort', { n: MIN_TOKEN_LENGTH }));
		const normalized = normalizeUrl(url);
		const rows = await subWorkerStore.list(c);
		if (rows.some(row => row.url === normalized)) throw new BizError(t('subWorkerExists'));

		const info = await callSub(normalized, token, '/api/info');
		const domains = normalizeDomains(info.domains);
		if (!domains.length) throw new BizError(t('subWorkerNoDomain'));

		const row = await subWorkerStore.add(c, {
			name: String(name || '').trim().slice(0, 40) || info.name || new URL(normalized).hostname,
			url: normalized,
			apiToken: token,
			domains
		});
		await settingService.refresh(c);
		// 子服务器里可能已经攒了一些邮件，加上后马上拉一次
		runInBackground(c, this.syncWorker(c, row.id, { ctx: executionCtx(c) }));
		return publicRow(row);
	},

	async update(c, { id, name, url, apiToken, status }) {
		const row = await subWorkerStore.get(c, Number(id));
		if (!row) throw new BizError(t('subWorkerNotFound'));

		const patch = {};
		if (name !== undefined) patch.name = String(name || '').trim().slice(0, 40) || row.name;
		if (url !== undefined) patch.url = normalizeUrl(url);
		if (apiToken) {
			const token = String(apiToken).trim();
			if (token.length < MIN_TOKEN_LENGTH) throw new BizError(t('subWorkerTokenShort', { n: MIN_TOKEN_LENGTH }));
			patch.apiToken = token;
		}
		if (status !== undefined) {
			patch.status = Number(status) === 1 ? 1 : 0;
			if (patch.status === 0) await this.assertKeepsDomain(c, row);
		}

		// 地址或密钥改了：先确认连得上，顺便更新域名
		if (patch.url || patch.apiToken) {
			const info = await callSub(patch.url || row.url, patch.apiToken || row.apiToken, '/api/info');
			patch.domains = normalizeDomains(info.domains);
		}

		await subWorkerStore.update(c, row.id, patch);
		await settingService.refresh(c);
		return publicRow({ ...row, ...patch });
	},

	async remove(c, id) {
		const row = await subWorkerStore.get(c, Number(id));
		if (!row) return;
		if (row.status === 1) await this.assertKeepsDomain(c, row);
		await subWorkerStore.remove(c, row.id);
		await settingService.refresh(c);
	},

	/** 停用 / 删除子服务器后至少还要剩一个邮箱域名 */
	async assertKeepsDomain(c, row) {
		const own = new Set(row.domains);
		const setting = await settingService.query(c);
		const others = new Set([
			...(setting.envDomains || []),
			...(setting.extraDomains || []),
			...(setting.subWorkers || []).filter(item => item.id !== row.id).flatMap(item => item.domains || [])
		]);
		const domains = await settingService.domains(c);
		if (!domains.some(domain => !own.has(domain) || others.has(domain))) {
			throw new BizError(t('domainLastOne'));
		}
	},

	/** 重新读取子服务器的域名 */
	async refreshDomains(c, id) {
		const row = await subWorkerStore.get(c, Number(id));
		if (!row) throw new BizError(t('subWorkerNotFound'));
		const info = await callSub(row.url, row.apiToken, '/api/info');
		const domains = normalizeDomains(info.domains);
		await subWorkerStore.update(c, row.id, { domains, pending: Number(info.pending) || 0 });
		await settingService.refresh(c);
		return publicRow({ ...row, domains });
	},

	/**
	 * 同步一个子服务器。拿不到锁（正在同步或刚同步过）时直接返回 { skipped: true }。
	 * maxPages：本次最多拉几页，剩下的留给下一次
	 */
	async syncWorker(c, id, { ctx, maxPages = 5, minInterval = 0 } = {}) {
		const setting = await settingService.query(c);
		if (setting.receive === settingConst.receive.CLOSE) {
			return { skipped: true, reason: 'receiveClosed' };
		}

		if (!(await subWorkerStore.tryLock(c, id, LOCK_TTL, minInterval))) {
			return { skipped: true };
		}

		const stats = { imported: 0, rejected: 0, skipped: 0, pending: 0 };
		const row = await subWorkerStore.get(c, id);
		try {
			let cursor = row.cursor;
			let domains = row.domains;
			await subWorkerStore.takeDirty(c, id);

			for (let page = 0; page < maxPages; page++) {
				const data = await callSub(row.url, row.apiToken, `/api/pull?after=${cursor}&limit=${PAGE_SIZE}`, { timeout: 25_000 });

				// 子服务器改了 domain 变量：顺手更新主站的域名列表
				const latestDomains = normalizeDomains(data.domains);
				if (latestDomains.length && latestDomains.join(',') !== domains.join(',')) {
					domains = latestDomains;
					await subWorkerStore.update(c, id, { domains });
					await settingService.refresh(c);
				}

				const items = (data.items || []).filter(item => Number(item.id) > cursor);
				for (const item of items) {
					const outcome = await this.importItem(c, row, domains, item, setting, ctx);
					stats[outcome]++;
					cursor = Number(item.id);
					await subWorkerStore.advance(c, id, cursor, outcome === 'imported' ? 1 : 0);
				}

				if (items.length) {
					// 删掉子服务器上已导入的邮件；失败不要紧，进度在主站，下次会跳过
					await callSub(row.url, row.apiToken, '/api/ack', { method: 'POST', body: { upTo: cursor } })
						.catch(e => console.warn('sub worker ack failed:', e.message));
				}

				stats.pending = Math.max(0, Number(data.pending || 0) - items.length);
				if (data.more) continue;
				// 拉取期间子服务器又通知了新邮件，再拉一轮
				if (await subWorkerStore.takeDirty(c, id)) continue;
				break;
			}

			await subWorkerStore.update(c, id, { lastOkAt: Date.now(), lastError: '', pending: stats.pending });
		} catch (e) {
			console.error(`sub worker ${id} sync failed:`, e);
			await subWorkerStore.update(c, id, { lastError: String(e.message || e).slice(0, 300) }).catch(() => {});
			throw e;
		} finally {
			await subWorkerStore.unlock(c, id).catch(() => {});
		}
		return stats;
	},

	/**
	 * 导入一封：返回 imported（入库）、rejected（被收信规则拒收）、skipped（不属于该子服务器的域名或多次失败）。
	 * 入库失败会抛出，进度不前移，下次重试。
	 */
	async importItem(c, row, domains, item, setting, ctx) {
		const to = String(item.to || '').trim().toLowerCase();
		const domain = to.split('@').pop();
		// 只接收子服务器自己域名下的邮件，避免子服务器往主站的其他域名里塞信
		if (!to.includes('@') || !domains.includes(domain)) {
			console.warn(`sub worker ${row.id}: skip mail ${item.id} to ${to}, domain not served by this sub worker`);
			return 'skipped';
		}

		const failKey = `${KvConst.SUB_WORKER_FAIL}${row.id}:${item.id}`;
		try {
			const email = item.raw ? await PostalMime.parse(base64ToBytes(item.raw)) : { attachments: [], ...(item.parsed || {}) };
			const outcome = await deliverEmail(c.env, ctx, {
				email,
				to,
				envelopeFrom: item.from || '',
				setting
			});
			return outcome.rejected ? 'rejected' : 'imported';
		} catch (e) {
			const failures = Number(await c.env.kv.get(failKey)) + 1;
			if (failures >= MAX_ITEM_FAILURES) {
				console.error(`sub worker ${row.id}: give up mail ${item.id} after ${failures} failures:`, e);
				await c.env.kv.delete(failKey);
				return 'skipped';
			}
			await c.env.kv.put(failKey, String(failures), { expirationTtl: 86400 });
			throw e;
		}
	},

	/** 同步全部启用的子服务器；一个失败不影响其他 */
	async syncAll(c, options = {}) {
		const setting = await settingService.query(c);
		const rows = setting.subWorkers || [];
		await Promise.all(rows.map(row => this.syncWorker(c, row.id, options).catch(() => {})));
	},

	/** 打开收件箱时顺手拉一次，不阻塞接口返回 */
	async syncInBackground(c) {
		const setting = await settingService.query(c).catch(() => null);
		if (!setting?.subWorkers?.length) return;
		runInBackground(c, this.syncAll(c, { ctx: executionCtx(c), maxPages: 2, minInterval: LIST_SYNC_INTERVAL }));
	},

	/** 后台「立即同步」：等同步完成，返回结果 */
	async syncNow(c, id) {
		const row = await subWorkerStore.get(c, Number(id));
		if (!row) throw new BizError(t('subWorkerNotFound'));
		if (row.status !== 1) throw new BizError(t('subWorkerDisabled'));
		const result = await this.syncWorker(c, row.id, { ctx: executionCtx(c), maxPages: 10 });
		if (result.reason === 'receiveClosed') throw new BizError(t('subWorkerReceiveClosed'));
		if (result.skipped) throw new BizError(t('subWorkerBusy'));
		return result;
	},

	/** 子服务器收到新邮件后的通知：凭子服务器的密钥认出是哪一台，马上拉取 */
	async notify(c) {
		const header = c.req.header('authorization') || '';
		const token = header.replace(/^Bearer\s+/i, '').trim();
		if (!token) throw new BizError(t('subWorkerTokenInvalid'), 401);

		const rows = (await subWorkerStore.list(c)).filter(row => row.status === 1);
		const row = rows.find(item => cryptoUtils.safeEqual(item.apiToken, token));
		if (!row) throw new BizError(t('subWorkerTokenInvalid'), 401);

		await subWorkerStore.markDirty(c, row.id);
		runInBackground(c, this.syncWorker(c, row.id, { ctx: executionCtx(c) }));
	}
};

export default subWorkerService;
