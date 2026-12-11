import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import dayjs from 'dayjs'
import { toast } from 'sonner'
import { getInstanceByDom } from 'echarts/core'
import {
  ArrowDownRight,
  ArrowUpRight,
  AtSign,
  Ban,
  BarChart3,
  Clock,
  Inbox,
  Mails,
  Minus,
  RefreshCw,
  Send,
  UserRound,
} from 'lucide-react'
import { http } from '@/lib/api'
import { useTheme } from '@/lib/theme'
import { getAccentPalette, resolveAccent, useUiPreferences } from '@/lib/preferences'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui'
import { EmptyState, PageShell, Select, pick, type AdminPageProps } from './kit'
import { EChart, graphic, type ChartClickParams, type ChartOption, type ChartSize } from './analysis/EChart'

const DICT = {
  zh: {
    title: '数据分析',
    desc: '顶部卡片为累计总数，趋势统计截至昨天的最近 {n} 天（时区：{tz}）',
    refresh: '刷新',
    updatedAt: '更新于 {time}',
    autoOff: '不自动刷新',
    auto1: '每 1 分钟刷新',
    auto5: '每 5 分钟刷新',
    rangeOption: '{n} 天',
    rangeLabel: '统计范围',
    totalReceived: '累计收件',
    totalSent: '累计发件',
    totalMailboxes: '邮箱总数',
    totalUsers: '用户总数',
    active: '正常',
    deleted: '删除',
    today: '今日',
    todayTip: '今天截至目前的新增数',
    yesterdayNew: '昨日新增',
    vsPrev: '较前一日',
    activeRate: '正常占比',
    activeRateTip: '正常邮箱占全部邮箱的比例',
    flat: '持平',
    viewDetail: '点击查看',
    emailSource: '邮件来源',
    emailSourceDesc: '近 {n} 天收件最多的发件人 · 点击查看其邮件',
    emailSourceDomainDesc: '近 {n} 天收件最多的发件域名 · 点击查看其邮件',
    byName: '发件人',
    byDomain: '域名',
    others: '其他',
    sourceTotal: '合计',
    userGrowth: '用户增长',
    userGrowthDesc: '最近 {n} 天每日新增与累计用户',
    cumulative: '累计用户',
    cumulativeShort: '累计',
    emailGrowth: '邮件增长',
    emailGrowthDesc: '最近 {n} 天每日收发件 · 点击柱子查看当天邮件',
    ma7: '7 日均线',
    range: '近 {n} 天',
    newUsers: '新增',
    avg: '日均',
    received: '收件',
    sent: '发件',
    overview: '收发概况',
    overviewDesc: '今日实时收发与近 {n} 天汇总',
    todayReceived: '今日收件',
    sentToday: '今日发件',
    yesterdayValue: '昨日 {n}',
    periodReceived: '近 {n} 天收件',
    periodSent: '近 {n} 天发件',
    avgReceived: '日均收件',
    codeMail: '验证码邮件',
    codeMailTip: '识别出验证码的收件数量及其占比',
    ratio: '收发占比',
    emailReceived: '接收',
    emailSent: '发送',
    growthTotalUsers: '新增用户',
    heatmap: '收件时段',
    heatmapDesc: '近 {n} 天按星期与小时统计的收件分布',
    weekdays: '周日,周一,周二,周三,周四,周五,周六',
    peak: '高峰',
    mailUnit: '封',
    less: '少',
    more: '多',
    accountRank: '收件邮箱排行',
    accountRankDesc: '近 {n} 天收件最多的邮箱 · 点击查看其邮件',
    activeAccounts: '活跃邮箱',
    activeAccountsTip: '统计范围内收到过邮件的邮箱数',
    tempTag: '临时',
    deletedTag: '已删除',
    emptyUsers: '近 {n} 天暂无新用户',
    emptyUsersHint: '有新用户注册后，这里会显示每日趋势',
    emptyEmails: '近 {n} 天暂无收发邮件',
    emptyEmailsHint: '收到或发出邮件后，这里会显示每日趋势',
    emptySource: '近 {n} 天暂无收件来源',
    emptySourceHint: '收到邮件后，这里会显示主要发件人',
    emptyHeatmap: '近 {n} 天暂无收件',
    emptyHeatmapHint: '收到邮件后，这里会显示一周内各时段的收件分布',
    emptyAccounts: '近 {n} 天暂无邮箱收件',
    emptyAccountsHint: '收到邮件后，这里会显示收件最多的邮箱',
    sendDisabled: '发件未启用',
    sendDisabledHint: '可在系统设置中开启',
    loadFailed: '加载失败',
    loadFailedDesc: '无法获取统计数据，请稍后重试',
    retry: '重试',
  },
  en: {
    title: 'Analytics',
    desc: 'Top cards show all-time totals. Trends cover the {n} days up to yesterday (time zone: {tz})',
    refresh: 'Refresh',
    updatedAt: 'Updated {time}',
    autoOff: 'No auto refresh',
    auto1: 'Every 1 min',
    auto5: 'Every 5 min',
    rangeOption: '{n}d',
    rangeLabel: 'Range',
    totalReceived: 'All-time Received',
    totalSent: 'All-time Sent',
    totalMailboxes: 'Total Addresses',
    totalUsers: 'Total Users',
    active: 'Active',
    deleted: 'Deleted',
    today: 'Today',
    todayTip: 'New so far today',
    yesterdayNew: 'Yesterday',
    vsPrev: 'vs. day before',
    activeRate: 'Active rate',
    activeRateTip: 'Share of addresses that are active',
    flat: 'Flat',
    viewDetail: 'Click to view',
    emailSource: 'Email Source',
    emailSourceDesc: 'Top senders over the last {n} days · click to view their mail',
    emailSourceDomainDesc: 'Top sender domains over the last {n} days · click to view their mail',
    byName: 'Sender',
    byDomain: 'Domain',
    others: 'Others',
    sourceTotal: 'Total',
    userGrowth: 'User Growth',
    userGrowthDesc: 'New and total users per day over the last {n} days',
    cumulative: 'Total users',
    cumulativeShort: 'Total',
    emailGrowth: 'Email Growth',
    emailGrowthDesc: 'Mail per day over the last {n} days · click a bar to view that day',
    ma7: '7-day avg',
    range: 'Last {n}d',
    newUsers: 'New',
    avg: 'Avg/day',
    received: 'Received',
    sent: 'Sent',
    overview: 'Mail Overview',
    overviewDesc: 'Live counts for today and totals for the last {n} days',
    todayReceived: 'Received today',
    sentToday: 'Sent today',
    yesterdayValue: 'Yesterday {n}',
    periodReceived: 'Received ({n}d)',
    periodSent: 'Sent ({n}d)',
    avgReceived: 'Received / day',
    codeMail: 'Verification codes',
    codeMailTip: 'Received mail with a detected verification code',
    ratio: 'Received / sent',
    emailReceived: 'Received',
    emailSent: 'Sent',
    growthTotalUsers: 'New users',
    heatmap: 'Arrival Times',
    heatmapDesc: 'Received mail by weekday and hour over the last {n} days',
    weekdays: 'Sun,Mon,Tue,Wed,Thu,Fri,Sat',
    peak: 'Peak',
    mailUnit: 'mails',
    less: 'Less',
    more: 'More',
    accountRank: 'Top Addresses',
    accountRankDesc: 'Addresses receiving the most mail over the last {n} days · click to view',
    activeAccounts: 'Active',
    activeAccountsTip: 'Addresses that received mail in this range',
    tempTag: 'Temp',
    deletedTag: 'Deleted',
    emptyUsers: 'No new users in the last {n} days',
    emptyUsersHint: 'Daily sign-ups will show up here',
    emptyEmails: 'No mail in the last {n} days',
    emptyEmailsHint: 'Daily received and sent mail will show up here',
    emptySource: 'No senders in the last {n} days',
    emptySourceHint: 'Top senders will show up once mail arrives',
    emptyHeatmap: 'No mail in the last {n} days',
    emptyHeatmapHint: 'The weekly arrival pattern will show up once mail arrives',
    emptyAccounts: 'No mail received in the last {n} days',
    emptyAccountsHint: 'Addresses receiving the most mail will show up here',
    sendDisabled: 'Sending disabled',
    sendDisabledHint: 'Enable it in System Settings',
    loadFailed: 'Failed to load',
    loadFailedDesc: 'Could not fetch analytics data. Please try again later.',
    retry: 'Retry',
  },
}

type TT = ReturnType<typeof pick<(typeof DICT)['zh']>>

interface NumberCount {
  receiveTotal: number
  sendTotal: number
  accountTotal: number
  userTotal: number
  normalReceiveTotal: number
  normalSendTotal: number
  normalAccountTotal: number
  normalUserTotal: number
  delReceiveTotal: number
  delSendTotal: number
  delAccountTotal: number
  delUserTotal: number
}

interface DayCount {
  date: string
  total: number
}

interface NameTotal {
  name: string | null
  total: number
}

interface AccountRankItem {
  accountId: number
  email: string
  total: number
  isTemp: boolean
  isDel: boolean
}

/** 新增字段均为可选，兼容尚未升级的后端 */
interface EchartsData {
  days?: number
  numberCount: NumberCount
  userDayCount: DayCount[]
  accountDayCount?: DayCount[]
  userBaseTotal?: number
  receiveRatio: { nameRatio: NameTotal[] }
  emailDayCount: { receiveDayCount: DayCount[]; sendDayCount: DayCount[] }
  daySendTotal: number
  today?: { receive: number; send: number; user: number; account: number }
  receiveSummary?: { total: number; codeTotal: number; activeAccounts: number }
  sourceRank?: { name: NameTotal[]; domain: NameTotal[] }
  accountRank?: AccountRankItem[]
  /** [星期（0 为周日）, 小时, 数量] */
  hourHeatmap?: Array<[number, number, number]>
}

interface Palette {
  text: string
  text2: string
  text3: string
  line: string
  lineStrong: string
  tooltipBg: string
  primary: string
  secondary: string
  pieBorder: string
  other: string
  pie: string[]
}

const LIGHT: Palette = {
  text: '#1b1f26',
  text2: '#4a5361',
  text3: '#8b93a1',
  line: '#e8ebf0',
  lineStrong: '#d7dce5',
  tooltipBg: '#ffffff',
  primary: '#2563eb',
  secondary: '#7cc4fa',
  pieBorder: '#ffffff',
  other: '#cbd2dc',
  pie: ['#2563eb', '#38bdf8', '#6366f1', '#14b8a6', '#93c5fd', '#a78bfa'],
}

const DARK: Palette = {
  text: '#e8eaed',
  text2: '#a8afbb',
  text3: '#737a87',
  line: 'rgba(255,255,255,0.07)',
  lineStrong: 'rgba(255,255,255,0.13)',
  tooltipBg: '#1d2027',
  primary: '#4d8dff',
  secondary: '#38bdf8',
  pieBorder: '#16181d',
  other: '#4b5260',
  pie: ['#4d8dff', '#38bdf8', '#818cf8', '#2dd4bf', '#93c5fd', '#c4b5fd'],
}

const AUTO_REFRESH_KEY = 'kmail_analysis_auto_refresh'
const RANGE_KEY = 'kmail_analysis_range'
type AutoRefresh = 0 | 60 | 300
const RANGE_OPTIONS = [7, 15, 30, 90] as const
type RangeDays = (typeof RANGE_OPTIONS)[number]
/** 后端趋势统计默认天数，实际以返回数据长度为准 */
const DEFAULT_DAYS: RangeDays = 15
type SourceMode = 'name' | 'domain'

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`)
}

function toNum(value: unknown) {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function sum(values: number[]) {
  return values.reduce((a, b) => a + b, 0)
}

function formatAvg(value: number) {
  return value >= 10 || Number.isInteger(value) ? Math.round(value).toLocaleString() : value.toFixed(1)
}

/** 填充 {n} 等占位符 */
function fill(text: string, vars: Record<string, string | number>) {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
}

function formatPct(value: number, total: number) {
  if (total <= 0) return '0%'
  const pct = (value / total) * 100
  return `${pct >= 10 || Number.isInteger(pct) ? Math.round(pct) : pct.toFixed(1)}%`
}

/** #rgb / #rrggbb 转 rgba，其他格式原样返回 */
function withAlpha(color: string, alpha: number) {
  const hex = color.trim().replace('#', '')
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return color
  const full = hex.length === 3 ? hex.replace(/./g, (c) => c + c) : hex
  const n = parseInt(full, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
}

/** 跳转到其他管理页（带筛选参数） */
function goTo(view: string, params?: Record<string, string>) {
  const query = params ? `?${new URLSearchParams(params).toString()}` : ''
  window.location.hash = `#/${view}${query}`
}

/** 数字滚动动画 */
function useCountUp(target: number, duration = 1200) {
  const [value, setValue] = useState(0)
  const currentRef = useRef(0)

  useEffect(() => {
    const from = currentRef.current
    if (from === target) return
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      const v = from + (target - from) * eased
      currentRef.current = v
      setValue(v)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])

  return Math.round(value)
}

/* ------------------------------------------------------------------ */
/* 小部件                                                              */
/* ------------------------------------------------------------------ */

/** 轻量 SVG 迷你折线；全为 0 时只画一条虚线基线 */
function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const id = useId().replace(/:/g, '')
  if (values.length < 2) return null
  if (values.every((v) => v === 0)) {
    return (
      <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={cn('h-8 w-full text-fg-3', className)} aria-hidden="true">
        <path
          d="M0,28 L100,28"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.5"
          strokeWidth="1.2"
          strokeDasharray="3 3"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    )
  }
  const max = Math.max(...values, 1)
  const step = 100 / (values.length - 1)
  const points = values.map((v, i) => [i * step, 28 - (v / max) * 24] as const)
  const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ')
  const area = `${line} L100,30 L0,30 Z`
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={cn('h-8 w-full text-accent', className)} aria-hidden="true">
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#spark-${id})`} />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * 环比徽标：当前值 vs 对比值。
 * 对比值较小时百分比会被放大（如 1 → 4 显示 300%），因此小于 10 时改为显示差值。
 */
function Delta({ current, previous, tt }: { current: number; previous: number; tt: TT }) {
  if (current === previous) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-surface-2 px-1.5 py-px text-[11px] font-medium text-fg-3">
        <Minus className="h-3 w-3" />
        {tt('flat')}
      </span>
    )
  }
  const up = current > previous
  const diff = Math.abs(current - previous)
  const label = previous < 10 ? `${up ? '+' : '−'}${diff.toLocaleString()}` : `${Math.round((diff / previous) * 100)}%`
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-[11px] font-semibold tabular-nums',
        up
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
          : 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400'
      )}
    >
      {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {label}
    </span>
  )
}

/** 分段切换按钮 */
function Segmented<V extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: V
  options: Array<{ value: V; label: string }>
  onChange: (value: V) => void
  label?: string
}) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex items-center rounded-lg border border-line bg-surface p-0.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-md px-2 py-0.5 text-[11.5px] font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40',
            value === o.value ? 'bg-accent-soft text-accent-ink' : 'text-fg-3 hover:text-fg-2'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function StatCard({
  label,
  total,
  active,
  deleted,
  today,
  icon,
  series,
  onClick,
  tt,
}: {
  label: string
  total: number
  active: number
  deleted: number
  /** 今日截至目前的新增数 */
  today?: number
  icon: React.ReactNode
  /** 每日新增序列（最后一项为昨天）；无序列时显示正常占比条 */
  series?: number[]
  onClick?: () => void
  tt: TT
}) {
  const shown = useCountUp(total)
  const activeRatio = total > 0 ? Math.min(100, (active / total) * 100) : 0
  const last = series?.length ? series[series.length - 1] : 0
  const prev = series && series.length > 1 ? series[series.length - 2] : 0

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      title={onClick ? tt('viewDetail') : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          onClick()
        }
      }}
      className={cn(
        'group flex flex-col rounded-2xl border border-line bg-surface p-4 transition-all',
        onClick && 'cursor-pointer hover:border-accent/30 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-medium text-fg-3">{label}</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="text-[22px] font-semibold leading-tight tracking-tight text-fg tabular-nums">
              {shown.toLocaleString()}
            </span>
            {!!today && (
              <span
                title={tt('todayTip')}
                className="rounded-full bg-accent-soft px-1.5 py-px text-[11px] font-semibold text-accent-ink tabular-nums"
              >
                {tt('today')} +{today.toLocaleString()}
              </span>
            )}
          </div>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">{icon}</div>
      </div>

      {series ? (
        <Sparkline values={series} className="mt-2" />
      ) : (
        // 无趋势数据时用占比条占据与迷你折线相同的高度，保证卡片对齐
        <div className="mt-2 flex h-8 items-center" title={tt('activeRateTip')}>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
            <div
              className="h-full rounded-full bg-emerald-500 transition-[width] duration-700 dark:bg-emerald-400"
              style={{ width: `${activeRatio}%` }}
            />
          </div>
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-fg-3">
        <span className="inline-flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
            {tt('active')}
            <span className="font-semibold text-fg-2 tabular-nums">{active.toLocaleString()}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-red-500 dark:bg-red-400" />
            {tt('deleted')}
            <span className="font-semibold text-fg-2 tabular-nums">{deleted.toLocaleString()}</span>
          </span>
        </span>
        {series ? (
          <span className="inline-flex items-center gap-1.5" title={tt('vsPrev')}>
            {tt('yesterdayNew')}
            <span className="font-semibold text-fg-2 tabular-nums">{last.toLocaleString()}</span>
            <Delta current={last} previous={prev} tt={tt} />
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5" title={tt('activeRateTip')}>
            {tt('activeRate')}
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-1.5 py-px text-[11px] font-semibold text-emerald-700 tabular-nums dark:bg-emerald-500/15 dark:text-emerald-300">
              {formatPct(active, total)}
            </span>
          </span>
        )}
      </div>
    </div>
  )
}

function ChartCard({
  title,
  description,
  extra,
  className,
  bodyClassName,
  children,
}: {
  title: string
  description?: string
  extra?: React.ReactNode
  className?: string
  bodyClassName?: string
  children: React.ReactNode
}) {
  return (
    <section className={cn('flex min-w-0 flex-col rounded-2xl border border-line bg-surface', className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 pt-3.5">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold text-fg">{title}</h2>
          {description && <p className="mt-0.5 text-[11.5px] text-fg-3">{description}</p>}
        </div>
        {extra && <div className="flex shrink-0 flex-wrap items-center gap-3 text-[11.5px] text-fg-3">{extra}</div>}
      </div>
      <div className={cn('relative h-[260px] min-w-0 px-2 pb-2 pt-1 sm:h-[290px]', bodyClassName)}>{children}</div>
    </section>
  )
}

function Metric({ label, value, title }: { label: string; value: number | string; title?: string }) {
  return (
    <span title={title}>
      {label}{' '}
      <span className="font-semibold text-fg tabular-nums">{typeof value === 'number' ? value.toLocaleString() : value}</span>
    </span>
  )
}

/** 统计范围标签，例如「近 15 天」 */
function RangeTag({ days, tt }: { days: number; tt: TT }) {
  return (
    <span className="inline-flex items-center rounded-full bg-surface-2 px-1.5 py-px text-[11px] font-medium text-fg-3">
      {fill(tt('range'), { n: days })}
    </span>
  )
}

/** 卡片内空状态，占满图表区域以保持卡片高度 */
function ChartEmpty({
  icon,
  title,
  hint,
  className,
}: {
  icon: React.ReactNode
  title: string
  hint?: string
  className?: string
}) {
  return (
    <div className={cn('flex h-full flex-col items-center justify-center px-6 text-center', className)}>
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-2 text-fg-3">{icon}</div>
      <div className="mt-3 text-[13px] font-medium text-fg-2">{title}</div>
      {hint && <div className="mt-1 max-w-[260px] text-[11.5px] leading-relaxed text-fg-3">{hint}</div>}
    </div>
  )
}

interface SourceItem {
  name: string
  value: number
  color: string
  /** 「其他」汇总项，不可点击 */
  other?: boolean
}

/** 邮件来源环形图：中心显示合计，HTML 图例显示数量与占比，悬停与扇区联动 */
function SourceDonut({
  items,
  total,
  build,
  onPick,
  tt,
}: {
  items: SourceItem[]
  total: number
  build: (size: ChartSize) => ChartOption
  /** 不传则图例不可点击 */
  onPick?: (item: SourceItem) => void
  tt: TT
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<number | null>(null)
  const current = active !== null ? items[active] : undefined

  const getChart = () => {
    const el = wrapRef.current?.firstElementChild
    return el instanceof HTMLElement ? getInstanceByDom(el) : undefined
  }

  // 扇区悬停 → 同步图例与中心文字
  useEffect(() => {
    const chart = getChart()
    if (!chart) return
    const over = (p: unknown) => setActive((p as { dataIndex: number }).dataIndex)
    const out = () => setActive(null)
    chart.on('mouseover', over)
    chart.on('mouseout', out)
    chart.on('globalout', out)
    return () => {
      if (chart.isDisposed()) return
      chart.off('mouseover', over)
      chart.off('mouseout', out)
      chart.off('globalout', out)
    }
  }, [])

  const focus = (index: number | null) => {
    const chart = getChart()
    if (chart && active !== null) chart.dispatchAction({ type: 'downplay', seriesIndex: 0, dataIndex: active })
    if (chart && index !== null) chart.dispatchAction({ type: 'highlight', seriesIndex: 0, dataIndex: index })
    setActive(index)
  }

  const pickable = (item?: SourceItem) => !!onPick && !!item && !item.other && !!item.name.trim()

  return (
    <div className="@container/pie flex flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-1 @sm/pie:flex-row @sm/pie:items-center">
        <div ref={wrapRef} className="relative h-[190px] shrink-0 @sm/pie:h-full @sm/pie:min-h-[220px] @sm/pie:w-[46%]">
          <EChart
            build={build}
            onClick={(p) => {
              const item = items[p.dataIndex]
              if (pickable(item)) onPick?.(item)
            }}
          />
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="max-w-[92px] truncate text-[11px] text-fg-3">
              {current ? current.name.trim() || '—' : tt('sourceTotal')}
            </span>
            <span className="mt-0.5 text-xl font-semibold leading-tight tracking-tight text-fg tabular-nums">
              {(current ? current.value : total).toLocaleString()}
            </span>
            {current && (
              <span className="mt-0.5 text-[11px] font-medium text-fg-3 tabular-nums">{formatPct(current.value, total)}</span>
            )}
          </div>
        </div>
        <ul className="min-w-0 flex-1 space-y-0.5 px-1 pb-1 @sm/pie:pr-3">
          {items.map((s, i) => {
            const name = s.name.trim() || '—'
            const clickable = pickable(s)
            return (
              <li
                key={`${s.name}-${i}`}
                role={clickable ? 'button' : undefined}
                tabIndex={clickable ? 0 : undefined}
                title={clickable ? `${name} · ${tt('viewDetail')}` : name}
                onMouseEnter={() => focus(i)}
                onMouseLeave={() => focus(null)}
                onFocus={() => focus(i)}
                onBlur={() => focus(null)}
                onClick={() => clickable && onPick?.(s)}
                onKeyDown={(e) => {
                  if (clickable && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault()
                    onPick?.(s)
                  }
                }}
                className={cn(
                  'flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40',
                  active === i && 'bg-surface-2',
                  clickable && 'cursor-pointer'
                )}
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                <span
                  className={cn(
                    'min-w-0 flex-1 truncate',
                    s.other ? 'text-fg-3' : active === i ? 'text-fg' : 'text-fg-2'
                  )}
                >
                  {name}
                </span>
                <span className="font-semibold text-fg tabular-nums">{s.value.toLocaleString()}</span>
                <span className="w-10 shrink-0 text-right text-[11px] text-fg-3 tabular-nums">{formatPct(s.value, total)}</span>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

const HEAT_ALPHA = [0, 22, 45, 70, 100]
/** 周一在前 */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

function hourLabel(hour: number) {
  return `${String(hour).padStart(2, '0')}:00`
}

/** 收件时段热力图：7 行（星期）× 24 列（小时），默认显示高峰时段，悬停显示单元格数量 */
function HourHeatmap({ cells, color, tt }: { cells: Array<[number, number, number]>; color: string; tt: TT }) {
  const [hover, setHover] = useState<{ day: number; hour: number } | null>(null)

  const { grid, max, peak } = useMemo(() => {
    const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
    for (const [d, h, v] of cells) {
      if (grid[d] && h >= 0 && h < 24) grid[d][h] += toNum(v)
    }
    let peak = { day: 1, hour: 0, value: 0 }
    grid.forEach((row, day) =>
      row.forEach((value, hour) => {
        if (value > peak.value) peak = { day, hour, value }
      })
    )
    return { grid, max: Math.max(1, peak.value), peak }
  }, [cells])

  const dayNames = tt('weekdays').split(',')
  const level = (v: number) => (v <= 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)))
  const bg = (lv: number) => (lv === 0 ? undefined : `color-mix(in srgb, ${color} ${HEAT_ALPHA[lv]}%, transparent)`)
  const info = hover ? { ...hover, value: grid[hover.day][hover.hour] } : peak

  return (
    <div className="flex h-full flex-col px-2 pb-1 pt-2">
      <div
        className="grid min-h-0 flex-1 gap-[3px]"
        style={{ gridTemplateColumns: 'auto repeat(24, minmax(0, 1fr))', gridTemplateRows: 'repeat(7, minmax(0, 1fr)) auto' }}
        onMouseLeave={() => setHover(null)}
      >
        {WEEK_ORDER.map((day) => (
          <React.Fragment key={day}>
            <div className="self-center pr-1.5 text-right text-[10.5px] leading-none text-fg-3">{dayNames[day]}</div>
            {grid[day].map((value, hour) => {
              const lv = level(value)
              const isHover = hover?.day === day && hover.hour === hour
              return (
                <div
                  key={hour}
                  onMouseEnter={() => setHover({ day, hour })}
                  className={cn(
                    'min-h-[10px] rounded-[3px]',
                    lv === 0 && 'bg-surface-2',
                    isHover && 'outline outline-2 outline-offset-1 outline-accent/60'
                  )}
                  style={{ backgroundColor: bg(lv) }}
                />
              )
            })}
          </React.Fragment>
        ))}
        <div />
        {Array.from({ length: 24 }, (_, hour) => (
          <div key={hour} className="pt-1 text-center text-[10px] leading-none text-fg-3 tabular-nums">
            {hour % 3 === 0 ? hour : ''}
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-fg-3">
        <span className="tabular-nums">
          {!hover && <span className="mr-1 rounded-full bg-accent-soft px-1.5 py-px font-medium text-accent-ink">{tt('peak')}</span>}
          {dayNames[info.day]} {hourLabel(info.hour)}–{hourLabel(info.hour + 1)} ·{' '}
          <span className="font-semibold text-fg">{info.value.toLocaleString()}</span> {tt('mailUnit')}
        </span>
        <span className="inline-flex items-center gap-1">
          {tt('less')}
          {HEAT_ALPHA.map((_, lv) => (
            <span
              key={lv}
              className={cn('h-2.5 w-2.5 rounded-[3px]', lv === 0 && 'bg-surface-2')}
              style={{ backgroundColor: bg(lv) }}
            />
          ))}
          {tt('more')}
        </span>
      </div>
    </div>
  )
}

/** 收件最多的邮箱排行 */
function AccountRankList({
  items,
  onPick,
  tt,
}: {
  items: AccountRankItem[]
  onPick?: (email: string) => void
  tt: TT
}) {
  const max = Math.max(1, ...items.map((i) => i.total))
  return (
    <ul className="space-y-0.5 px-2 pb-2">
      {items.map((item, i) => {
        const clickable = !!onPick && !!item.email
        return (
          <li
            key={`${item.accountId}-${i}`}
            role={clickable ? 'button' : undefined}
            tabIndex={clickable ? 0 : undefined}
            title={clickable ? `${item.email} · ${tt('viewDetail')}` : item.email}
            onClick={() => clickable && onPick?.(item.email)}
            onKeyDown={(e) => {
              if (clickable && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault()
                onPick?.(item.email)
              }
            }}
            className={cn(
              'rounded-lg px-2 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40',
              clickable && 'cursor-pointer hover:bg-surface-2'
            )}
          >
            <div className="flex items-center gap-2 text-[12px]">
              <span className={cn('w-4 shrink-0 text-center text-[11px] font-semibold tabular-nums', i < 3 ? 'text-accent' : 'text-fg-3')}>
                {i + 1}
              </span>
              <span className={cn('min-w-0 flex-1 truncate', item.isDel ? 'text-fg-3 line-through' : 'text-fg-2')}>
                {item.email || '—'}
              </span>
              {item.isTemp && (
                <span className="shrink-0 rounded bg-amber-50 px-1 text-[10px] font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                  {tt('tempTag')}
                </span>
              )}
              {item.isDel && (
                <span className="shrink-0 rounded bg-surface-2 px-1 text-[10px] font-medium text-fg-3">{tt('deletedTag')}</span>
              )}
              <span className="w-10 shrink-0 text-right font-semibold text-fg tabular-nums">{item.total.toLocaleString()}</span>
            </div>
            <div className="ml-6 mr-12 mt-1 h-1 overflow-hidden rounded-full bg-surface-2">
              <div
                className="h-full rounded-full bg-accent/70 transition-[width] duration-700"
                style={{ width: `${(item.total / max) * 100}%` }}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function HighlightTile({
  label,
  value,
  yesterday,
  icon,
  tt,
}: {
  label: string
  value: number
  yesterday: number
  icon: React.ReactNode
  tt: TT
}) {
  const shown = useCountUp(value)
  return (
    <div className="rounded-xl bg-accent-soft px-3.5 py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-accent-ink">{label}</span>
        <span className="text-accent">{icon}</span>
      </div>
      <div className="mt-1 text-[26px] font-semibold leading-tight tracking-tight text-fg tabular-nums">{shown.toLocaleString()}</div>
      <div className="mt-0.5 text-[11px] text-fg-3 tabular-nums">{fill(tt('yesterdayValue'), { n: yesterday.toLocaleString() })}</div>
    </div>
  )
}

function Overview({
  todayReceive,
  todaySend,
  receive,
  send,
  codeTotal,
  periodReceive,
  days,
  sendEnabled,
  tt,
}: {
  todayReceive: number
  todaySend: number
  receive: number[]
  send: number[]
  codeTotal: number
  periodReceive: number
  days: number
  /** 站点是否开启发件（config.send === 0） */
  sendEnabled: boolean
  tt: TT
}) {
  const yReceive = receive[receive.length - 1] ?? 0
  const ySend = send[send.length - 1] ?? 0
  const periodSend = sum(send)
  const periodTotal = periodReceive + periodSend
  const receivePct = periodTotal > 0 ? Math.round((periodReceive / periodTotal) * 100) : 0

  const items = [
    { label: fill(tt('periodReceived'), { n: days }), value: periodReceive.toLocaleString() },
    { label: fill(tt('periodSent'), { n: days }), value: periodSend.toLocaleString() },
    { label: tt('avgReceived'), value: formatAvg(periodReceive / Math.max(1, days)) },
    {
      label: tt('codeMail'),
      value: codeTotal.toLocaleString(),
      sub: periodReceive > 0 ? formatPct(codeTotal, periodReceive) : undefined,
      title: tt('codeMailTip'),
    },
  ]

  return (
    <div className="flex h-full flex-col px-2 pb-2">
      <div className="grid grid-cols-2 gap-2">
        <HighlightTile
          label={tt('todayReceived')}
          value={todayReceive}
          yesterday={yReceive}
          icon={<Inbox className="h-4 w-4" />}
          tt={tt}
        />
        {sendEnabled ? (
          <HighlightTile label={tt('sentToday')} value={todaySend} yesterday={ySend} icon={<Send className="h-4 w-4" />} tt={tt} />
        ) : (
          <div className="flex flex-col justify-center rounded-xl border border-dashed border-line-strong px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-fg-2">
              <Ban className="h-3.5 w-3.5 text-fg-3" />
              {tt('sendDisabled')}
            </div>
            <div className="mt-1 text-[11px] text-fg-3">{tt('sendDisabledHint')}</div>
          </div>
        )}
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2">
        {items.map((item) => (
          <div key={item.label} title={item.title} className="rounded-xl border border-line px-3 py-2.5">
            <div className="text-[11px] text-fg-3">{item.label}</div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="text-base font-semibold text-fg tabular-nums">{item.value}</span>
              {item.sub && <span className="text-[11px] text-fg-3 tabular-nums">{item.sub}</span>}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-auto pt-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-fg-3">
          <span>{tt('ratio')}</span>
          {periodTotal > 0 && (
            <span className="tabular-nums">
              {receivePct}% / {100 - receivePct}%
            </span>
          )}
        </div>
        <div className="flex h-2 overflow-hidden rounded-full bg-surface-3">
          {periodTotal > 0 && (
            <>
              <div className="h-full bg-accent transition-[width] duration-700" style={{ width: `${receivePct}%` }} />
              <div className="h-full bg-sky-300 transition-[width] duration-700 dark:bg-sky-400" style={{ width: `${100 - receivePct}%` }} />
            </>
          )}
        </div>
        <div className="mt-1.5 flex items-center gap-3 text-[11px] text-fg-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            {tt('received')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-300 dark:bg-sky-400" />
            {tt('sent')}
          </span>
        </div>
      </div>
    </div>
  )
}

function SkeletonBlock({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-surface-2', className)} />
}

function AnalysisSkeleton() {
  return (
    <div className="@container space-y-3 pb-4">
      <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2 @5xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-2xl border border-line bg-surface p-4">
            <div className="flex justify-between">
              <div className="space-y-2">
                <SkeletonBlock className="h-3 w-16" />
                <SkeletonBlock className="h-6 w-20" />
              </div>
              <SkeletonBlock className="h-8 w-8" />
            </div>
            <SkeletonBlock className="mt-3 h-8 w-full" />
            <SkeletonBlock className="mt-2 h-3 w-2/3" />
          </div>
        ))}
      </div>
      {[0, 1, 2].map((row) => (
        <div key={row} className="grid grid-cols-1 gap-3 @4xl:grid-cols-5">
          {[0, 1].map((i) => (
            <div
              key={i}
              className={cn(
                'rounded-2xl border border-line bg-surface p-4',
                (row + i) % 2 === 1 ? '@4xl:col-span-2' : '@4xl:col-span-3'
              )}
            >
              <SkeletonBlock className="h-3.5 w-24" />
              <SkeletonBlock className="mt-2 h-3 w-40" />
              <SkeletonBlock className="mt-4 h-[220px] w-full rounded-xl" />
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 页面                                                                */
/* ------------------------------------------------------------------ */

export default function AnalysisPage({ lang, config, hasPerm }: AdminPageProps) {
  const tt = pick(lang, DICT)
  const { isDark } = useTheme()
  const uiPrefs = useUiPreferences()
  const accent = resolveAccent(uiPrefs, isDark)
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, [])

  const [data, setData] = useState<EchartsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [autoRefresh, setAutoRefresh] = useState<AutoRefresh>(() => {
    const saved = Number(localStorage.getItem(AUTO_REFRESH_KEY))
    return saved === 60 || saved === 300 ? saved : 0
  })
  const [rangeDays, setRangeDays] = useState<RangeDays>(() => {
    const saved = Number(localStorage.getItem(RANGE_KEY))
    return RANGE_OPTIONS.find((n) => n === saved) ?? DEFAULT_DAYS
  })
  const [sourceMode, setSourceMode] = useState<SourceMode>('name')
  const requestRef = useRef(0)

  const canViewMail = hasPerm('all-email:query')
  const canViewUsers = hasPerm('user:query')

  const load = useCallback(
    async (silent = false) => {
      const id = ++requestRef.current
      if (silent) setRefreshing(true)
      else setLoading(true)
      try {
        const res = await http.get<EchartsData>('/analysis/echarts', { timeZone, days: rangeDays })
        // 切换范围过快时丢弃过期的响应
        if (id !== requestRef.current) return
        setData(res)
        setUpdatedAt(new Date())
      } catch (err) {
        if (!silent && id === requestRef.current) toast.error((err as Error).message || tt('loadFailed'))
      } finally {
        if (id === requestRef.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [timeZone, rangeDays]
  )

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    localStorage.setItem(RANGE_KEY, String(rangeDays))
  }, [rangeDays])

  // 自动刷新：页面隐藏时跳过
  useEffect(() => {
    localStorage.setItem(AUTO_REFRESH_KEY, String(autoRefresh))
    if (!autoRefresh) return
    const id = window.setInterval(() => {
      if (!document.hidden) void load(true)
    }, autoRefresh * 1000)
    return () => window.clearInterval(id)
  }, [autoRefresh, load])

  const palette = useMemo<Palette>(() => {
    const base = isDark ? DARK : LIGHT
    const sw = getAccentPalette(accent)
    const primary = isDark ? sw.darkHex : sw.lightHex
    return {
      ...base,
      primary,
      secondary: sw.secondaryHex,
      pie: [primary, sw.secondaryHex, ...base.pie.slice(2)],
    }
  }, [isDark, accent])
  const fontFamily = useMemo(
    () => (typeof document !== 'undefined' ? getComputedStyle(document.body).fontFamily : undefined),
    []
  )

  const derived = useMemo(() => {
    if (!data) return null
    const toItems = (list?: NameTotal[]) => (list ?? []).map((item) => ({ name: item.name || ' ', value: toNum(item.total) }))
    const userDays = data.userDayCount ?? []
    const receiveDays = data.emailDayCount?.receiveDayCount ?? []
    const sendDays = data.emailDayCount?.sendDayCount ?? []
    const receive = receiveDays.map((d) => toNum(d.total))
    const userY = userDays.map((d) => toNum(d.total))

    let userCum: number[] | null = null
    if (typeof data.userBaseTotal === 'number') {
      let running = toNum(data.userBaseTotal)
      userCum = userY.map((v) => (running += v))
    }

    return {
      // 旧后端没有 sourceRank 时退回累计排行，此时没有统计范围内的总数，不显示「其他」
      periodSource: !!data.sourceRank,
      sourceName: toItems(data.sourceRank?.name ?? data.receiveRatio?.nameRatio),
      sourceDomain: toItems(data.sourceRank?.domain),
      userX: userDays.map((d) => dayjs(d.date).format('M.D')),
      userY,
      userCum,
      accountY: data.accountDayCount?.map((d) => toNum(d.total)),
      emailDates: receiveDays.map((d) => d.date),
      emailX: receiveDays.map((d) => dayjs(d.date).format('M.D')),
      receive,
      send: sendDays.map((d) => toNum(d.total)),
      periodReceive: data.receiveSummary ? toNum(data.receiveSummary.total) : sum(receive),
      codeTotal: toNum(data.receiveSummary?.codeTotal),
      activeAccounts: data.receiveSummary ? toNum(data.receiveSummary.activeAccounts) : undefined,
      accountRank: data.accountRank ?? [],
      hourHeatmap: data.hourHeatmap ?? [],
      today: data.today,
      todaySend: data.today ? toNum(data.today.send) : toNum(data.daySendTotal),
      days: data.days || receiveDays.length || userDays.length || DEFAULT_DAYS,
    }
  }, [data])

  const source = useMemo(() => {
    if (!derived) return { items: [] as SourceItem[], total: 0 }
    const list = sourceMode === 'domain' ? derived.sourceDomain : derived.sourceName
    const top: SourceItem[] = list.map((s, i) => ({ ...s, color: palette.pie[i % palette.pie.length] }))
    const topSum = sum(top.map((s) => s.value))
    const total = derived.periodSource ? Math.max(derived.periodReceive, topSum) : topSum
    const other = total - topSum
    const items = other > 0 ? [...top, { name: tt('others'), value: other, color: palette.other, other: true }] : top
    return { items, total }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [derived, sourceMode, palette, lang])

  const tooltipBase = useMemo(
    () => ({
      backgroundColor: palette.tooltipBg,
      borderColor: palette.lineStrong,
      borderWidth: 1,
      padding: [8, 12] as [number, number],
      textStyle: { color: palette.text, fontSize: 12, fontFamily },
      extraCssText: 'border-radius:12px;box-shadow:0 10px 30px -12px rgba(0,0,0,0.28);',
    }),
    [palette, fontFamily]
  )

  /** 坐标轴 tooltip：日期 + 各系列数值（跳过空值） */
  const axisTooltip = useCallback(
    (p: unknown) => {
      const list = p as Array<{ marker: string; seriesName: string; value: number | null; axisValue: string }>
      if (!list.length) return ''
      const rows = list
        .filter((i) => i.value !== null && i.value !== undefined)
        .map((i) => `${i.marker} ${escapeHtml(i.seriesName)}: <b>${Number(i.value).toLocaleString()}</b>`)
        .join('<br/>')
      return `<div style="color:${palette.text3};margin-bottom:4px">${escapeHtml(list[0].axisValue)}</div>${rows}`
    },
    [palette]
  )

  // 图例与数值由 SourceDonut 以 HTML 渲染，这里只画环
  const buildPie = useCallback(
    (): ChartOption => ({
      textStyle: { fontFamily },
      series: [
        {
          name: tt('emailSource'),
          type: 'pie',
          radius: ['64%', '88%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: false,
          cursor: canViewMail ? 'pointer' : 'default',
          itemStyle: { borderRadius: 6, borderColor: palette.pieBorder, borderWidth: 2 },
          label: { show: false },
          labelLine: { show: false },
          emphasis: { scale: true, scaleSize: 5, label: { show: false } },
          data: source.items.map((s) => ({ name: s.name, value: s.value, itemStyle: { color: s.color } })),
        },
      ],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source, palette, fontFamily, lang, canViewMail]
  )

  const buildUser = useCallback(
    ({ width }: ChartSize): ChartOption => {
      const ys = derived?.userY ?? []
      const cum = derived?.userCum
      const maxVal = ys.length ? Math.max(...ys) : 0
      const axisLabel = { color: palette.text3, fontSize: 11 }
      return {
        textStyle: { fontFamily },
        tooltip: {
          ...tooltipBase,
          trigger: 'axis',
          axisPointer: { type: 'shadow', shadowStyle: { color: withAlpha(palette.primary, isDark ? 0.08 : 0.06) } },
          formatter: axisTooltip,
        },
        legend: {
          data: cum ? [tt('growthTotalUsers'), tt('cumulative')] : [tt('growthTotalUsers')],
          top: 2,
          right: 12,
          icon: 'circle',
          itemWidth: 8,
          itemHeight: 8,
          textStyle: { color: palette.text2, fontSize: 11.5 },
        },
        grid: { top: 36, right: cum ? 4 : 16, left: 8, bottom: 6, containLabel: true },
        xAxis: {
          type: 'category',
          data: derived?.userX ?? [],
          axisTick: { show: false },
          axisLine: { lineStyle: { color: palette.lineStrong } },
          axisLabel: { ...axisLabel, margin: 10 },
        },
        yAxis: [
          {
            type: 'value',
            max: maxVal < 4 ? 5 : undefined,
            minInterval: 1,
            axisLine: { show: false },
            axisLabel,
            splitLine: { lineStyle: { type: 'dashed', color: palette.line } },
          },
          {
            type: 'value',
            show: !!cum,
            scale: true,
            minInterval: 1,
            axisLine: { show: false },
            axisLabel,
            splitLine: { show: false },
          },
        ],
        series: [
          {
            name: tt('growthTotalUsers'),
            type: 'bar',
            data: ys,
            barWidth: width > 560 ? '45%' : '60%',
            barMaxWidth: 18,
            itemStyle: { color: palette.primary, borderRadius: [3, 3, 0, 0] },
          },
          ...(cum
            ? [
                {
                  name: tt('cumulative'),
                  type: 'line' as const,
                  yAxisIndex: 1,
                  data: cum,
                  smooth: 0.2,
                  symbol: 'circle',
                  symbolSize: 6,
                  showSymbol: false,
                  color: palette.secondary,
                  lineStyle: { color: palette.secondary, width: 2 },
                  areaStyle: {
                    color: new graphic.LinearGradient(0, 0, 0, 1, [
                      { offset: 0, color: withAlpha(palette.secondary, isDark ? 0.22 : 0.16) },
                      { offset: 1, color: withAlpha(palette.secondary, 0) },
                    ]),
                  },
                },
              ]
            : []),
        ],
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [derived, palette, tooltipBase, axisTooltip, fontFamily, isDark, lang]
  )

  const buildBar = useCallback(
    ({ width }: ChartSize): ChartOption => {
      const receive = derived?.receive ?? []
      const send = derived?.send ?? []
      const sums = receive.map((v, i) => v + (send[i] ?? 0))
      const maxVal = sums.length ? Math.max(...sums) : 0
      const cursor = canViewMail ? 'pointer' : 'default'
      // 至少两周数据时叠加 7 日移动平均，前 6 天数据不足留空
      const showMa = sums.length >= 14
      const ma = sums.map((_, i) => (i < 6 ? null : Math.round((sum(sums.slice(i - 6, i + 1)) / 7) * 10) / 10))
      return {
        textStyle: { fontFamily },
        tooltip: {
          ...tooltipBase,
          trigger: 'axis',
          axisPointer: { type: 'shadow', shadowStyle: { color: withAlpha(palette.primary, isDark ? 0.08 : 0.06) } },
          formatter: axisTooltip,
        },
        legend: {
          data: showMa ? [tt('emailReceived'), tt('emailSent'), tt('ma7')] : [tt('emailReceived'), tt('emailSent')],
          top: 2,
          right: 12,
          icon: 'circle',
          itemWidth: 8,
          itemHeight: 8,
          textStyle: { color: palette.text2, fontSize: 11.5 },
        },
        grid: { left: 8, right: 14, bottom: 6, top: 36, containLabel: true },
        xAxis: {
          type: 'category',
          data: derived?.emailX ?? [],
          axisTick: { show: false },
          axisLine: { lineStyle: { color: palette.lineStrong } },
          axisLabel: { color: palette.text3, fontSize: 11 },
        },
        yAxis: {
          type: 'value',
          max: maxVal < 8 ? 10 : undefined,
          minInterval: 1,
          axisLine: { show: false },
          axisLabel: { color: palette.text3, fontSize: 11 },
          splitLine: { lineStyle: { color: palette.line } },
        },
        series: [
          {
            name: tt('emailReceived'),
            type: 'bar',
            stack: 'total',
            cursor,
            barWidth: width > 560 ? '45%' : '60%',
            barMaxWidth: 26,
            data: receive,
            itemStyle: { color: palette.primary },
            emphasis: { focus: 'series' },
          },
          {
            name: tt('emailSent'),
            type: 'bar',
            stack: 'total',
            cursor,
            barMaxWidth: 26,
            data: send,
            itemStyle: { color: palette.secondary, borderRadius: [4, 4, 0, 0] },
            emphasis: { focus: 'series' },
          },
          ...(showMa
            ? [
                {
                  name: tt('ma7'),
                  type: 'line' as const,
                  data: ma,
                  smooth: 0.3,
                  symbol: 'none',
                  cursor,
                  color: palette.text2,
                  lineStyle: { color: palette.text2, width: 1.6, type: 'dashed' as const },
                  z: 3,
                },
              ]
            : []),
        ],
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [derived, palette, tooltipBase, axisTooltip, fontFamily, isDark, lang, canViewMail]
  )

  const onPickSource = useCallback(
    (item: SourceItem) => {
      const name = item.name.trim()
      if (!name) return
      if (sourceMode === 'domain') goTo('all-email', { senderAddress: `@${name}`, status: 'receive' })
      else goTo('all-email', { sender: name, status: 'receive' })
    },
    [sourceMode]
  )

  const onPickAccount = useCallback((email: string) => {
    goTo('all-email', { account: email, status: 'receive' })
  }, [])

  const onBarClick = useCallback(
    (p: ChartClickParams) => {
      const date = derived?.emailDates[p.dataIndex]
      if (!canViewMail || !date) return
      // 均线不区分收发，查看当天全部邮件
      if (p.seriesIndex === 2) goTo('all-email', { date })
      else goTo('all-email', { date, status: p.seriesIndex === 1 ? 'send' : 'receive' })
    },
    [canViewMail, derived]
  )

  const nc = data?.numberCount
  const stats = nc && derived
    ? [
        {
          key: 'r',
          label: tt('totalReceived'),
          total: nc.receiveTotal,
          active: nc.normalReceiveTotal,
          deleted: nc.delReceiveTotal,
          today: derived.today?.receive,
          icon: <Inbox className="h-4 w-4" />,
          series: derived.receive,
          onClick: canViewMail ? () => goTo('all-email', { status: 'receive' }) : undefined,
        },
        {
          key: 's',
          label: tt('totalSent'),
          total: nc.sendTotal,
          active: nc.normalSendTotal,
          deleted: nc.delSendTotal,
          today: derived.today?.send,
          icon: <Send className="h-4 w-4" />,
          series: derived.send,
          onClick: canViewMail ? () => goTo('all-email', { status: 'send' }) : undefined,
        },
        {
          key: 'a',
          label: tt('totalMailboxes'),
          total: nc.accountTotal,
          active: nc.normalAccountTotal,
          deleted: nc.delAccountTotal,
          today: derived.today?.account,
          icon: <AtSign className="h-4 w-4" />,
          series: derived.accountY,
        },
        {
          key: 'u',
          label: tt('totalUsers'),
          total: nc.userTotal,
          active: nc.normalUserTotal,
          deleted: nc.delUserTotal,
          today: derived.today?.user,
          icon: <UserRound className="h-4 w-4" />,
          series: derived.userY,
          onClick: canViewUsers ? () => goTo('users') : undefined,
        },
      ]
    : []

  const userSum = derived ? sum(derived.userY) : 0
  const userLatest = derived?.userCum?.[derived.userCum.length - 1] ?? 0
  const receiveSum = derived ? sum(derived.receive) : 0
  const sendSum = derived ? sum(derived.send) : 0
  const days = derived?.days ?? rangeDays
  const sendEnabled = config.send === 0
  const busy = refreshing || (loading && !!data)

  return (
    <PageShell
      title={tt('title')}
      description={fill(tt('desc'), { n: days, tz: timeZone })}
      actions={
        data && (
          <>
            {updatedAt && (
              <span className="hidden text-[11.5px] text-fg-3 tabular-nums sm:inline">
                {tt('updatedAt').replace('{time}', dayjs(updatedAt).format('HH:mm:ss'))}
              </span>
            )}
            <Segmented<RangeDays>
              value={rangeDays}
              onChange={setRangeDays}
              label={tt('rangeLabel')}
              options={RANGE_OPTIONS.map((n) => ({ value: n, label: fill(tt('rangeOption'), { n }) }))}
            />
            <Select<AutoRefresh>
              value={autoRefresh}
              onChange={setAutoRefresh}
              options={[
                { value: 0, label: tt('autoOff') },
                { value: 60, label: tt('auto1') },
                { value: 300, label: tt('auto5') },
              ]}
            />
            <Button variant="secondary" size="sm" onClick={() => void load(true)} disabled={busy}>
              <RefreshCw className={cn('h-3.5 w-3.5', busy && 'animate-spin')} />
              {tt('refresh')}
            </Button>
          </>
        )
      }
    >
      {loading && !data ? (
        <AnalysisSkeleton />
      ) : !data || !derived ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" strokeWidth={1.6} />}
          title={tt('loadFailed')}
          description={tt('loadFailedDesc')}
          action={
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <RefreshCw className="h-4 w-4" />
              {tt('retry')}
            </Button>
          }
        />
      ) : (
        <div className={cn('@container space-y-3 pb-4 transition-opacity', loading && 'opacity-60')}>
          <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2 @5xl:grid-cols-4">
            {stats.map((s) => (
              <StatCard
                key={s.key}
                label={s.label}
                total={toNum(s.total)}
                active={toNum(s.active)}
                deleted={toNum(s.deleted)}
                today={s.today}
                icon={s.icon}
                series={s.series}
                onClick={s.onClick}
                tt={tt}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 @4xl:grid-cols-5">
            <ChartCard
              title={tt('emailGrowth')}
              description={fill(tt('emailGrowthDesc'), { n: days })}
              className="@4xl:col-span-3"
              extra={
                receiveSum + sendSum > 0 && (
                  <>
                    <RangeTag days={days} tt={tt} />
                    <Metric label={tt('received')} value={receiveSum} />
                    <Metric label={tt('sent')} value={sendSum} />
                    <Metric label={tt('avg')} value={formatAvg((receiveSum + sendSum) / days)} />
                  </>
                )
              }
            >
              {receiveSum + sendSum > 0 ? (
                <EChart build={buildBar} onClick={onBarClick} />
              ) : (
                <ChartEmpty
                  icon={<Mails className="h-5 w-5" strokeWidth={1.7} />}
                  title={fill(tt('emptyEmails'), { n: days })}
                  hint={tt('emptyEmailsHint')}
                />
              )}
            </ChartCard>
            <ChartCard
              title={tt('overview')}
              description={fill(tt('overviewDesc'), { n: days })}
              className="@4xl:col-span-2"
              bodyClassName="h-auto flex-1 pt-3 sm:h-auto"
            >
              <Overview
                todayReceive={toNum(derived.today?.receive)}
                todaySend={derived.todaySend}
                receive={derived.receive}
                send={derived.send}
                codeTotal={derived.codeTotal}
                periodReceive={derived.periodReceive}
                days={days}
                sendEnabled={sendEnabled}
                tt={tt}
              />
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 gap-3 @4xl:grid-cols-5">
            <ChartCard
              title={tt('emailSource')}
              description={fill(tt(sourceMode === 'domain' ? 'emailSourceDomainDesc' : 'emailSourceDesc'), { n: days })}
              className="@4xl:col-span-2"
              bodyClassName="flex h-auto min-h-[260px] flex-1 flex-col sm:h-auto sm:min-h-[290px]"
              extra={
                derived.periodSource && (
                  <Segmented<SourceMode>
                    value={sourceMode}
                    onChange={setSourceMode}
                    options={[
                      { value: 'name', label: tt('byName') },
                      { value: 'domain', label: tt('byDomain') },
                    ]}
                  />
                )
              }
            >
              {source.total > 0 ? (
                <SourceDonut
                  key={sourceMode}
                  items={source.items}
                  total={source.total}
                  build={buildPie}
                  onPick={canViewMail ? onPickSource : undefined}
                  tt={tt}
                />
              ) : (
                <ChartEmpty
                  className="flex-1"
                  icon={<Inbox className="h-5 w-5" strokeWidth={1.7} />}
                  title={fill(tt('emptySource'), { n: days })}
                  hint={tt('emptySourceHint')}
                />
              )}
            </ChartCard>
            <ChartCard
              title={tt('heatmap')}
              description={fill(tt('heatmapDesc'), { n: days })}
              className="@4xl:col-span-3"
              extra={derived.periodReceive > 0 && <RangeTag days={days} tt={tt} />}
            >
              {derived.hourHeatmap.length ? (
                <HourHeatmap cells={derived.hourHeatmap} color={palette.primary} tt={tt} />
              ) : (
                <ChartEmpty
                  icon={<Clock className="h-5 w-5" strokeWidth={1.7} />}
                  title={fill(tt('emptyHeatmap'), { n: days })}
                  hint={tt('emptyHeatmapHint')}
                />
              )}
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 gap-3 @4xl:grid-cols-5">
            <ChartCard
              title={tt('accountRank')}
              description={fill(tt('accountRankDesc'), { n: days })}
              className="@4xl:col-span-2"
              bodyClassName="h-auto min-h-[260px] flex-1 sm:h-auto sm:min-h-[290px]"
              extra={
                derived.activeAccounts !== undefined &&
                derived.activeAccounts > 0 && (
                  <Metric label={tt('activeAccounts')} value={derived.activeAccounts} title={tt('activeAccountsTip')} />
                )
              }
            >
              {derived.accountRank.length ? (
                <AccountRankList items={derived.accountRank} onPick={canViewMail ? onPickAccount : undefined} tt={tt} />
              ) : (
                <ChartEmpty
                  className="min-h-[250px]"
                  icon={<AtSign className="h-5 w-5" strokeWidth={1.7} />}
                  title={fill(tt('emptyAccounts'), { n: days })}
                  hint={tt('emptyAccountsHint')}
                />
              )}
            </ChartCard>
            <ChartCard
              title={tt('userGrowth')}
              description={fill(tt('userGrowthDesc'), { n: days })}
              className="@4xl:col-span-3"
              extra={
                (userSum > 0 || userLatest > 0) && (
                  <>
                    <RangeTag days={days} tt={tt} />
                    <Metric label={tt('newUsers')} value={userSum} />
                    <Metric label={tt('avg')} value={formatAvg(userSum / days)} />
                    {derived.userCum && <Metric label={tt('cumulativeShort')} value={userLatest} />}
                  </>
                )
              }
            >
              {userSum > 0 || userLatest > 0 ? (
                <EChart build={buildUser} />
              ) : (
                <ChartEmpty
                  icon={<UserRound className="h-5 w-5" strokeWidth={1.7} />}
                  title={fill(tt('emptyUsers'), { n: days })}
                  hint={tt('emptyUsersHint')}
                />
              )}
            </ChartCard>
          </div>
        </div>
      )}
    </PageShell>
  )
}
