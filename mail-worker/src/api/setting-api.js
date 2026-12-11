import app from '../hono/hono';
import result from '../model/result';
import settingService from '../service/setting-service';
import userContext from "../security/user-context";
import mailDomainService from '../service/mail-domain-service';

app.put('/setting/set', async (c) => {
	await settingService.set(c, await c.req.json());
	return c.json(result.ok());
});

app.get('/setting/query', async (c) => {
	const setting = await settingService.get(c);
	return c.json(result.ok(setting));
});

app.get('/setting/runtime', async (c) => {
	const runtime = await settingService.runtime(c);
	return c.json(result.ok(runtime));
});

app.get('/setting/websiteConfig', async (c) => {
	const setting = await settingService.websiteConfig(c);
	return c.json(result.ok(setting));
})

app.put('/setting/setBackground', async (c) => {
	const key = await settingService.setBackground(c, await c.req.json());
	return c.json(result.ok(key));
});

app.delete('/setting/deleteBackground', async (c) => {
	await settingService.deleteBackground(c);
	return c.json(result.ok());
});

app.put('/setting/setBlacklist', async (c) => {
	const setting = await settingService.setBlacklist(c, await c.req.json());
	return c.json(result.ok(setting));
})


// 邮箱域名：部署变量里的只读，后台可以添加 / 删除；添加时顺便检查 MX 是否接入了 Cloudflare 邮件路由
app.get('/setting/domainList', async (c) => {
	return c.json(result.ok(await mailDomainService.list(c)));
});

app.get('/setting/domainCheck', async (c) => {
	return c.json(result.ok(await mailDomainService.checkMx(c.req.query('domain'))));
});

app.post('/setting/domainAdd', async (c) => {
	const { domain } = await c.req.json().catch(() => ({}));
	return c.json(result.ok(await mailDomainService.add(c, domain)));
});

app.delete('/setting/domainDelete', async (c) => {
	await mailDomainService.remove(c, c.req.query('domain'));
	return c.json(result.ok());
});
