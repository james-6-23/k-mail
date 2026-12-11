import { lazy, Suspense, useMemo, useState } from 'react'
import { ChartColumn, ChartNoAxesCombined, ChartSpline, ChevronRight, KeyRound, MailQuestion, Users } from 'lucide-react'
import { getAccentPalette, resolveAccent, useUiPreferences } from '@/lib/preferences'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import type { Series } from './EChart'
import { Empty, InView, Panel, Placeholder, Segments, type PanelProps } from './parts'
import { hourly, local, metricLabels, num, pct, type Dashboard, type Drill } from './report'

const EChart = lazy(() => import('./EChart'))

type Mode = 'both' | 'received' | 'sent'
type Style = 'area' | 'bar'

function useColors() {
  const { isDark } = useTheme()
  const accent = getAccentPalette(resolveAccent(useUiPreferences(), isDark))
  const primary = isDark ? accent.darkHex : accent.lightHex
  return { primary, secondary: primary === '#059669' || primary === '#34d399' ? '#3b82f6' : isDark ? '#2dd4bf' : '#0d9488' }
}

function Chart({ title, data, series, onPick, height }: {
  title: string; data: Dashboard; series: Series[]; onPick?: (index: number, id: string) => void; height: string
}) {
  return (
    <InView className={cn('min-w-0', height)}>
      <Suspense fallback={<Placeholder />}>
        <EChart title={title} range={data.range} points={data.series} series={series} onPick={onPick} />
      </Suspense>
    </InView>
  )
}

function Key({ label, color }: { label: string; color: string }) {
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11.5px] text-fg-2">
    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />{label}
  </span>
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return <label className="inline-flex cursor-pointer select-none items-center gap-1 text-[11.5px] text-fg-2">
    <input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} className="size-3.5 accent-[var(--c-accent)]" />
    {label}
  </label>
}

function TrafficFoot({ data, lang, drill }: PanelProps) {
  const zh = lang === 'zh'
  const perHour = hourly(data.range)
  const labels = metricLabels[lang]
  const units = perHour ? local(data.until).diff(local(data.from), 'hour', true) : Number(data.range)
  const summary = [
    { label: perHour ? (zh ? '时均收件' : 'Avg. per hour') : (zh ? '日均收件' : 'Avg. per day'),
      n: data.summary.received / Math.max(units, 1), icon: ChartNoAxesCombined },
    { label: labels.codes, n: data.codes, share: pct(data.codes, data.summary.received), icon: KeyRound,
      action: drill && (() => drill(data, 'codes')) },
    { label: labels.unassigned, n: data.unassigned, icon: MailQuestion, action: drill && (() => drill(data, 'unassigned')) },
  ]
  return <div className="mt-auto grid grid-cols-3 divide-x divide-line border-t border-line pt-3">
    {summary.map(({ label, n, share, icon: Icon, action }) => (
      <button type="button" key={label} disabled={!action} onClick={action}
        className="group min-w-0 pl-3 text-left first:pl-0 enabled:cursor-pointer @md/panel:pl-5">
        <span className="flex items-center gap-1 truncate text-[11px] text-fg-2 group-hover:text-accent-ink">
          <Icon className="hidden size-3.5 @md/panel:block" />{label}
          {action && <ChevronRight className="size-3 text-fg-3" />}
        </span>
        <span className="mt-0.5 block text-[16px] font-semibold text-fg tabular-nums">
          {num(n)}
          {share && <span className="ml-1.5 inline-block text-[11px] font-medium text-fg-3">{share}</span>}
        </span>
      </button>
    ))}
  </div>
}

export function Traffic(props: PanelProps) {
  const { data, lang, drill } = props
  const zh = lang === 'zh'
  const { primary, secondary } = useColors()
  const [mode, setMode] = useState<Mode>('both')
  const [style, setStyle] = useState<Style>('area')
  const [compare, setCompare] = useState(false)
  const [average, setAverage] = useState(false)
  const canAverage = !hourly(data.range) && data.series.length >= 7
  const title = zh ? '收发趋势' : 'Mail traffic'
  const received = zh ? '收件' : 'Received'
  const sent = zh ? '有效发件' : 'Sent'
  const last = data.range === 'today' ? (zh ? '昨日同期' : 'Yesterday') : (zh ? '上期' : 'Prior')
  const series = useMemo(() => {
    const lines: Series[] = []
    for (const id of ['received', 'sent'] as const) {
      if (mode !== 'both' && mode !== id) continue
      const name = id === 'received' ? received : sent
      const color = id === 'received' ? primary : secondary
      lines.push({ id, name, color, values: data.series.map(p => p[id]), style })
      if (compare) lines.push({
        id: `prior-${id}`, name: `${last} · ${name}`, color, style: 'dash',
        values: data.series.map((_, i) => data.prior[i]?.[id] ?? null),
      })
    }
    if (canAverage && average) {
      const field = mode === 'sent' ? 'sent' : 'received'
      const values = data.series.map((_, i) => i < 6 ? null
        : Math.round(data.series.slice(i - 6, i + 1).reduce((n, p) => n + p[field], 0) / 7 * 10) / 10)
      lines.push({ id: 'average', name: `${field === 'sent' ? sent : received} · MA7`, color: '#e59629', values, style: 'line' })
    }
    return lines
  }, [mode, style, compare, canAverage, average, primary, secondary, received, sent, last, data.series, data.prior])
  const pick = (index: number, id: string) => {
    if (id === 'average') return
    const point = (id.startsWith('prior-') ? data.prior : data.series)[index]
    if (point) drill?.(point, id.endsWith('sent') ? 'sent' : 'received')
  }
  return (
    <Panel icon={ChartNoAxesCombined} title={title} tools={
      <div className="flex items-center gap-2">
        <Segments<Mode> label={title} value={mode} onChange={setMode} items={[
          { value: 'both', label: zh ? '全部' : 'Both' },
          { value: 'received', label: received },
          { value: 'sent', label: zh ? '发件' : sent },
        ]} />
        <Segments<Style> label={zh ? '图表类型' : 'Chart type'} value={style} onChange={setStyle} items={[
          { value: 'area', icon: ChartSpline, label: zh ? '面积图' : 'Area' },
          { value: 'bar', icon: ChartColumn, label: zh ? '柱状图' : 'Bars' },
        ]} />
      </div>
    }>
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {mode !== 'sent' && <Key label={received} color={primary} />}
        {mode !== 'received' && <Key label={sent} color={secondary} />}
        <div className="ml-auto flex flex-wrap gap-x-3 gap-y-1">
          {canAverage && <Toggle label={zh ? `${mode === 'sent' ? '发' : '收'}件 7 日均线` : '7d avg'} value={average} onChange={setAverage} />}
          <Toggle label={zh ? `对比${last}` : `Compare ${last.toLowerCase()}`} value={compare} onChange={setCompare} />
        </div>
      </div>
      {series.some(s => s.values.some(Boolean))
        ? <Chart title={title} data={data} series={series} height="mb-4 h-[185px] flex-auto @md/panel:h-[223px]" onPick={drill && pick} />
        : <Empty lang={lang} />}
      <TrafficFoot {...props} />
    </Panel>
  )
}

export function Growth({ data, lang, canView }: PanelProps & { canView: boolean }) {
  const { primary, secondary } = useColors()
  const zh = lang === 'zh'
  const title = zh ? '用户增长' : 'User growth'
  const plots = useMemo<Series[]>(() => {
    let running = data.userBase
    return [
      { id: 'users', name: zh ? '新增用户' : 'New users', values: data.series.map(p => p.users), color: primary, style: 'bar' },
      { id: 'total', name: zh ? '期末用户记录' : 'Users to date', values: data.series.map(p => (running += p.users)), color: secondary, style: 'line', secondary: true },
    ]
  }, [data.userBase, data.series, primary, secondary, zh])
  return <Panel id="user-growth" title={title} icon={Users} tools={canView &&
    <a href="#/users" className="flex items-center gap-1 text-xs text-accent-ink">{zh ? '用户列表' : 'Users'}<ChevronRight className="size-3" /></a>}>
    <div className="mb-2 flex gap-4">{plots.map(s => <Key key={s.id} label={s.name} color={s.color} />)}</div>
    {data.userBase + data.summary.users
      ? <Chart title={title} data={data} series={plots} height="h-[210px] flex-auto" />
      : <Empty lang={lang} />}
  </Panel>
}

export function DomainChart({ data, values, drill, domain }: {
  data: Dashboard; values: number[]; domain: string; drill?: Drill
}) {
  const { primary } = useColors()
  const series = useMemo<Series[]>(() => [{ id: 'received', name: domain, values, color: primary, style: 'area' }], [domain, values, primary])
  return <Chart title={domain} data={data} series={series} height="h-[228px]" onPick={drill && (i => drill(data.series[i], 'domain', domain))} />
}
