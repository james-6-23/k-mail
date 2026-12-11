import app from '../hono/hono';
import result from '../model/result';
import subWorkerService from '../service/sub-worker-service';

// 子服务器收到新邮件后调用；不走登录态，用子服务器的 API 密钥认证
app.post('/subWorker/notify', async (c) => {
	await subWorkerService.notify(c);
	return c.json(result.ok());
});
