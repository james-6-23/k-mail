import { useCallback, useEffect, useState } from 'react'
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

const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0)
const pctText = (value: number) => (value > 0 && value < 0.1 ? '<0.1%' : `${value.toFixed(1)}%`)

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

  // 有数据库大小时，整条代表数据库；否则代表翻译缓存本身
  const whole = stats ? (stats.databaseSize && stats.databaseSize >= stats.size ? stats.databaseSize : stats.size) : 0
  const segments = stats
    ? [
        { key: 'text', label: tt('translateCacheText'), color: 'bg-sky-400', ...stats.text },
        { key: 'html', label: tt('translateCacheHtml'), color: 'bg-accent', ...stats.html },
      ]
    : []

  const usage = stats && (
    <div className="mt-1 space-y-2.5">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-3">
        {segments.map((seg) =>
          seg.size > 0 ? (
            <div
              key={seg.key}
              className={cn('h-full', seg.color)}
              style={{ width: `${pct(seg.size, whole)}%`, minWidth: 3 }}
              title={`${seg.label} · ${formatBytes(seg.size)}`}
            />
          ) : null
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-3">
        {segments.map((seg) => (
          <span key={seg.key} className="inline-flex items-center gap-1.5">
            <span className={cn('h-2 w-2 rounded-full', seg.color)} />
            <span className="text-fg-2">{seg.label}</span>
            <span className="font-mono tabular-nums">{formatBytes(seg.size)}</span>
            <span>· {fmt(tt('translateCacheEntries'), { n: seg.count })}</span>
          </span>
        ))}
        {stats.databaseSize ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-surface-3 ring-1 ring-line" />
            {fmt(tt('translateCacheDbShare'), {
              pct: pctText(pct(stats.size, stats.databaseSize)),
              db: formatBytes(stats.databaseSize),
            })}
          </span>
        ) : null}
        {stats.oldest ? (
          <span>
            {fmt(tt('translateCacheOldest'), {
              date: new Date(stats.oldest).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US'),
            })}
          </span>
        ) : null}
      </div>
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
            <span className="font-mono text-[13px] font-medium tabular-nums text-fg">{formatBytes(stats.size)}</span>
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
