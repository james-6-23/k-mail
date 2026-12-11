import { sql } from 'drizzle-orm';
import { extractTextActionLink } from '../../../shared/action-link';
import email from '../entity/email';
import { attConst } from '../const/entity-const';
import emailUtils from '../utils/email-utils';
import { EMAIL_LIST_TEXT_LEN, emailBriefColumns } from '../lib/email-list-columns';

const TEXT_LIMIT = 1024;
const HTML_LIMIT = 3072;
const LINK_LIMIT = 3;
const textPrefix = sql`substr(${email.text}, 1, ${TEXT_LIMIT + 1})`;

// 控制 D1 到 Worker 的单页大小；详情仍使用完整正文。计数走既有 (email_id, type) 索引。
export const summaryColumns = {
	...emailBriefColumns,
	accountId: email.accountId,
	userId: email.userId,
	text: textPrefix.as('text'),
	// 有文本摘要和链接时不再重复取 HTML；纯 HTML 邮件从 body 开始，跳过大段模板样式。
	content: sql`CASE WHEN trim(${textPrefix}, ' ' || char(9,10,13)) != ''
		AND (${email.code} != '' OR ${email.type} = 1 OR ${textPrefix} LIKE '%https://%' OR ${textPrefix} LIKE '%http://%')
		THEN NULL ELSE substr(${email.content}, max(1, instr(${email.content}, '<body')), ${HTML_LIMIT}) END`.as('content'),
	attCount: sql`(SELECT count(*) FROM attachments a WHERE a.email_id = ${email.emailId} AND a.type = ${attConst.type.ATT})`
};

export function listText(item) {
	const raw = emailUtils.formatText(emailUtils.decodeEntities(item.text)) || emailUtils.htmlToListText(item.content);
	return raw.replace(/\s+/g, ' ').trim().slice(0, EMAIL_LIST_TEXT_LEN);
}

function anchorHref(attributes) {
	// 只取真正的 href，排除 data-href 或 title 等其他属性值内的链接。
	for (const attr of attributes.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+)))?/g)) {
		if (attr[1].toLowerCase() !== 'href') continue;
		const url = emailUtils.decodeEntities(attr[2] ?? attr[3] ?? attr[4]);
		return /^https?:\/\/[^\s<>"']+$/i.test(url) ? url : null;
	}
	return null;
}

// 列表不构建 DOM。只对短文本及少量完整锚点做快速识别，详情页仍用全文和 DOM 打分。
function previewLink(item) {
	const subject = (item.subject || '').slice(0, 200);
	const raw = item.text || '';
	// D1 多读一个字符，截断时丢弃末尾可能不完整的 URL。
	let end = Math.min(raw.length, TEXT_LIMIT);
	if (raw.length > TEXT_LIMIT) while (end > 0 && !/\s/.test(raw[end])) end--;
	const plain = extractTextActionLink(raw.slice(0, end), subject, LINK_LIMIT);
	if (plain) return plain;
	if (!item.content || !/<a\s/i.test(item.content)) return null;

	const html = item.content.replace(/<!--[\s\S]*?(?:-->|$)|<(style|script|head)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, '');
	let seen = 0;
	for (const anchor of html.matchAll(/<a\s([^<>]*)>([\s\S]{0,320}?)<\/a\s*>/gi)) {
		if (++seen > LINK_LIMIT) break;
		const url = anchorHref(anchor[1]);
		if (!url) continue;
		// 每个按钮单独匹配，避免把上一个按钮的标签或正文中展示的网址当成当前跳转地址。
		const label = emailUtils.htmlToListText(anchor[2]).replace(/https?:\/\/\S+/gi, '').slice(0, 120);
		const link = extractTextActionLink(`${label} ${url}`, subject);
		if (link && link.url === new URL(url).href) return link;
	}
	return null;
}

export function summarize(list) {
	for (const item of list) {
		// 截断的标签不能进入可见摘要。
		if (item.content && item.content.lastIndexOf('<') > item.content.lastIndexOf('>')) {
			item.content = item.content.slice(0, item.content.lastIndexOf('<'));
		}
		item.summaryOnly = true;
		item.listText = listText(item);
		// 列表显示验证码时不需要再解析按钮；详情中仍会解析完整邮件。
		if (!item.code && !item.type) {
			try {
				item.actionLink = previewLink(item);
			} catch {
				item.actionLink = null;
			}
		}
		delete item.content;
		delete item.text;
	}
	return list;
}
