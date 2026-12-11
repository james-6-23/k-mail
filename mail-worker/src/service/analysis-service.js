import analysisDao from '../dao/analysis-dao';
import orm from '../entity/orm';
import email from '../entity/email';
import { desc, count, eq, and, ne, isNotNull } from 'drizzle-orm';
import { emailConst } from '../const/entity-const';
import kvConst from '../const/kv-const';
import dayjs from 'dayjs';
import { toUtc } from '../utils/date-uitil';
import { dashboard } from './dashboard-service';
import { forEachLimit } from '../utils/concurrency';

/** 允许的趋势统计天数，第一个为默认值 */
const RANGE_DAYS = [15, 7, 30, 90];

const analysisService = {

	async echarts(c, params) {
		if (params?.view === 'dashboard' || params?.view === 'domain') {
			return dashboard(c, params, this.analysisCacheEnabled(c));
		}
		params = { ...params, days: this.normalizeDays(params?.days) };

		if (!this.analysisCacheEnabled(c)) {
			return await this.queryEcharts(c, params);
		}

		const cacheKey = this.echartsCacheKey(params);
		const cache = params.refresh === '1' ? null : await c.env.kv.get(cacheKey, { type: 'json' });

		if (cache) {
			return cache;
		}

		return await this.refreshEchartsCacheByKey(c, cacheKey);
	},

	async refreshEchartsCacheByKey(c, cacheKey) {
		const params = this.echartsParamsByCacheKey(cacheKey);
		const data = await this.queryEcharts(c, params);
		await c.env.kv.put(cacheKey, JSON.stringify(data));
		return data;
	},

	async refreshEchartsCache(c) {
		if (!this.analysisCacheEnabled(c)) {
			return;
		}

		const { keys } = await c.env.kv.list({ prefix: kvConst.ANALYSIS_ECHARTS });

		await forEachLimit(keys, 2, key => this.refreshEchartsCacheByKey(c, key.name));
	},

	async queryEcharts(c, params) {

		const { timeZone } = params;
		const days = this.normalizeDays(params.days);

		let utcDate = toUtc().startOf('day');

		let localDate = utcDate.tz(timeZone);

		utcDate = dayjs(utcDate.format('YYYY-MM-DD HH:mm:ss'))

		localDate = dayjs(localDate.format('YYYY-MM-DD HH:mm:ss'))

		//获取时差
		const diffHours = localDate.diff(utcDate, 'hour',true);


		const [
			numberCount,
			nameRatio,
			userDayCountRaw,
			accountDayCountRaw,
			receiveDayCountRaw,
			sendDayCountRaw,
			daySendTotalRaw,
			userBaseTotal,
			today,
			receiveSummary,
			senderNameRank,
			senderDomainRank,
			accountRank,
			hourHeatmap
		] = await Promise.all([
			analysisDao.numberCount(c),

			orm(c)
				.select({ name: email.name, total: count() })
				.from(email)
				.where(and(eq(email.type, emailConst.type.RECEIVE), isNotNull(email.name),ne(email.name,'noreply'), ne(email.name,'')))
				.groupBy(email.name)
				.orderBy(desc(count()))
				.limit(6),


			analysisDao.userDayCount(c, diffHours, days),
			analysisDao.accountDayCount(c, diffHours, days),
			analysisDao.receiveDayCount(c, diffHours, days),
			analysisDao.sendDayCount(c, diffHours, days),

			c.env.kv.get(kvConst.SEND_DAY_COUNT + dayjs().format('YYYY-MM-DD')),

			analysisDao.userBaseTotal(c, diffHours, days),
			analysisDao.todayCount(c, diffHours),
			analysisDao.receiveSummary(c, diffHours, days),
			analysisDao.senderNameRank(c, diffHours, days),
			analysisDao.senderDomainRank(c, diffHours, days),
			analysisDao.accountRank(c, diffHours, days),
			analysisDao.receiveHourHeatmap(c, diffHours, days),
		]);


		const userDayCount = this.filterEmptyDay(userDayCountRaw, timeZone, days);
		const accountDayCount = this.filterEmptyDay(accountDayCountRaw, timeZone, days);
		const receiveDayCount = this.filterEmptyDay(receiveDayCountRaw, timeZone, days);
		const sendDayCount = this.filterEmptyDay(sendDayCountRaw, timeZone, days);

		const daySendTotal = daySendTotalRaw || 0;

		return {
			days,
			numberCount,
			userDayCount,
			accountDayCount,
			userBaseTotal,
			receiveRatio: {
				nameRatio
			},
			emailDayCount: {
				receiveDayCount,
				sendDayCount
			},
			// 发件接口按 UTC 日期累计的投递人数，保留给旧版前端
			daySendTotal: Number(daySendTotal),
			// 以下为统计窗口（截至昨天的最近 days 天）内的数据
			today,
			receiveSummary,
			sourceRank: {
				name: senderNameRank.map(item => ({ name: item.name, total: Number(item.total) })),
				domain: senderDomainRank.map(item => ({ name: item.name, total: Number(item.total) }))
			},
			accountRank: accountRank.map(item => ({
				accountId: Number(item.accountId),
				email: item.email || '',
				total: Number(item.total),
				isTemp: Number(item.isTemp) === 1,
				isDel: Number(item.isDel) === 1
			})),
			hourHeatmap: hourHeatmap.map(item => [Number(item.weekday), Number(item.hour), Number(item.total)])
		};
	},

	filterEmptyDay(data, timeZone, days = RANGE_DAYS[0]) {
		const today = toUtc().tz(timeZone).subtract(1, 'day');
		const previousDays = Array.from({ length: days }, (_, i) => {
			return today.subtract(i, 'day').format('YYYY-MM-DD');
		}).reverse();

		const totals = new Map(data.map(item => [item.date, Number(item.total)]));
		return previousDays.map(day => ({ date: day, total: totals.get(day) || 0 }));
	},

	normalizeDays(days) {
		const n = Number(days);
		return RANGE_DAYS.includes(n) ? n : RANGE_DAYS[0];
	},

	/** 默认天数沿用旧的缓存 key，其余天数追加 `:天数` */
	echartsCacheKey(params = {}) {
		const days = this.normalizeDays(params.days);
		const key = kvConst.ANALYSIS_ECHARTS + encodeURIComponent(params.timeZone || 'UTC');
		return days === RANGE_DAYS[0] ? key : `${key}:${days}`;
	},

	echartsParamsByCacheKey(cacheKey) {
		const [timeZone, days] = cacheKey.replace(kvConst.ANALYSIS_ECHARTS, '').split(':');
		return {
			timeZone: decodeURIComponent(timeZone),
			days: this.normalizeDays(days)
		};
	},

	analysisCacheEnabled(c) {
		return c.env.analysis_cache === true || c.env.analysis_cache === 'true';
	}
}

export default  analysisService
