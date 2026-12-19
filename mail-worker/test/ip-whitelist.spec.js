import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { settingConst } from '../src/const/entity-const';
import { ipAllowed } from '../src/security/ip-whitelist';
import settingService from '../src/service/setting-service';
import subWorkerService from '../src/service/sub-worker-service';

vi.mock('../src/websocket/hub', () => ({ MailHub: class {} }));

const ip = '192.0.2.42';
const other = '192.0.2.43';
const request = (env, path, headers = {}, method = 'GET') =>
	worker.fetch(new Request('https://mail.example.test' + path, { headers, method }), env, {});

afterEach(() => vi.restoreAllMocks());

describe('主站 IP 白名单', () => {
	it('未配置时无需 IP，保留静态资源、API 和 WebSocket 的原有行为', async () => {
		const env = { assets: { fetch: vi.fn(() => new Response('home')) } };
		expect(await (await request(env, '/')).text()).toBe('home');
		expect((await request(env, '/api/public/genToken', {}, 'POST')).status).toBe(410);
		expect((await request(env, '/realtime')).status).toBe(426);
	});

	it('支持控制台 JSON 数组及 JSON 文本，按地址匹配 IPv4 和 IPv6', () => {
		for (const value of [[ip, '2001:db8::a'], JSON.stringify([' ' + ip + ' ', '2001:db8::a'])]) {
			expect(ipAllowed(value, ip)).toBe(true);
			expect(ipAllowed(value, '::ffff:192.0.2.42')).toBe(true);
			expect(ipAllowed(value, '2001:0DB8:0:0:0:0:0:000A')).toBe(true);
			expect(ipAllowed(value, other)).toBe(false);
			expect(ipAllowed(value, '2001:db8::b')).toBe(false);
		}
	});

	it('只要配置存在，空列表、格式错误或部分非法都不放行', () => {
		for (const invalid of [[], '[]', '', ' ', null, 'null', false, {}, 'bad json', JSON.stringify(ip),
			[ip, null], [ip, 17], [ip, ''], [ip, '::1%lo0'], [ip, '999.2.3.4'], [ip, '127.1'], [ip, '*']]) {
			expect(ipAllowed(invalid, ip)).toBe(false);
		}
	});

	it('只信任单一 CF-Connecting-IP，忽略客户端传入的其他来源头', async () => {
		const env = { ip_whitelist: [ip], assets: { fetch: vi.fn() } };
		for (const value of [null, '', other, ip + ', ' + other, ip + ':443', '192.0.2.052']) {
			const headers = { 'X-Forwarded-For': ip, 'X-Real-IP': ip, 'X-Mail-Client-IP': ip };
			if (value !== null) headers['CF-Connecting-IP'] = value;
			expect((await request(env, '/', headers)).status).toBe(403);
		}
		expect(env.assets.fetch).not.toHaveBeenCalled();
	});

	it('拒绝时在分派前返回不可缓存的 403，覆盖所有主站入口', async () => {
		const env = { ip_whitelist: [ip], assets: { fetch: vi.fn() }, ws: { getByName: vi.fn() } };
		for (const [path, method = 'GET'] of [
			['/'], ['/login'], ['/assets/index.js'], ['/theme-init.js', 'HEAD'], ['/share'], ['/proxy'],
			['/static/a'], ['/attachments/a'], ['/oss/a'], ['/api/init/test'], ['/api/login', 'OPTIONS'],
			['/api/login', 'POST'], ['/api/setting/set', 'PUT'], ['/api/public/genToken', 'POST'],
			['/api/webhooks', 'POST'], ['/api/subWorker/notify', 'POST'], ['/realtime']
		]) {
			const headers = { 'CF-Connecting-IP': other };
			if (path === '/realtime') headers.Upgrade = 'websocket';
			const res = await request(env, path, headers, method);
			expect(res.status, path).toBe(403);
			expect(res.headers.get('Cache-Control')).toContain('no-store');
			expect(await res.text()).toBe('Forbidden');
		}
		expect(env.assets.fetch).not.toHaveBeenCalled();
		expect(env.ws.getByName).not.toHaveBeenCalled();
	});

	it('命中后保留静态响应及正常鉴权，不给 API 授权', async () => {
		const asset = new Response('asset', { headers: { ETag: '"original"' } });
		const env = { ip_whitelist: JSON.stringify([ip]), assets: { fetch: vi.fn(() => asset) } };
		const headers = { 'CF-Connecting-IP': ip };
		expect(await request(env, '/assets/index.js', headers)).toBe(asset);
		expect((await request(env, '/api/public/genToken', headers, 'POST')).status).toBe(410);
		expect((await (await request(env, '/api/my/loginUserInfo', headers)).json()).code).toBe(401);
		expect((await request(env, '/realtime', headers)).status).toBe(426);
	});

	it('即使所有 HTTP 访问都被拒绝，Email Routing 仍按原有收信设置处理', async () => {
		vi.spyOn(settingService, 'query').mockResolvedValue({ receive: settingConst.receive.CLOSE });
		const message = { setReject: vi.fn() };
		await worker.email(message, { ip_whitelist: [] }, {});
		expect(message.setReject).toHaveBeenCalledWith('Service suspended');
	});

	it('定时收信不经过 HTTP 限制', async () => {
		const sync = vi.spyOn(subWorkerService, 'syncAll').mockResolvedValue(undefined);
		await worker.scheduled({ cron: '* * * * *' }, { ip_whitelist: [] }, {});
		expect(sync).toHaveBeenCalledOnce();
	});
});
