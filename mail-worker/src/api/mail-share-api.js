import app from '../hono/hono';
import result from '../model/result';
import userContext from '../security/user-context';
import mailShareService from '../service/mail-share-service';
import translateService from '../service/translate-service';

app.use('/mail-share/*', async (c, next) => {
	c.header('Cache-Control', 'no-store');
	c.header('Referrer-Policy', 'no-referrer');
	await next();
});

app.get('/mail-share/list', async (c) => {
	const list = await mailShareService.list(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(list));
});

app.post('/mail-share/create', async (c) => {
	const data = await mailShareService.create(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.delete('/mail-share/revoke', async (c) => {
	await mailShareService.revoke(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok());
});

// 以下两个接口免登录，凭分享 token 访问；token 放在请求体里，不进 URL 和访问日志。
app.post('/mail-share/read', async (c) => {
	const data = await mailShareService.read(c, await c.req.json().catch(() => ({})));
	data.translate = await translateService.available(c);
	return c.json(result.ok(data));
});

app.post('/mail-share/content', async (c) => {
	const data = await mailShareService.content(c, await c.req.json().catch(() => ({})));
	return c.json(result.ok(data));
});
