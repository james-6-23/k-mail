import app from '../hono/hono';
import emailService from '../service/email-service';
import result from '../model/result';
import subWorkerService from '../service/sub-worker-service';

app.get('/allEmail/list', async (c) => {
	if (!Number(c.req.query('emailId')) && !c.req.query('detailId') && !c.req.query('text') && !c.req.query('startDate') && !c.req.query('endDate')) {
		await subWorkerService.syncInBackground(c);
	}
	const data = await emailService.allList(c, c.req.query());
	return c.json(result.ok(data));
})

app.delete('/allEmail/delete', async (c) => {
	const list = await emailService.physicsDelete(c, c.req.query());
	return c.json(result.ok(list));
})

app.delete('/allEmail/batchDelete', async (c) => {
	await emailService.batchDelete(c, c.req.query());
	return c.json(result.ok());
})

app.get('/allEmail/latest', async (c) => {
	const list = await emailService.allEmailLatest(c, c.req.query());
	return c.json(result.ok(list));
})
