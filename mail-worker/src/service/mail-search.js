import { or, sql } from 'drizzle-orm';
import email from '../entity/email';
import { attConst } from '../const/entity-const';
import BizError from '../error/biz-error';

const attachment = sql`EXISTS (SELECT 1 FROM attachments a WHERE a.email_id = ${email.emailId} AND a.type = ${attConst.type.ATT})`;
const code = sql`${email.code} != ''`;
const unread = sql`${email.unread} = 0`;

// 标识符固定；用户输入（包括 LIKE 的通配符）一律作为字面量绑定。
function contains(column, value) {
	const pattern = '%' + value.replace(/[!%_]/g, '!$&') + '%';
	return sql`${column} LIKE ${pattern} ESCAPE '!'`;
}

export function mailSearch(text, quick) {
	const conditions = [];
	if (quick === 'attachment') conditions.push(attachment);
	if (quick === 'code') conditions.push(code);
	if (quick === 'unread') conditions.push(unread);
	if (!text?.trim()) return conditions;
	const terms = text.trim().match(/(?:[^\s"]+|"[^"]*")+/g) || [];
	if (terms.length > 12 || text.length > 512) throw new BizError('Search: max 12 terms / 512 characters');
	for (const term of terms) {
		const match = /^(from|to|subject|body|code|is|has|after|before):(.+)$/i.exec(term);
		const field = match?.[1].toLowerCase();
		const value = (match?.[2] ?? term).replace(/^"|"$/g, '');
		if (!value) continue;
		switch (field) {
			case 'from': conditions.push(or(contains(email.sendEmail, value), contains(email.name, value))); break;
			case 'to': conditions.push(or(contains(email.toEmail, value), contains(email.recipient, value))); break;
			case 'subject': conditions.push(contains(email.subject, value)); break;
			case 'body': conditions.push(or(contains(email.text, value), contains(email.content, value))); break;
			case 'code': conditions.push(contains(email.code, value)); break;
			case 'after':
			case 'before': {
				const date = new Date(value + 'T00:00:00Z');
				if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
					throw new BizError('Invalid date: YYYY-MM-DD (UTC)');
				}
				conditions.push(field === 'after' ? sql`${email.createTime} >= ${value}` : sql`${email.createTime} < ${value}`);
				break;
			}
			case 'has':
				if (value === 'code') conditions.push(code);
				else if (value === 'attachment') conditions.push(attachment);
				else throw new BizError('has:code / has:attachment');
				break;
			case 'is':
				if (value === 'unread') conditions.push(unread);
				else if (value === 'read') conditions.push(sql`${email.unread} = 1`);
				else throw new BizError('is:read / is:unread');
				break;
			default:
				conditions.push(or(contains(email.subject, value), contains(email.name, value),
					contains(email.sendEmail, value), contains(email.code, value), contains(email.text, value),
					contains(email.content, value)));
		}
	}
	return conditions;
}
