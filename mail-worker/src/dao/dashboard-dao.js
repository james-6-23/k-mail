import { emailConst } from '../const/entity-const';

const { RECEIVE, SEND } = emailConst.type;
const { SENT, DELIVERED, BOUNCED, COMPLAINED, DELAYED, SAVING, NOONE, FAILED } = emailConst.status;
const accepted = `e.type = ${SEND} AND e.status IN (${SENT}, ${DELIVERED})`;
const incoming = `e.type = ${RECEIVE}`;
const assigned = `e.account_id > 0 AND e.status != ${NOONE}`;
const recipientDomain = `LOWER(SUBSTR(e.to_email, INSTR(e.to_email, '@') + 1))`;

// 分桶边界用一个 JSON 参数，避免 90 天对比时超出绑定参数数目。让 SQLite 先读桶，
// 再对每个互不重叠的区间走 create_time 索引，不在 WHERE 中转换邮件的时间列。
const timeRange = `e.create_time >= json_extract(b.value, '$[0]') AND e.create_time < json_extract(b.value, '$[1]')`;

function traffic(db, slots, asOf) {
	return db.prepare(`
		SELECT b.key AS slot,
			COUNT(*) FILTER (WHERE ${incoming}) AS received,
			COUNT(*) FILTER (WHERE ${accepted}) AS sent,
			COUNT(*) FILTER (WHERE ${incoming} AND e.code != '') AS codes,
			COUNT(*) FILTER (WHERE ${incoming} AND NOT (${assigned})) AS unassigned,
			COUNT(DISTINCT a.account_id) AS active,
			COUNT(*) FILTER (WHERE e.type = ${SEND}) AS attempts,
			COUNT(*) FILTER (WHERE e.type = ${SEND} AND e.status = ${DELIVERED}) AS delivered,
			COUNT(*) FILTER (WHERE e.type = ${SEND} AND e.status = ${BOUNCED}) AS bounced,
			COUNT(*) FILTER (WHERE e.type = ${SEND} AND e.status = ${DELAYED}) AS delayed,
			COUNT(*) FILTER (WHERE e.type = ${SEND} AND e.status = ${COMPLAINED}) AS complaints,
			COUNT(*) FILTER (WHERE e.type = ${SEND} AND e.status = ${FAILED}) AS failed
		FROM json_each(?) b CROSS JOIN email e
		LEFT JOIN account a ON ${incoming} AND ${assigned} AND a.account_id = e.account_id AND a.is_del = 0
			AND (a.expire_time IS NULL OR a.expire_time > ?)
		WHERE ${timeRange} AND e.status != ${SAVING}
		GROUP BY b.key
	`).bind(slots, asOf);
}

function registrations(db, slots, from) {
	return db.prepare(`
		SELECT b.key AS slot, COUNT(*) AS users
		FROM json_each(?) b CROSS JOIN user e WHERE ${timeRange} GROUP BY b.key
		UNION ALL SELECT -1, COUNT(*) FROM user WHERE create_time < ?
	`).bind(slots, from);
}

// 同一邮箱跨天只算一次。两期都用当前有效的邮箱集合，每个域名只聚合一次。
function mailboxes(db, p) {
	return db.prepare(`
		WITH activity AS (
			SELECT e.account_id,
				COUNT(*) FILTER (WHERE e.create_time >= ?) AS volume,
				COUNT(*) FILTER (WHERE e.create_time < ?) AS prior
			FROM email e
			WHERE ${incoming} AND ${assigned} AND e.status != ${SAVING}
				AND e.create_time >= ? AND e.create_time < ?
				AND (e.create_time < ? OR e.create_time >= ?)
			GROUP BY e.account_id
		)
		SELECT LOWER(SUBSTR(a.email, INSTR(a.email, '@') + 1)) AS domain,
			COUNT(*) FILTER (WHERE a.expire_time IS NULL) AS permanent,
			COUNT(*) FILTER (WHERE a.expire_time > ?) AS temporary,
			COUNT(*) FILTER (WHERE a.expire_time > ? AND a.expire_time <= ?) AS expiring,
			COUNT(*) FILTER (WHERE a.expire_time <= ?) AS expired,
			COUNT(*) FILTER (WHERE activity.volume > 0) AS active,
			COUNT(*) FILTER (WHERE activity.prior > 0) AS previousActive,
			COALESCE(SUM(activity.volume), 0) AS activeVolume
		FROM account a LEFT JOIN activity ON a.account_id = activity.account_id
			AND (a.expire_time IS NULL OR a.expire_time > ?)
		WHERE a.is_del = 0 GROUP BY domain
	`).bind(p.from, p.previous.at(-1)[1], p.previous[0][0], p.until, p.previous.at(-1)[1], p.from,
		p.asOf, p.asOf, p.tomorrow, p.asOf, p.asOf);
}

// 对收件范围只提取分组所需的窄列，三个排行复用同一份结果，不按域名逐一查询。
function origins(db, p) {
	return db.prepare(`
		WITH messages AS MATERIALIZED (
			SELECT ${recipientDomain} AS destination, TRIM(e.name) AS sender,
				CASE WHEN INSTR(e.send_email, '@') > 0 THEN LOWER(SUBSTR(e.send_email, INSTR(e.send_email, '@') + 1)) END AS origin,
				e.code != '' AS has_code
			FROM email e WHERE ${incoming} AND e.status != ${SAVING} AND e.create_time >= ? AND e.create_time < ?
		),
		names AS (SELECT sender, COUNT(*) AS n FROM messages
			WHERE sender != '' AND LOWER(sender) != 'noreply' GROUP BY sender ORDER BY n DESC, sender LIMIT 6),
		domains AS (SELECT origin, COUNT(*) AS n FROM messages
			WHERE origin != '' GROUP BY origin ORDER BY n DESC, origin LIMIT 6)
		SELECT 'recipient' AS kind, destination AS name, COUNT(*) AS total, SUM(has_code) AS codes
			FROM messages GROUP BY destination
		UNION ALL SELECT 'sender', sender, n, 0 FROM names
		UNION ALL SELECT 'origin', origin, n, 0 FROM domains
	`).bind(p.from, p.until);
}

function topAddresses(db, p) {
	return db.prepare(`
		SELECT a.account_id AS accountId, a.email, a.expire_time IS NOT NULL AS isTemp,
			a.is_del AS isDel, COUNT(*) AS total
		FROM email e JOIN account a ON a.account_id = e.account_id
		WHERE ${incoming} AND ${assigned} AND e.status != ${SAVING} AND e.create_time >= ? AND e.create_time < ?
		GROUP BY e.account_id ORDER BY total DESC, e.account_id LIMIT 8
	`).bind(p.from, p.until);
}

function hours(db, p) {
	return db.prepare(`
		SELECT CAST(strftime('%w', e.create_time, json_extract(b.value, '$[2]')) AS INTEGER) AS weekday,
			CAST(strftime('%H', e.create_time, json_extract(b.value, '$[2]')) AS INTEGER) AS hour,
			COUNT(*) FILTER (WHERE ${incoming}) AS received, COUNT(*) FILTER (WHERE ${accepted}) AS sent
		FROM json_each(?) b CROSS JOIN email e
		WHERE ${timeRange} AND e.status != ${SAVING} GROUP BY weekday, hour
	`).bind(JSON.stringify(p.clock));
}

function retained(db) {
	// 全站存量只需读 (type, is_del) 所在的覆盖索引。另用保存中部分索引扣掉中断记录，
	// 避免用 status != SAVING 逐行访问带有大段正文的邮件表。
	const counts = `COUNT(*) FILTER (WHERE type = ${RECEIVE}) AS received,
		COUNT(*) FILTER (WHERE type = ${SEND}) AS attempts, COUNT(*) FILTER (WHERE is_del = 1) AS deleted`;
	return db.prepare(`
		SELECT t.received - p.received AS received, t.attempts - p.attempts AS attempts, t.deleted - p.deleted AS deleted,
			(SELECT COUNT(*) FROM user WHERE is_del = 0) AS users
		FROM (SELECT ${counts} FROM email) t
		CROSS JOIN (SELECT ${counts} FROM email WHERE status = ${SAVING}) p
	`);
}

export async function dashboardRows(db, period) {
	const slots = JSON.stringify([...period.previous, ...period.current]);
	const results = await db.batch([
		traffic(db, slots, period.asOf), registrations(db, slots, period.from),
		mailboxes(db, period), origins(db, period), topAddresses(db, period), hours(db, period), retained(db)
	]);
	return results.map(row => row.results);
}

export async function domainTraffic(db, period, domain) {
	const { results } = await db.prepare(`
		SELECT b.key AS slot, COUNT(*) AS received FROM json_each(?) b CROSS JOIN email e
		WHERE ${timeRange} AND ${incoming} AND e.status != ${SAVING} AND ${recipientDomain} = ?
		GROUP BY b.key
	`).bind(JSON.stringify(period.current), domain).all();
	return results;
}
