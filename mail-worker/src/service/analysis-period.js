import BizError from '../error/biz-error';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const RANGES = ['today', '24h', '7', '15', '30', '90'];

export const sqlTime = ms => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

// 数据库存 UTC 秒。按本地日历逐日确定边界，不能把今天的 UTC 偏移套到整个季度。
function calendar(timeZone) {
	let formatter;
	try {
		formatter = new Intl.DateTimeFormat('en-GB', {
			timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
			hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
		});
	} catch {
		throw new BizError('Invalid time zone', 400);
	}
	const offset = ms => {
		const parts = {};
		for (const { type, value } of formatter.formatToParts(ms)) {
			if (type !== 'literal') parts[type] = Number(value);
		}
		return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - ms;
	};
	const instant = wall => {
		const first = wall - offset(wall);
		const second = wall - offset(first);
		// 遇到拨快时钟跳过的本地时间，使用跳跃后的时刻。
		if (first !== second && second + offset(second) !== wall) return Math.max(first, second);
		return second;
	};
	return { offset, instant, timeZone: formatter.resolvedOptions().timeZone };
}

// 热力图只需在夏令时切换时拆段，普通时区整个区间只有一段。
function clockSegments(from, until, offset) {
	const segments = [];
	let start = from;
	let shift = offset(start);
	while (start < until) {
		let end = Math.min(start + DAY, until);
		while (end < until && offset(end) === shift) end = Math.min(end + DAY, until);
		if (offset(end - 1000) !== shift) {
			let lo = Math.max(start, end - DAY);
			while (end - lo > 1000) {
				const mid = Math.floor((lo + end) / 2000) * 1000;
				if (offset(mid) === shift) lo = mid;
				else end = mid;
			}
		}
		segments.push([sqlTime(start), sqlTime(end), `${shift / 60000} minutes`]);
		start = end;
		shift = offset(start);
	}
	return segments;
}

// 从热力图跳转的筛选同样使用分段时差。全部邮件传入的是包含末秒的 UTC 范围。
export function activitySegments(startDate, endDate, timeZone) {
	const from = Date.parse(`${startDate}Z`);
	const until = Date.parse(`${endDate}Z`) + 1000;
	if (!Number.isFinite(from) || !Number.isFinite(until) || from >= until || until - from > 92 * DAY) {
		throw new BizError('Invalid activity interval', 400);
	}
	return clockSegments(from, until, calendar(timeZone).offset);
}

function hourly(from, until) {
	const slots = [];
	for (let t = from; t < until; t += HOUR) slots.push([sqlTime(t), sqlTime(Math.min(until, t + HOUR))]);
	return slots;
}

/** 所有区间左闭右开。今日对比昨天同时段，滚动 24 小时对比此前 24 小时，整日截至昨天。 */
export function analysisPeriod(range, zone = 'UTC', now = Date.now()) {
	range = String(range);
	if (!RANGES.includes(range)) throw new BizError('Invalid analytics range', 400);
	const { offset, instant, timeZone } = calendar(zone);
	const at = Math.floor(now / 1000) * 1000;
	const localNow = at + offset(at);
	const midnight = Math.floor(localNow / DAY) * DAY;
	let from, until, current, previous;
	if (range === 'today' || range === '24h') {
		until = at + 1000;
		from = range === 'today' ? instant(midnight) : until - DAY;
		current = hourly(from, until);
		previous = range === 'today'
			? hourly(instant(midnight - DAY), instant(localNow - DAY) + 1000)
			: hourly(from - DAY, from);
	} else {
		const days = Number(range);
		const bounds = Array.from({ length: 2 * days + 1 }, (_, i) => instant(midnight + (i - days * 2) * DAY));
		from = bounds[days];
		until = bounds[days * 2];
		const periods = bounds.slice(1).map((end, i) => [sqlTime(bounds[i]), sqlTime(end)]);
		current = periods.slice(days);
		previous = periods.slice(0, days);
	}
	return {
		range, timeZone, current, previous,
		from: sqlTime(from), until: sqlTime(until),
		asOf: sqlTime(at), tomorrow: sqlTime(at + DAY),
		clock: clockSegments(from, until, offset)
	};
}
