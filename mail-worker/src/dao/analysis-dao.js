const analysisDao = {
	async numberCount(c) {
		const { results } = await c.env.db.prepare(`
            SELECT
				COALESCE(e.receiveTotal, 0) AS receiveTotal,
				COALESCE(e.sendTotal, 0) AS sendTotal,
				COALESCE(e.delReceiveTotal, 0) AS delReceiveTotal,
				COALESCE(e.delSendTotal, 0) AS delSendTotal,
				COALESCE(e.normalReceiveTotal, 0) AS normalReceiveTotal,
				COALESCE(e.normalSendTotal, 0) AS normalSendTotal,
				COALESCE(u.userTotal, 0) AS userTotal,
				COALESCE(u.normalUserTotal, 0) AS normalUserTotal,
				COALESCE(u.delUserTotal, 0) AS delUserTotal,
				COALESCE(a.accountTotal, 0) AS accountTotal,
				COALESCE(a.normalAccountTotal, 0) AS normalAccountTotal,
				COALESCE(a.delAccountTotal, 0) AS delAccountTotal
            FROM
                (
                    SELECT
                        SUM(CASE WHEN type = 0 THEN 1 ELSE 0 END) AS receiveTotal,
                        SUM(CASE WHEN type = 1 THEN 1 ELSE 0 END) AS sendTotal,
                        SUM(CASE WHEN type = 0 AND is_del = 1 THEN 1 ELSE 0 END) AS delReceiveTotal,
                        SUM(CASE WHEN type = 1 AND is_del = 1 THEN 1 ELSE 0 END) AS delSendTotal,
                        SUM(CASE WHEN type = 0 AND is_del = 0 THEN 1 ELSE 0 END) AS normalReceiveTotal,
                        SUM(CASE WHEN type = 1 AND is_del = 0 THEN 1 ELSE 0 END) AS normalSendTotal
                    FROM
                        email
                ) e
            CROSS JOIN (
                SELECT
                    COUNT(*) AS userTotal,
                    SUM(CASE WHEN is_del = 1 THEN 1 ELSE 0 END) AS delUserTotal,
                    SUM(CASE WHEN is_del = 0 THEN 1 ELSE 0 END) AS normalUserTotal
                FROM
                    user
            ) u
            CROSS JOIN (
                SELECT
                    COUNT(*) AS accountTotal,
                    SUM(CASE WHEN is_del = 1 THEN 1 ELSE 0 END) AS delAccountTotal,
                    SUM(CASE WHEN is_del = 0 THEN 1 ELSE 0 END) AS normalAccountTotal
                FROM
                    account
            ) a
        `).all();
		return results[0];
	},

	async userDayCount(c, diffHours, days) {
		return this.dayCount(c, 'user', '1 = 1', diffHours, days);
	},

	async accountDayCount(c, diffHours, days) {
		return this.dayCount(c, 'account', '1 = 1', diffHours, days);
	},

	async receiveDayCount(c, diffHours, days) {
		return this.dayCount(c, 'email', 'type = 0', diffHours, days);
	},

	async sendDayCount(c, diffHours, days) {
		return this.dayCount(c, 'email', 'type = 1', diffHours, days);
	},

	/** 统计窗口内每天的新增条数（按本地时区分日） */
	async dayCount(c, table, where, diffHours, days) {
		const { tzMod, start, end } = this.window(diffHours, days);
		const { results } = await c.env.db.prepare(`
            SELECT
                DATE(create_time, '${tzMod}') AS date,
                COUNT(*) AS total
            FROM
                ${table}
            WHERE
                ${where}
                AND create_time >= ${start}
                AND create_time < ${end}
            GROUP BY
                DATE(create_time, '${tzMod}')
            ORDER BY
                date ASC
        `).all();
		return results;
	},

	/** 统计窗口开始前已注册的用户数，用于绘制累计曲线 */
	async userBaseTotal(c, diffHours, days) {
		const { start } = this.window(diffHours, days);
		const row = await c.env.db.prepare(`
            SELECT COUNT(*) AS total FROM user WHERE create_time < ${start}
        `).first();
		return Number(row?.total || 0);
	},

	/** 今天（本地时区）截至目前的新增数 */
	async todayCount(c, diffHours) {
		const { end } = this.window(diffHours, 0);
		const row = await c.env.db.prepare(`
            SELECT
                (SELECT COUNT(*) FROM email WHERE type = 0 AND create_time >= ${end}) AS receive,
                (SELECT COUNT(*) FROM email WHERE type = 1 AND create_time >= ${end}) AS send,
                (SELECT COUNT(*) FROM user WHERE create_time >= ${end}) AS user,
                (SELECT COUNT(*) FROM account WHERE create_time >= ${end}) AS account
        `).first();
		return {
			receive: Number(row?.receive || 0),
			send: Number(row?.send || 0),
			user: Number(row?.user || 0),
			account: Number(row?.account || 0)
		};
	},

	/** 统计窗口内的收件汇总：收件数、验证码邮件数、收到邮件的邮箱数 */
	async receiveSummary(c, diffHours, days) {
		const { start, end } = this.window(diffHours, days);
		const row = await c.env.db.prepare(`
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN code != '' THEN 1 ELSE 0 END) AS codeTotal,
                COUNT(DISTINCT CASE WHEN account_id > 0 AND status NOT IN (6, 7) THEN account_id END) AS activeAccounts
            FROM
                email
            WHERE
                type = 0
                AND create_time >= ${start}
                AND create_time < ${end}
        `).first();
		return {
			total: Number(row?.total || 0),
			codeTotal: Number(row?.codeTotal || 0),
			activeAccounts: Number(row?.activeAccounts || 0)
		};
	},

	/** 统计窗口内收件最多的发件人（按显示名） */
	async senderNameRank(c, diffHours, days, limit = 6) {
		const { start, end } = this.window(diffHours, days);
		const { results } = await c.env.db.prepare(`
            SELECT
                name,
                COUNT(*) AS total
            FROM
                email
            WHERE
                type = 0
                AND name IS NOT NULL
                AND name != ''
                AND name != 'noreply'
                AND create_time >= ${start}
                AND create_time < ${end}
            GROUP BY
                name
            ORDER BY
                total DESC
            LIMIT ?
        `).bind(limit).all();
		return results;
	},

	/** 统计窗口内收件最多的发件域名 */
	async senderDomainRank(c, diffHours, days, limit = 6) {
		const { start, end } = this.window(diffHours, days);
		const { results } = await c.env.db.prepare(`
            SELECT
                LOWER(SUBSTR(send_email, INSTR(send_email, '@') + 1)) AS name,
                COUNT(*) AS total
            FROM
                email
            WHERE
                type = 0
                AND INSTR(send_email, '@') > 0
                AND create_time >= ${start}
                AND create_time < ${end}
            GROUP BY
                LOWER(SUBSTR(send_email, INSTR(send_email, '@') + 1))
            ORDER BY
                total DESC
            LIMIT ?
        `).bind(limit).all();
		return results;
	},

	/** 统计窗口内收件最多的邮箱 */
	async accountRank(c, diffHours, days, limit = 8) {
		const { start, end } = this.window(diffHours, days);
		const { results } = await c.env.db.prepare(`
            SELECT
                e.account_id AS accountId,
                COALESCE(MAX(a.email), MAX(e.to_email), '') AS email,
                COUNT(*) AS total,
                COALESCE(MAX(a.is_temp), 0) AS isTemp,
                COALESCE(MAX(a.is_del), 1) AS isDel
            FROM
                email e
                LEFT JOIN account a ON a.account_id = e.account_id
            WHERE
                e.type = 0
                AND e.account_id > 0
                AND e.status NOT IN (6, 7)
                AND e.create_time >= ${start}
                AND e.create_time < ${end}
            GROUP BY
                e.account_id
            ORDER BY
                total DESC
            LIMIT ?
        `).bind(limit).all();
		return results;
	},

	/** 统计窗口内收件的「星期 × 小时」分布（本地时区，星期日为 0） */
	async receiveHourHeatmap(c, diffHours, days) {
		const { tzMod, start, end } = this.window(diffHours, days);
		const { results } = await c.env.db.prepare(`
            SELECT
                CAST(strftime('%w', create_time, '${tzMod}') AS INTEGER) AS weekday,
                CAST(strftime('%H', create_time, '${tzMod}') AS INTEGER) AS hour,
                COUNT(*) AS total
            FROM
                email
            WHERE
                type = 0
                AND create_time >= ${start}
                AND create_time < ${end}
            GROUP BY
                weekday, hour
        `).all();
		return results;
	},

	/**
	 * 统计窗口：本地时区下截至昨天的最近 days 天，end 为今天 0 点（均换算回 UTC）。
	 * diffHours 与 days 由服务层计算和校验，可安全拼入 SQL。
	 */
	window(diffHours, days) {
		const { tzMod, tzBack } = this.tzModifiers(diffHours);
		return {
			tzMod,
			start: `datetime('now', '${tzMod}', 'start of day', '-${days} days', '${tzBack}')`,
			end: `datetime('now', '${tzMod}', 'start of day', '${tzBack}')`
		};
	},

	tzModifiers(diffHours) {
		const tzMod = diffHours >= 0 ? `+${diffHours} hours` : `${diffHours} hours`;
		const tzBack = (-diffHours) >= 0 ? `+${-diffHours} hours` : `${-diffHours} hours`;
		return { tzMod, tzBack };
	}

};

export default analysisDao;
