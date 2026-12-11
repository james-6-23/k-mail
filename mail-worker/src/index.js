import app from './hono/webs';
import { email } from './email/email';
import userService from './service/user-service';
import verifyRecordService from './service/verify-record-service';
import emailService from './service/email-service';
import r2Service from './service/r2-service';
import oauthService from './service/oauth-service';
import analysisService from './service/analysis-service';
import accountService from './service/account-service';
import { handleWsUpgrade } from './websocket/connect';
import proxyService from './service/proxy-service';
import securityRateLimit from './service/security-rate-limit-service';
import mailShareService from './service/mail-share-service';
import codeBackfillService from './service/code-backfill-service';
import translateService from './service/translate-service';
import subWorkerService from './service/sub-worker-service';
import { secureResponse } from './security/response-headers';
export { MailHub } from './websocket/hub'; // Durable Object 必须从 Worker 入口导出
export default {
	 async fetch(req, env, ctx) {

		const url = new URL(req.url)

		// WebSocket：浏览器连 /realtime，转到 MailHub Durable Object
		if (url.pathname === '/realtime') {
			return handleWsUpgrade(req, env);
		}

		// 邮件图片代理：验证邮件正文包含目标 URL 后，由 Worker 代拉图片。
		if (url.pathname === '/proxy') {
			return secureResponse(await proxyService.fetchImage({ env }, url.searchParams), url);
		}

		if (url.pathname.startsWith('/api/')) {
			// Telegram 邮件预览页作为 Mini App 会被 Telegram 网页版放进 iframe，不能禁止嵌入。
			const frameable = url.pathname.startsWith('/api/telegram/getEmail/');
			url.pathname = url.pathname.replace('/api', '')
			req = new Request(url.toString(), req)
			return secureResponse(await app.fetch(req, env, ctx), url, { api: true, frameable });
		}

		if (url.pathname.startsWith('/oss/')) {
			const key = url.pathname.slice('/oss/'.length);
			const resp = await r2Service.toObjResp({ env }, key);
			return secureResponse(resp || new Response('Not Found', { status: 404 }), url);
		}

		 if (['/static/','/attachments/'].some(p => url.pathname.startsWith(p))) {
			 const resp = await r2Service.toObjResp({ env }, url.pathname.substring(1));
			 return secureResponse(resp || new Response('Not Found', { status: 404 }), url);
		 }

		return env.assets.fetch(req);
	},
	email: email,
	async scheduled(c, env, ctx) {
		// 可选的每分钟定时任务：只从收信子服务器拉新邮件（子服务器通知不到主站时的兜底）
		if (c.cron === '* * * * *') {
			await subWorkerService.syncAll({ env }, { ctx }).catch(e => console.warn('sub worker sync skip:', e.message));
			return;
		}

		if (c.cron === '*/30 * * * *') {
			await analysisService.refreshEchartsCache({ env })
			return;
		}

		await verifyRecordService.clearRecord({ env })
		await userService.resetDaySendCount({ env })
		await emailService.completeReceiveAll({ env })
		await emailService.autoClean({ env })
		await accountService.cleanExpired({ env })
		await analysisService.refreshEchartsCache({ env })
		await oauthService.clearNoBindOathUser({ env })
		await securityRateLimit.cleanup({ env })
		await mailShareService.cleanup({ env })
		await translateService.cleanupCache({ env }).catch(e => console.warn('translate cache cleanup skip:', e.message))
		await codeBackfillService.run({ env }, { limit: 200, maxBatches: 3 }).catch(e => console.warn('code backfill skip:', e.message))
		await subWorkerService.syncAll({ env }, { ctx, maxPages: 10 }).catch(e => console.warn('sub worker sync skip:', e.message))
	},
};
