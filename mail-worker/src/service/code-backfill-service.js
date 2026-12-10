import emailUtils from '../utils/email-utils';
import { extractVerificationCode } from '../utils/code-extractor';

// 记录补算进度：已处理到的 email_id；全部处理完后写 done，之后不再扫描
const CURSOR_KEY = 'code_backfill:cursor';
const DONE = 'done';
// 单封邮件参与识别的 HTML 上限，避免个别超大邮件拖慢整批
const MAX_HTML = 60000;

/**
 * 给历史收件补算验证码。
 * 早期版本只靠 Workers AI 识别，失败的邮件 code 一直为空；收信时的识别结果会落库，之后不会再算。
 * 这里按 email_id 分批，用当前的规则识别重新跑一遍还没有验证码的收件，并记录进度，可以分多次跑完。
 */
const codeBackfillService = {
	async run(c, { limit = 200, maxBatches = 1 } = {}) {
		const kv = c.env.kv;
		const db = c.env.db;
		let cursor = await kv.get(CURSOR_KEY);
		if (cursor === DONE) {
			return { processed: 0, updated: 0, done: true };
		}
		cursor = Number(cursor) || 0;

		let processed = 0;
		let updated = 0;

		for (let batch = 0; batch < maxBatches; batch++) {
			const { results } = await db.prepare(`SELECT email_id AS emailId, subject, text, content FROM email
				WHERE email_id > ? AND type = 0 AND (code IS NULL OR code = '')
				ORDER BY email_id LIMIT ?`).bind(cursor, limit).all();

			const updates = [];
			for (const row of results) {
				const code = extractVerificationCode({
					subject: row.subject || '',
					text: emailUtils.formatText(row.text || ''),
					html: (row.content || '').slice(0, MAX_HTML),
				});
				if (code) {
					updates.push(db.prepare(`UPDATE email SET code = ? WHERE email_id = ? AND (code IS NULL OR code = '')`).bind(code, row.emailId));
				}
			}
			if (updates.length) {
				await db.batch(updates);
			}

			processed += results.length;
			updated += updates.length;

			if (results.length < limit) {
				await kv.put(CURSOR_KEY, DONE);
				return { processed, updated, done: true };
			}

			cursor = results[results.length - 1].emailId;
			await kv.put(CURSOR_KEY, String(cursor));
		}

		return { processed, updated, done: false };
	},
};

export default codeBackfillService;
