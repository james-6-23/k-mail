import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Loader2, RefreshCw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui'
import { http } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { cn, formatBytes } from '@/lib/utils'
import { Select } from '../kit'
import { fmt, type Tt } from './dict'
import { SysRow, type SettingData } from './shared'

interface CacheStats {
  count: number
  size: number
  text: { count: number; size: number }
  html: { count: number; size: number }
  oldest: number | null
  databaseSize: number | null
  days: number
}

type ConfirmFn = (opts: { title: string; description?: string; confirmText?: string; danger?: boolean }) => Promise<boolean>

const DAY_OPTIONS = [1, 3, 7, 30, 90, 0]

const MB = 1024 * 1024
// Worker 拿不到账户套餐，由管理员选择单库容量上限，只存在本机浏览器
const CAPACITY_OPTIONS = [
  { bytes: 500 * MB, label: 'dbPlanFree' },
  { bytes: 10 * 1024 * MB, label: 'dbPlanPaid' },
] as const
const CAPACITY_KEY = 'kmail_d1_capacity'

function readCapacity(): number {
  try {
    const value = Number(localStorage.getItem(CAPACITY_KEY))
    if (CAPACITY_OPTIONS.some((opt) => opt.bytes === value)) return value
  } catch {
    /* private mode */
  }
  return CAPACITY_OPTIONS[0].bytes
}

const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0)
const pctText = (value: number) =>
  value <= 0 ? '0%' : value < 0.1 ? '<0.1%' : `${value < 10 ? value.toFixed(1) : Math.round(value)}%`
/** 与 formatBytes 相同，但去掉多余的 .0 */
const fmtSize = (bytes: number) => formatBytes(bytes).replace(/\.0 /, ' ')

interface UsageBar {
  key: string
  label: string
  color: string
  size: number
  extra?: string
}

/** 一张用量卡：标题 + 汇总 + 分段进度条 + 图例 */
function UsageCard({
  title,
  summary,
  action,
  bars,
  whole,
  rest,
  empty,
}: {
  title: string
  summary: ReactNode
  action?: ReactNode
  bars: UsageBar[]
  whole: number
  rest?: { label: string; size: number }
  empty?: string
}) {
  return (
    <div className="rounded-xl border border-line bg-surface-2/40 px-3.5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-xs text-fg-3">
          <span className="text-[12.5px] font-medium text-fg-2">{title}</span>
          <span>{summary}</span>
        </div>
        {action}
      </div>
      <div className="mt-2.5 flex h-2 w-full gap-[2px] overflow-hidden rounded-full bg-surface-3">
        {bars.map((bar) =>
          bar.size > 0 ? (
            <div
              key={bar.key}
              className={cn('h-full rounded-full transition-[width] duration-500 ease-out', bar.color)}
              // 很小的占比也留出可见宽度
              style={{ width: `${pct(bar.size, whole)}%`, minWidth: 6 }}
              title={`${bar.label} · ${fmtSize(bar.size)}`}
            />
          ) : null
        )}
      </div>
      {empty ? (
        <div className="mt-2 text-xs text-fg-3">{empty}</div>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-3">
          {bars.map((bar) => (
            <span key={bar.key} className="inline-flex items-center gap-1.5">
              <span className={cn('h-2 w-2 rounded-full', bar.color)} />
              <span className="text-fg-2">{bar.label}</span>
              <span className="font-mono tabular-nums">{fmtSize(bar.size)}</span>
              {bar.extra && <span>· {bar.extra}</span>}
            </span>
          ))}
          {rest && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-surface-3 ring-1 ring-line-strong" />
              <span className="text-fg-2">{rest.label}</span>
              <span className="font-mono tabular-nums">{fmtSize(rest.size)}</span>
            </span>
          )}
        </div>
      )}
    </div>
  )
}

export function TranslateCacheRows({
  setting,
  canSet,
  saving,
  tt,
  lang,
  confirm,
  onChangeDays,
}: {
  setting: SettingData
  canSet: boolean
  saving: boolean
  tt: Tt
  lang: Lang
  confirm: ConfirmFn
  onChangeDays: (days: number) => void
}) {
  const [stats, setStats] = useState<CacheStats | null>(null)
  const [loading, setLoading] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [capacity, setCapacity] = useState(readCapacity)

  const changeCapacity = (bytes: number) => {
    setCapacity(bytes)
    try {
      localStorage.setItem(CAPACITY_KEY, String(bytes))
    } catch {
      /* private mode */
    }
  }

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setStats(await http.get<CacheStats>('/setting/translateCacheStats'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [])

  // 改了缓存天数后，后端会立即清掉超期的缓存，统计随之刷新
  useEffect(() => {
    void load()
  }, [load, setting.translateCacheDays])

  const clear = async () => {
    const ok = await confirm({
      title: tt('translateCacheClearConfirm'),
      description: fmt(tt('translateCacheClearDesc'), { n: stats?.count ?? 0 }),
      confirmText: tt('clear'),
      danger: true,
    })
    if (!ok) return
    setClearing(true)
    try {
      const res = await http.delete<{ cleared: number }>('/setting/translateCacheClear')
      toast.success(fmt(tt('translateCacheCleared'), { n: res.cleared }))
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setClearing(false)
    }
  }

  const dayLabel = (days: number) => (days === 0 ? tt('translateCacheForever') : fmt(tt('translateCacheDaysN'), { n: days }))

  const cacheParts = stats
    ? [
        { key: 'text', label: tt('translateCacheText'), color: 'bg-sky-400', ...stats.text },
        { key: 'html', label: tt('translateCacheHtml'), color: 'bg-accent', ...stats.html },
      ]
    : []

  const dbSize = stats?.databaseSize ?? null
  const dbUsedPct = dbSize ? pct(dbSize, capacity) : 0
  const dbTone = dbUsedPct >= 90 ? 'text-red-500' : dbUsedPct >= 70 ? 'text-amber-500' : 'text-fg-3'

  const usage = stats && (
    <div className="mt-1 grid gap-3">
      {dbSize !== null && (
        <UsageCard
          title={tt('dbCapacity')}
          summary={
            <>
              <span className="font-mono font-medium tabular-nums text-fg">{fmtSize(dbSize)}</span>
              <span> / {fmtSize(capacity)}</span>
              <span className={cn('ml-1.5 font-mono tabular-nums', dbTone)}>{pctText(dbUsedPct)}</span>
            </>
          }
          action={
            <Select
              value={capacity}
              onChange={changeCapacity}
              className="h-7 w-[8.5rem] text-xs"
              options={CAPACITY_OPTIONS.map((opt) => ({ value: opt.bytes, label: tt(opt.label) }))}
            />
          }
          bars={[
            { key: 'cache', label: tt('translateCacheName'), color: 'bg-accent', size: stats.size },
            { key: 'other', label: tt('dbOtherData'), color: 'bg-sky-400', size: Math.max(0, dbSize - stats.size) },
          ]}
          whole={capacity}
          rest={{ label: tt('dbFree'), size: Math.max(0, capacity - dbSize) }}
        />
      )}
      <UsageCard
        title={tt('translateCacheBreakdown')}
        summary={
          <>
            <span className="font-mono font-medium tabular-nums text-fg">{fmtSize(stats.size)}</span>
            <span> · {fmt(tt('translateCacheEntries'), { n: stats.count })}</span>
            {stats.oldest ? (
              <span className="hidden sm:inline">
                {' · '}
                {fmt(tt('translateCacheOldest'), {
                  date: new Date(stats.oldest).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US'),
                })}
              </span>
            ) : null}
          </>
        }
        bars={cacheParts.map((part) => ({ ...part, extra: fmt(tt('translateCacheEntries'), { n: part.count }) }))}
        whole={stats.size}
        empty={stats.count === 0 ? tt('translateCacheEmpty') : undefined}
      />
    </div>
  )

  return (
    <>
      <SysRow id="translateCacheDays" label={tt('translateCacheDays')} hint={tt('translateCacheDaysHint')}>
        <Select
          value={setting.translateCacheDays ?? 7}
          onChange={onChangeDays}
          disabled={!canSet || saving}
          className="w-32"
          options={DAY_OPTIONS.map((days) => ({ value: days, label: dayLabel(days) }))}
        />
      </SysRow>
      <SysRow
        id="translateCacheUsage"
        label={tt('translateCacheUsage')}
        hint={tt('translateCacheUsageHint')}
        extra={usage}
      >
        {stats && (
          <span className="text-xs text-fg-3">
            <span className="font-mono text-[13px] font-medium tabular-nums text-fg">{fmtSize(stats.size)}</span>
            {' · '}
            {fmt(tt('translateCacheEntries'), { n: stats.count })}
          </span>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          title={tt('refresh')}
          aria-label={tt('refresh')}
          disabled={loading}
          onClick={() => void load()}
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
        </Button>
      </SysRow>
      <SysRow id="translateCacheClear" label={tt('translateCacheClear')} hint={tt('translateCacheClearHint')}>
        <Button
          variant="danger"
          size="sm"
          disabled={!canSet || clearing || !stats || stats.count === 0}
          onClick={() => void clear()}
        >
          {clearing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          {tt('clear')}
        </Button>
      </SysRow>
    </>
  )
}
