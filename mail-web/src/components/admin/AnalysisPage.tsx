import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import dayjs from 'dayjs'
import { toast } from 'sonner'
import { ArrowDownRight, ArrowUpRight, AtSign, BarChart3, Inbox, Minus, RefreshCw, Send, UserRound } from 'lucide-react'
import { http } from '@/lib/api'
import { useTheme } from '@/lib/theme'
import { ACCENT_SWATCHES, useUiPreferences } from '@/lib/preferences'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui'
import { EmptyState, PageShell, Select, pick, type AdminPageProps } from './kit'
import { EChart, graphic, type ChartClickParams, type ChartOption, type ChartSize } from './analysis/EChart'

const DICT = {
  zh: {
    title: '数据分析',
    desc: '站点收发件、邮箱与用户的整体概况，趋势统计截至昨天的最近 15 天（时区：{tz}）',
    refresh: '刷新',
    updatedAt: '更新于 {time}',
    autoOff: '不自动刷新',
    auto1: '每 1 分钟刷新',
    auto5: '每 5 分钟刷新',
    totalReceived: '收件数量',
    totalSent: '发送数量',
    totalMailboxes: '邮箱数量',
    totalUsers: '用户数量',
    active: '正常',
    deleted: '删除',
    yesterdayNew: '昨日新增',
    vsPrev: '较前一日',
    flat: '持平',
    viewDetail: '点击查看',
    emailSource: '邮件来源',
    emailSourceDesc: '收件最多的前 6 个发件人 · 点击扇区查看其邮件',
    userGrowth: '用户增长',
    userGrowthDesc: '最近 15 天每日新增用户',
    emailGrowth: '邮件增长',
    emailGrowthDesc: '最近 15 天每日收发件 · 点击柱子查看当天邮件',
    sum: '合计',
    avg: '日均',
    received: '收件',
    sent: '发件',
    sendOverview: '发件概况',
    sendOverviewDesc: '今日发件与最近收发对比',
    sentToday: '今日已发送',
    vsYesterday: '较昨日',
    yesterdayReceived: '昨日收件',
    yesterdaySent: '昨日发件',
    periodReceived: '15 天收件',
    periodSent: '15 天发件',
    ratio: '收发占比',
    emailReceived: '接收',
    emailSent: '发送',
    growthTotalUsers: '新增用户',
    noData: '暂无数据',
    loadFailed: '加载失败',
    loadFailedDesc: '无法获取统计数据，请稍后重试',
    retry: '重试',
  },
  en: {
    title: 'Analytics',
    desc: 'Overview of mail, addresses and users. Trends cover the 15 days up to yesterday (time zone: {tz})',
    refresh: 'Refresh',
    updatedAt: 'Updated {time}',
    autoOff: 'No auto refresh',
    auto1: 'Every 1 min',
    auto5: 'Every 5 min',
    totalReceived: 'Total Received',
    totalSent: 'Total Sent',
    totalMailboxes: 'Email Addresses',
    totalUsers: 'Total Users',
    active: 'Active',
    deleted: 'Deleted',
    yesterdayNew: 'Yesterday',
    vsPrev: 'vs. day before',
    flat: 'Flat',
    viewDetail: 'Click to view',
    emailSource: 'Email Source',
    emailSourceDesc: 'Top 6 senders · click a slice to view their mail',
    userGrowth: 'User Growth',
    userGrowthDesc: 'New users per day over the last 15 days',
    emailGrowth: 'Email Growth',
    emailGrowthDesc: 'Mail per day over the last 15 days · click a bar to view that day',
    sum: 'Total',
    avg: 'Avg/day',
    received: 'Received',
    sent: 'Sent',
    sendOverview: 'Sending Overview',
    sendOverviewDesc: 'Today’s sending and recent comparison',
    sentToday: 'Sent today',
    vsYesterday: 'vs. yesterday',
    yesterdayReceived: 'Received yesterday',
    yesterdaySent: 'Sent yesterday',
    periodReceived: 'Received (15d)',
    periodSent: 'Sent (15d)',
    ratio: 'Received / sent',
    emailReceived: 'Received',
    emailSent: 'Sent',
    growthTotalUsers: 'New users',
    noData: 'No data',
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

interface EchartsData {
  numberCount: NumberCount
  userDayCount: DayCount[]
  receiveRatio: { nameRatio: Array<{ name: string | null; total: number }> }
  emailDayCount: { receiveDayCount: DayCount[]; sendDayCount: DayCount[] }
  daySendTotal: number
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
  pie: ['#4d8dff', '#38bdf8', '#818cf8', '#2dd4bf', '#93c5fd', '#c4b5fd'],
}

const AUTO_REFRESH_KEY = 'kmail_analysis_auto_refresh'
type AutoRefresh = 0 | 60 | 300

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

/** 轻量 SVG 迷你折线 */
function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const id = useId().replace(/:/g, '')
  if (values.length < 2) return null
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

/** 环比徽标：当前值 vs 对比值 */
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
  const label =
    previous === 0 ? `+${current.toLocaleString()}` : `${Math.round((Math.abs(current - previous) / previous) * 100)}%`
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

function StatCard({
  label,
  total,
  active,
  deleted,
  icon,
  series,
  onClick,
  tt,
}: {
  label: string
  total: number
  active: number
  deleted: number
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
          <div className="mt-1 text-[22px] font-semibold leading-tight tracking-tight text-fg tabular-nums">
            {shown.toLocaleString()}
          </div>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">{icon}</div>
      </div>

      {series ? (
        <Sparkline values={series} className="mt-2" />
      ) : (
        <div className="mt-3.5 mb-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width] duration-700 dark:bg-emerald-400"
            style={{ width: `${activeRatio}%` }}
          />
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
        {series && (
          <span className="inline-flex items-center gap-1.5" title={tt('vsPrev')}>
            {tt('yesterdayNew')}
            <span className="font-semibold text-fg-2 tabular-nums">{last.toLocaleString()}</span>
            <Delta current={last} previous={prev} tt={tt} />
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

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <span>
      {label} <span className="font-semibold text-fg tabular-nums">{value.toLocaleString()}</span>
    </span>
  )
}

function SendOverview({
  today,
  receive,
  send,
  tt,
}: {
  today: number
  receive: number[]
  send: number[]
  tt: TT
}) {
  const shown = useCountUp(today)
  const yReceive = receive[receive.length - 1] ?? 0
  const ySend = send[send.length - 1] ?? 0
  const periodReceive = sum(receive)
  const periodSend = sum(send)
  const periodTotal = periodReceive + periodSend
  const receivePct = periodTotal > 0 ? Math.round((periodReceive / periodTotal) * 100) : 0

  const items = [
    { label: tt('yesterdayReceived'), value: yReceive },
    { label: tt('yesterdaySent'), value: ySend },
    { label: tt('periodReceived'), value: periodReceive },
    { label: tt('periodSent'), value: periodSend },
  ]

  return (
    <div className="flex h-full flex-col px-2 pb-2">
      <div className="rounded-xl bg-accent-soft px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-accent-ink">{tt('sentToday')}</span>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-fg-3">
            {tt('vsYesterday')}
            <Delta current={today} previous={ySend} tt={tt} />
          </span>
        </div>
        <div className="mt-1 text-[28px] font-semibold leading-tight tracking-tight text-fg tabular-nums">
          {shown.toLocaleString()}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {items.map((item) => (
          <div key={item.label} className="rounded-xl border border-line px-3 py-2.5">
            <div className="text-[11px] text-fg-3">{item.label}</div>
            <div className="mt-0.5 text-base font-semibold text-fg tabular-nums">{item.value.toLocaleString()}</div>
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
      {[0, 1].map((row) => (
        <div key={row} className="grid grid-cols-1 gap-3 @4xl:grid-cols-5">
          {[0, 1].map((i) => (
            <div
              key={i}
              className={cn(
                'rounded-2xl border border-line bg-surface p-4',
                (row + i) % 2 === 0 ? '@4xl:col-span-2' : '@4xl:col-span-3'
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

export default function AnalysisPage({ lang, hasPerm }: AdminPageProps) {
  const tt = pick(lang, DICT)
  const { isDark } = useTheme()
  const { accentColor } = useUiPreferences()
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, [])

  const [data, setData] = useState<EchartsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [autoRefresh, setAutoRefresh] = useState<AutoRefresh>(() => {
    const saved = Number(localStorage.getItem(AUTO_REFRESH_KEY))
    return saved === 60 || saved === 300 ? saved : 0
  })

  const canViewMail = hasPerm('all-email:query')
  const canViewUsers = hasPerm('user:query')

  const load = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true)
      else setLoading(true)
      try {
        const res = await http.get<EchartsData>('/analysis/echarts', { timeZone })
        setData(res)
        setUpdatedAt(new Date())
      } catch (err) {
        if (!silent) toast.error((err as Error).message || tt('loadFailed'))
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [timeZone]
  )

  useEffect(() => {
    void load()
  }, [load])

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
    const sw = ACCENT_SWATCHES.find((s) => s.id === accentColor)
    if (!sw) return base
    const primary = isDark ? sw.darkHex : sw.lightHex
    return {
      ...base,
      primary,
      secondary: sw.secondaryHex,
      pie: [primary, sw.secondaryHex, ...base.pie.slice(2)],
    }
  }, [isDark, accentColor])
  const fontFamily = useMemo(
    () => (typeof document !== 'undefined' ? getComputedStyle(document.body).fontFamily : undefined),
    []
  )

  const derived = useMemo(() => {
    if (!data) return null
    const senders = (data.receiveRatio?.nameRatio ?? []).map((item) => ({
      name: item.name || ' ',
      value: toNum(item.total),
    }))
    const userDays = data.userDayCount ?? []
    const receiveDays = data.emailDayCount?.receiveDayCount ?? []
    const sendDays = data.emailDayCount?.sendDayCount ?? []
    return {
      senders,
      userX: userDays.map((d) => dayjs(d.date).format('M.D')),
      userY: userDays.map((d) => toNum(d.total)),
      emailDates: receiveDays.map((d) => d.date),
      emailX: receiveDays.map((d) => dayjs(d.date).format('M.D')),
      receive: receiveDays.map((d) => toNum(d.total)),
      send: sendDays.map((d) => toNum(d.total)),
      daySendTotal: toNum(data.daySendTotal),
    }
  }, [data])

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

  const buildPie = useCallback(
    ({ width }: ChartSize): ChartOption => {
      const wide = width >= 440
      return {
        textStyle: { fontFamily },
        color: palette.pie,
        tooltip: {
          ...tooltipBase,
          trigger: 'item',
          formatter: (p: unknown) => {
            const item = p as { marker: string; name: string; value: number; percent: number }
            return `${item.marker} ${escapeHtml(item.name)}：<b>${item.value}</b> (${item.percent}%)`
          },
        },
        legend: wide
          ? {
              type: 'scroll',
              orient: 'vertical',
              right: 12,
              top: 'middle',
              icon: 'circle',
              itemWidth: 8,
              itemHeight: 8,
              itemGap: 12,
              pageIconColor: palette.text2,
              pageIconInactiveColor: palette.lineStrong,
              pageTextStyle: { color: palette.text3 },
              textStyle: { color: palette.text2, fontSize: 11.5, width: Math.max(80, width * 0.4 - 40), overflow: 'truncate' },
            }
          : {
              type: 'scroll',
              orient: 'horizontal',
              bottom: 0,
              left: 'center',
              icon: 'circle',
              itemWidth: 8,
              itemHeight: 8,
              pageIconColor: palette.text2,
              pageIconInactiveColor: palette.lineStrong,
              pageTextStyle: { color: palette.text3 },
              textStyle: { color: palette.text2, fontSize: 11.5, width: 110, overflow: 'truncate' },
            },
        series: [
          {
            name: tt('emailSource'),
            type: 'pie',
            radius: wide ? ['46%', '72%'] : ['38%', '62%'],
            center: wide ? ['32%', '50%'] : ['50%', '44%'],
            avoidLabelOverlap: false,
            cursor: canViewMail ? 'pointer' : 'default',
            itemStyle: { borderRadius: 6, borderColor: palette.pieBorder, borderWidth: 2 },
            label: { show: false },
            labelLine: { show: false },
            emphasis: { scale: true, scaleSize: 5, label: { show: false } },
            data: derived?.senders ?? [],
          },
        ],
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [derived, palette, tooltipBase, fontFamily, lang, canViewMail]
  )

  const buildLine = useCallback(
    (): ChartOption => {
      const ys = derived?.userY ?? []
      const maxVal = ys.length ? Math.max(...ys) : 0
      return {
        textStyle: { fontFamily },
        tooltip: {
          ...tooltipBase,
          trigger: 'axis',
          axisPointer: {
            type: 'line',
            lineStyle: { color: palette.text3, type: 'dashed' },
          },
          formatter: (p: unknown) => {
            const list = p as Array<{ marker: string; value: number; axisValue: string }>
            const item = list[list.length - 1]
            if (!item) return ''
            return `<div style="color:${palette.text3};margin-bottom:4px">${escapeHtml(item.axisValue)}</div>${item.marker} ${tt('growthTotalUsers')} <b>${item.value}</b>`
          },
        },
        grid: { top: 20, right: 16, left: 8, bottom: 6, containLabel: true },
        xAxis: {
          type: 'category',
          data: derived?.userX ?? [],
          boundaryGap: false,
          axisTick: { show: false },
          axisLine: { lineStyle: { color: palette.lineStrong } },
          axisLabel: { color: palette.text3, fontSize: 11, margin: 10 },
        },
        yAxis: {
          type: 'value',
          max: maxVal < 8 ? 10 : undefined,
          minInterval: 1,
          axisLine: { show: false },
          axisLabel: { color: palette.text3, fontSize: 11 },
          splitLine: { lineStyle: { type: 'dashed', color: palette.line } },
        },
        series: [
          {
            name: tt('growthTotalUsers'),
            type: 'line',
            data: ys,
            smooth: 0.1,
            symbol: 'circle',
            symbolSize: 6,
            showSymbol: false,
            color: palette.primary,
            lineStyle: { color: palette.primary, width: 2.2 },
            areaStyle: {
              color: new graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: isDark ? 'rgba(77,141,255,0.32)' : 'rgba(37,99,235,0.2)' },
                { offset: 1, color: isDark ? 'rgba(77,141,255,0.02)' : 'rgba(37,99,235,0.02)' },
              ]),
            },
          },
        ],
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [derived, palette, tooltipBase, fontFamily, isDark, lang]
  )

  const buildBar = useCallback(
    ({ width }: ChartSize): ChartOption => {
      const receive = derived?.receive ?? []
      const send = derived?.send ?? []
      const sums = receive.map((v, i) => v + (send[i] ?? 0))
      const maxVal = sums.length ? Math.max(...sums) : 0
      const cursor = canViewMail ? 'pointer' : 'default'
      return {
        textStyle: { fontFamily },
        tooltip: {
          ...tooltipBase,
          trigger: 'axis',
          axisPointer: { type: 'shadow', shadowStyle: { color: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(37,99,235,0.06)' } },
          formatter: (p: unknown) => {
            const list = p as Array<{ marker: string; seriesName: string; value: number; axisValue: string }>
            if (!list.length) return ''
            const rows = list.map((i) => `${i.marker} ${escapeHtml(i.seriesName)}: <b>${i.value}</b>`).join('<br/>')
            return `<div style="color:${palette.text3};margin-bottom:4px">${escapeHtml(list[0].axisValue)}</div>${rows}`
          },
        },
        legend: {
          data: [tt('emailReceived'), tt('emailSent')],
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
        ],
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [derived, palette, tooltipBase, fontFamily, isDark, lang, canViewMail]
  )

  const onPieClick = useCallback(
    (p: ChartClickParams) => {
      const name = (p.name || '').trim()
      if (!canViewMail || !name) return
      goTo('all-email', { sender: name, status: 'receive' })
    },
    [canViewMail]
  )

  const onBarClick = useCallback(
    (p: ChartClickParams) => {
      const date = derived?.emailDates[p.dataIndex]
      if (!canViewMail || !date) return
      goTo('all-email', { date, status: p.seriesIndex === 1 ? 'send' : 'receive' })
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
          icon: <AtSign className="h-4 w-4" />,
        },
        {
          key: 'u',
          label: tt('totalUsers'),
          total: nc.userTotal,
          active: nc.normalUserTotal,
          deleted: nc.delUserTotal,
          icon: <UserRound className="h-4 w-4" />,
          series: derived.userY,
          onClick: canViewUsers ? () => goTo('users') : undefined,
        },
      ]
    : []

  const userSum = derived ? sum(derived.userY) : 0
  const receiveSum = derived ? sum(derived.receive) : 0
  const sendSum = derived ? sum(derived.send) : 0
  const days = derived?.userY.length || 15

  return (
    <PageShell
      title={tt('title')}
      description={tt('desc').replace('{tz}', timeZone)}
      actions={
        data && (
          <>
            {updatedAt && (
              <span className="hidden text-[11.5px] text-fg-3 tabular-nums sm:inline">
                {tt('updatedAt').replace('{time}', dayjs(updatedAt).format('HH:mm:ss'))}
              </span>
            )}
            <Select<AutoRefresh>
              value={autoRefresh}
              onChange={setAutoRefresh}
              options={[
                { value: 0, label: tt('autoOff') },
                { value: 60, label: tt('auto1') },
                { value: 300, label: tt('auto5') },
              ]}
            />
            <Button variant="secondary" size="sm" onClick={() => void load(true)} disabled={refreshing}>
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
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
        <div className="@container space-y-3 pb-4">
          <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2 @5xl:grid-cols-4">
            {stats.map((s) => (
              <StatCard
                key={s.key}
                label={s.label}
                total={toNum(s.total)}
                active={toNum(s.active)}
                deleted={toNum(s.deleted)}
                icon={s.icon}
                series={s.series}
                onClick={s.onClick}
                tt={tt}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 @4xl:grid-cols-5">
            <ChartCard title={tt('emailSource')} description={tt('emailSourceDesc')} className="@4xl:col-span-2">
              {derived.senders.length ? (
                <EChart build={buildPie} onClick={onPieClick} />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-fg-3">
                  <Inbox className="h-6 w-6" strokeWidth={1.6} />
                  <span className="text-[13px]">{tt('noData')}</span>
                </div>
              )}
            </ChartCard>
            <ChartCard
              title={tt('userGrowth')}
              description={tt('userGrowthDesc')}
              className="@4xl:col-span-3"
              extra={
                <>
                  <Metric label={tt('sum')} value={userSum} />
                  <span>
                    {tt('avg')} <span className="font-semibold text-fg tabular-nums">{formatAvg(userSum / days)}</span>
                  </span>
                </>
              }
            >
              <EChart build={buildLine} />
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 gap-3 @4xl:grid-cols-5">
            <ChartCard
              title={tt('emailGrowth')}
              description={tt('emailGrowthDesc')}
              className="@4xl:col-span-3"
              extra={
                <>
                  <Metric label={tt('received')} value={receiveSum} />
                  <Metric label={tt('sent')} value={sendSum} />
                  <span>
                    {tt('avg')}{' '}
                    <span className="font-semibold text-fg tabular-nums">{formatAvg((receiveSum + sendSum) / days)}</span>
                  </span>
                </>
              }
            >
              <EChart build={buildBar} onClick={onBarClick} />
            </ChartCard>
            <ChartCard
              title={tt('sendOverview')}
              description={tt('sendOverviewDesc')}
              className="@4xl:col-span-2"
              bodyClassName="h-auto flex-1 pt-3 sm:h-auto"
            >
              <SendOverview today={derived.daySendTotal} receive={derived.receive} send={derived.send} tt={tt} />
            </ChartCard>
          </div>
        </div>
      )}
    </PageShell>
  )
}
