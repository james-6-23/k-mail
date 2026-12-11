import PostalMime from 'postal-mime';
import emailService from '../service/email-service';
import accountService from '../service/account-service';
import settingService from '../service/setting-service';
import attService from '../service/att-service';
import constant from '../const/constant';
import fileUtils from '../utils/file-utils';
import { emailConst, isDel, settingConst } from '../const/entity-const';
import emailUtils from '../utils/email-utils';
import roleService from '../service/role-service';
import userService from '../service/user-service';
import telegramService from '../service/telegram-service';
import userTelegramService from '../service/user-telegram-service';
import { extractVerificationCode } from '../utils/code-extractor';
import webhookService from '../service/webhook-service';
import { notifyMailWs } from '../websocket/notify';
import tempMailUtils from '../utils/temp-mail-utils';

export async function email(message, env, ctx) {

	try {

		const {
			receive,
			tgChatId,
			tgBotStatus,
			forwardStatus,
			forwardEmail,
			webhookStatus,
			webhookUrl,
			webhookRetry,
			webhookSecret,
			ruleEmail,
			ruleType,
			r2Domain,
			noRecipient,
			blackSubject,
			blackContent,
			blackFrom
		} = await settingService.query({ env });

		if (receive === settingConst.receive.CLOSE) {
			message.setReject('Service suspended');
			return;
		}

		// 使用 ArrayBuffer 一次性读取原始邮件流，避免逐 chunk 解码引发多字节 UTF-8 乱码
		const rawEmail = await new Response(message.raw).arrayBuffer();
		const email = await PostalMime.parse(rawEmail);


		const blockFlag = checkBlock(blackSubject, blackContent, blackFrom, email);

		if (blockFlag) {
			message.setReject('Message rejected');
			return;
		}

		let account = await accountService.selectByEmailIncludeDel({ env: env }, message.to);

		if (!account) {
			const baseEmail = emailUtils.getBaseEmail(message.to);
			if (baseEmail && baseEmail !== message.to) {
				account = await accountService.selectByEmailIncludeDel({ env: env }, baseEmail);
			}
		}

		// 若临时邮箱已过有效期，则视为无效收件人
		if (account && account.expireTime && tempMailUtils.isExpired(account.expireTime)) {
			account = null;
		}

		if (!account && noRecipient === settingConst.noRecipient.CLOSE) {
			message.setReject('Recipient not found');
			return;
		}

		let userRow = {}

		if (account) {
			 userRow = await userService.selectByIdIncludeDel({ env: env }, account.userId);
		}

		if (account && userRow.email !== env.admin) {

			let { banEmail, availDomain } = await roleService.selectByUserId({ env: env }, account.userId);

			if (!roleService.hasAvailDomainPerm(availDomain, message.to)) {
				message.setReject('The recipient is not authorized to use this domain.');
				return;
			}

			if(roleService.isBanEmail(banEmail, email.from.address)) {
				message.setReject('The recipient is disabled from receiving emails.');
				return;
			}

		}


		if (!email.to) {
			email.to = [{ address: message.to, name: emailUtils.getName(message.to)}]
		}

		const toName = email.to.find(item => item.address === message.to)?.name || '';
		const code = extractVerificationCode({
			subject: email.subject || '',
			text: emailUtils.formatText(email.text || ''),
			html: email.html || ''
		});
		const fromAddress = email.from?.address || '';

		const params = {
			toEmail: message.to,
			toName: toName,
			sendEmail: fromAddress,
			name: email.from?.name || emailUtils.getName(fromAddress),
			senderEmail: message.from || '',
			subject: email.subject,
			code,
			content: email.html,
			text: email.text,
			cc: email.cc ? JSON.stringify(email.cc) : '[]',
			bcc: email.bcc ? JSON.stringify(email.bcc) : '[]',
			recipient: JSON.stringify(email.to),
			inReplyTo: email.inReplyTo,
			relation: email.references,
			messageId: email.messageId,
			userId: account ? account.userId : 0,
			accountId: account ? account.accountId : 0,
			isDel: isDel.DELETE,
			status: emailConst.status.SAVING
		};

		const attachments = [];
		const cidAttachments = [];

		for (let item of email.attachments) {
			let attachment = { ...item };
			attachment.key = constant.ATTACHMENT_PREFIX + await fileUtils.getBuffHash(attachment.content) + fileUtils.getExtFileName(item.filename);
			attachment.size = item.content.length ?? item.content.byteLength;
			attachments.push(attachment);
			if (attachment.contentId) {
				cidAttachments.push(attachment);
			}
		}

		let emailRow = await emailService.receive({ env }, params, cidAttachments, r2Domain);

		attachments.forEach(attachment => {
			attachment.emailId = emailRow.emailId;
			attachment.userId = emailRow.userId;
			attachment.accountId = emailRow.accountId;
		});

		try {
			if (attachments.length > 0) {
				await attService.addAtt({ env }, attachments);
			}
		} catch (e) {
			console.error(e);
		}

		emailRow = await emailService.completeReceive({ env }, account ? emailConst.status.RECEIVE : emailConst.status.NOONE, emailRow.emailId);

		// 有账号才推个人收件箱；无人收件（无 account / userId=0）只推全部邮件。
		notifyMailWs(env, ctx, emailRow);

		// 收件人自己绑定的 Telegram：与管理员的转发规则无关
		if (account) {
			const personal = userTelegramService.notify({ env }, emailRow).catch(e => {
				console.error('个人 Telegram 推送失败：', e);
			});
			if (ctx?.waitUntil) ctx.waitUntil(personal);
			else await personal;
		}

		if (ruleType === settingConst.ruleType.RULE) {
			if (!emailService.matchForwardRule({
				ruleEmail,
				userEmail: userRow?.email
			})) {
				return;
			}
		}

		// 将外部推送（TG / 邮箱转发 / Webhook）异步放入 waitUntil，避免阻塞收信主流程
		const bgTasks = [];

		if (tgBotStatus === settingConst.tgBotStatus.OPEN && tgChatId) {
			bgTasks.push(
				telegramService.sendEmailToBot({ env }, emailRow).catch(e => {
					console.error('Telegram 推送失败：', e);
				})
			);
		}

		if (forwardStatus === settingConst.forwardStatus.OPEN && forwardEmail) {
			const emails = forwardEmail.split(',').map(s => s.trim()).filter(Boolean);
			for (const target of emails) {
				bgTasks.push(
					message.forward(target).catch(e => {
						console.error(`转发邮箱 ${target} 失败：`, e);
					})
				);
			}
		}

		if (webhookStatus === settingConst.webhookStatus.OPEN && webhookUrl) {
			bgTasks.push(
				webhookService.sendEmail({ env }, emailRow, webhookUrl, webhookRetry, webhookSecret).catch(e => {
					console.error('Webhook 推送失败：', e);
				})
			);
		}

		if (bgTasks.length > 0) {
			const runAll = Promise.allSettled(bgTasks);
			if (ctx?.waitUntil) {
				ctx.waitUntil(runAll);
			} else {
				await runAll;
			}
		}

	} catch (e) {
		console.error('邮件接收异常: ', e);
		throw e
	}
}

function checkBlock(blackSubjectStr, blackContentStr, blackFromStr, email) {

	const blackFromList = blackFromStr ? blackFromStr.split(',') : []
	const blackContentList = blackContentStr ? blackContentStr.split(',') : []
	const blackSubjectList = blackSubjectStr ? blackSubjectStr.split(',') : []

	for (const blackSubject of blackSubjectList) {
		if (email.subject?.includes(blackSubject)) {
			return true
		}
	}

	for (const blackContent of blackContentList) {
		if (email.html?.includes(blackContent) || email.text?.includes(blackContent)) {
			return true
		}
	}

	for (const blackFrom of blackFromList) {
		if (email.from.address === blackFrom || emailUtils.getDomain(email.from.address) === blackFrom) {
			return true
		}
	}

	return false

}
