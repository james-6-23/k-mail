import { sql } from 'drizzle-orm';
import { parseHTML } from 'linkedom';
import { extractActionLink } from '../../../shared/action-link';
import email from '../entity/email';
import { attConst } from '../const/entity-const';
import emailUtils from '../utils/email-utils';
import { EMAIL_LIST_TEXT_LEN, emailBriefColumns } from '../lib/email-list-columns';

const TEXT_LIMIT = 4096;
const HTML_LIMIT = 32768;

// 控制 D1 到 Worker 的单页大小；详情仍使用完整正文。计数走既有 (email_id, type) 索引。
export const summaryColumns = {
	...emailBriefColumns,
	accountId: email.accountId,
	userId: email.userId,
	text: sql`substr(${email.text}, 1, ${TEXT_LIMIT + 1})`.as('text'),
	content: sql`CASE WHEN (${email.code} != '' OR ${email.type} = 1) AND trim(${email.text}) != ''
		THEN NULL ELSE substr(${email.content}, 1, ${HTML_LIMIT + 1}) END`.as('content'),
	attCount: sql`(SELECT count(*) FROM attachments a WHERE a.email_id = ${email.emailId} AND a.type = ${attConst.type.ATT})`
};

export function listText(item) {
	const raw = emailUtils.formatText(emailUtils.decodeEntities(item.text)) || emailUtils.htmlToListText(item.content);
	return raw.replace(/\s+/g, ' ').trim().slice(0, EMAIL_LIST_TEXT_LEN);
}

function parseDocument(html) {
	return parseHTML(/<html[\s>]/i.test(html) ? html : `<html><body>${html}</body></html>`).document;
}

export function summarize(list) {
	for (const item of list) {
		item.summaryOnly = true;
		item.listText = listText(item);
		// 列表显示验证码时不需要再解析按钮；详情中仍会解析完整邮件。
		if (!item.code && !item.type) {
			try {
				// 不把截断的 URL 当作可点击的完整链接。
				const html = item.content?.length > HTML_LIMIT ? item.content.slice(0, item.content.lastIndexOf('>') + 1) : item.content;
				const text = item.text?.length > TEXT_LIMIT ? item.text.replace(/\S+$/, '') : item.text;
				item.actionLink = extractActionLink(html, text, item.subject, parseDocument);
			} catch {
				item.actionLink = null;
			}
		}
		delete item.content;
		delete item.text;
	}
	return list;
}
