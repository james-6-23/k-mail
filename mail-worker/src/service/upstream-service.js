/*
 * 检查更新：读取上游仓库 main 分支最近的提交，后台拿它和当前部署的提交比较。
 * 由 Worker 代查并在 KV 里缓存，所有管理员共用一份结果；
 * 读的是 commits/main.atom 订阅，不占 GitHub API 的匿名限额。
 */

const REPO = 'james-6-23/k-mail';
const BRANCH = 'main';
const CACHE_KEY = 'upstream_commits:v1';
// 查到结果缓存 30 分钟；查询失败只缓存 5 分钟，稍后自动重试
const OK_TTL = 1800;
const FAIL_TTL = 300;

function decodeEntities(text) {
	return String(text || '')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
		.replace(/&amp;/g, '&');
}

function pick(xml, tag) {
	const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
	return m ? m[1].trim() : '';
}

async function fetchCommits() {
	const res = await fetch(`https://github.com/${REPO}/commits/${BRANCH}.atom`, {
		headers: { 'user-agent': 'k-mail-update-check', accept: 'application/atom+xml' },
		signal: AbortSignal.timeout(10_000)
	});
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const xml = await res.text();
	if (!xml.includes('<feed')) throw new Error('invalid feed');

	return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)]
		.map(([, entry]) => {
			const sha = entry.match(/Commit\/([0-9a-f]{7,40})/)?.[1] || '';
			// 正文是转义过的 <pre>…</pre>，还原后去掉标签就是完整的提交说明
			const message = decodeEntities(decodeEntities(pick(entry, 'content')).replace(/<[^>]+>/g, '')).trim();
			return {
				sha,
				title: decodeEntities(pick(entry, 'title')).replace(/\s+/g, ' ').trim(),
				message,
				time: pick(entry, 'updated'),
				url: entry.match(/<link[^>]*href="([^"]+)"/)?.[1] || `https://github.com/${REPO}/commit/${sha}`
			};
		})
		.filter(item => item.sha);
}

const upstreamService = {

	/** 返回 { ok, repo, branch, commits, checkedAt }；commits 按时间倒序，最多约 20 条 */
	async commits(c, force = false) {
		if (!force) {
			const cached = await c.env.kv.get(CACHE_KEY, { type: 'json' }).catch(() => null);
			if (cached) return cached;
		}

		let result;
		try {
			result = { ok: true, repo: REPO, branch: BRANCH, commits: await fetchCommits(), checkedAt: Date.now() };
		} catch (e) {
			console.warn('upstream check failed:', e.message);
			result = { ok: false, repo: REPO, branch: BRANCH, commits: [], checkedAt: Date.now() };
		}

		await c.env.kv.put(CACHE_KEY, JSON.stringify(result), { expirationTtl: result.ok ? OK_TTL : FAIL_TTL }).catch(() => {});
		return result;
	}
};

export default upstreamService;
