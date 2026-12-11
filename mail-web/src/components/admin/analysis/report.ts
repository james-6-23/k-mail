import dayjs from 'dayjs'
import type { Lang } from '@/lib/i18n'

export const ranges = ['today', '24h', '7', '15', '30', '90'] as const
export type Range = (typeof ranges)[number]
export type Counts = { received: number; sent: number; active: number; users: number }
export type Interval = { from: string; until: string }
export type Point = Interval & Counts
export type Domain = {
  domain: string
  source: 'main' | 'sub' | 'history'
  received: number
  codes: number
  active: number
  accounts: number
}
export const states = ['delivered', 'submitted', 'bounced', 'delayed', 'failed', 'complaints', 'other'] as const
export type Delivery = (typeof states)[number]
export interface Dashboard extends Interval {
  generatedAt: number
  cached: boolean
  range: Range
  timeZone: string
  summary: Counts
  previous: Counts
  series: Point[]
  prior: Point[]
  userBase: number
  codes: number
  unassigned: number
  delivery: Record<Delivery | 'total', number>
  retained: { received: number; attempts: number; users: number; deleted: number }
  mailboxes: { temporary: number; permanent: number; expired: number; expiring: number; activeVolume: number }
  accounts: { email: string; accountId: number; total: number; isTemp: number; isDel: number }[]
  domains: Domain[]
  senders: { name: string; total: number }[]
  origins: { name: string; total: number }[]
  hours: { weekday: number; hour: number; received: number; sent: number }[]
}

export const num = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 1 })
export const pct = (n: number, total: number) => total ? `${num(100 * n / total)}%` : '—'
export const hourly = (range: Range) => range === 'today' || range === '24h'
export const local = (utc: string) => dayjs(utc.replace(' ', 'T') + 'Z')

export function windowLabel(span: Interval, range: Range) {
  const start = local(span.from)
  const end = local(span.until).subtract(1, 'second')
  if (range === 'today') return `${start.format('MM/DD HH:mm')} – ${end.format('HH:mm')}`
  const format = hourly(range) ? 'MM/DD HH:mm' : 'YYYY/MM/DD'
  return `${start.format(format)} – ${end.format(format)}`
}

export const metricLabels = {
  zh: {
    sender: '发件人', origin: '发件域名', domain: '收件域名', mailbox: '收件邮箱',
    codes: '验证码邮件', unassigned: '无人收件', sent: '已提交或已投递', hour: '时段',
    delivered: '已投递', submitted: '已提交', bounced: '退信', delayed: '延迟', failed: '发送失败',
    complaints: '投诉', other: '其他',
  },
  en: {
    sender: 'Sender', origin: 'Sender domain', domain: 'Receiving domain', mailbox: 'Address',
    codes: 'With codes', unassigned: 'No recipient', sent: 'Submitted or delivered', hour: 'Time slot',
    delivered: 'Delivered', submitted: 'Submitted', bounced: 'Bounced', delayed: 'Delayed', failed: 'Failed',
    complaints: 'Complaints', other: 'Other',
  },
}

export type Metric = keyof typeof metricLabels.zh
export type Drill = (span: Interval, metric: Metric | 'received' | 'attempts' | 'sentHour', match?: string | number, label?: string) => void

/** 报表区间右开，全部邮件的日期筛选右闭。保留精确到秒的边界，避免小时图和今日数据被扩到整天。 */
export const openMail: Drill = (span, metric, match, label) => {
  const outgoing = metric === 'sent' || metric === 'attempts' || metric === 'sentHour' || states.some(state => state === metric)
  const start = local(span.from)
  const end = local(span.until).subtract(1, 'second')
  const params = new URLSearchParams({
    status: outgoing ? 'send' : 'receive',
    from: start.format('YYYY-MM-DD'),
    to: end.format('YYYY-MM-DD'),
  })
  if (start.format('HH:mm:ss') !== '00:00:00' || end.format('HH:mm:ss') !== '23:59:59') {
    params.set('since', String(start.valueOf()))
    params.set('through', String(end.valueOf()))
  }
  if (metric !== 'received' && metric !== 'attempts') params.set('metric', metric === 'sentHour' ? 'hour' : metric)
  if (match !== undefined) params.set('match', String(match))
  if (label) params.set('label', label)
  window.location.hash = `#/all-email?${params}`
}

export function rangeName(range: Range, lang: Lang) {
  if (range === 'today') return lang === 'zh' ? '今日' : 'Today'
  if (range === '24h') return lang === 'zh' ? '24 小时' : '24h'
  return lang === 'zh' ? `${range} 天` : `${range}d`
}
