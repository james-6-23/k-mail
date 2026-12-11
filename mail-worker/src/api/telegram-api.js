import app from '../hono/hono';
import telegramService from '../service/telegram-service';
import userTelegramService from '../service/user-telegram-service';
import userContext from '../security/user-context';
import result from '../model/result';

app.get('/telegram/getEmail/:token', async (c) => {
	const content = await telegramService.getEmailContent(c, c.req.param());
	c.header('Cache-Control', 'public, max-age=3600, immutable');
	c.header('Content-Security-Policy', `default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'`);
	return c.html(content)
});


// Telegram 机器人 Webhook：用 secret_token 请求头校验，不需要登录
app.post('/telegram/webhook', async (c) => {
	try {
		const ok = await userTelegramService.handleUpdate(c, c.req.header('X-Telegram-Bot-Api-Secret-Token'), await c.req.json().catch(() => null));
		if (!ok) return c.text('Forbidden', 403);
	} catch (e) {
		// 返回 200，避免 Telegram 对同一条消息反复重试
		console.error('Telegram webhook failed:', e);
	}
	return c.json({ ok: true });
});

// 系统设置：管理员修改机器人在 Telegram 里显示的名称与介绍
app.get('/setting/tgBotProfile', async (c) => {
	return c.json(result.ok(await userTelegramService.botProfile(c)));
});

app.put('/setting/tgBotProfile', async (c) => {
	await userTelegramService.setBotProfile(c, await c.req.json().catch(() => ({})));
	return c.json(result.ok());
});

// 个人设置：绑定自己的 Telegram，接收发给自己邮箱的新邮件
app.get('/my/telegram', async (c) => {
	return c.json(result.ok(await userTelegramService.status(c, userContext.getUserId(c))));
});

app.get('/my/telegram/bot', async (c) => {
	return c.json(result.ok(await userTelegramService.botCard(c)));
});

app.post('/my/telegram/bind', async (c) => {
	return c.json(result.ok(await userTelegramService.createBindLink(c, userContext.getUserId(c))));
});

app.put('/my/telegram/mode', async (c) => {
	const { mode } = await c.req.json().catch(() => ({}));
	await userTelegramService.setMode(c, userContext.getUserId(c), mode);
	return c.json(result.ok());
});

app.delete('/my/telegram', async (c) => {
	await userTelegramService.unbind(c, userContext.getUserId(c));
	return c.json(result.ok());
});
