import { useMemo, useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Empty, Panel, Segments, type PanelProps } from './parts'
import { hourly, local, num } from './report'

type Direction = 'received' | 'sent'
const week = [1, 2, 3, 4, 5, 6, 0]
const clock = (n: number) => `${String(n).padStart(2, '0')}:00`
const fill = (level: number) => level ? `color-mix(in srgb, var(--c-accent) ${level * 20}% , var(--c-surface-solid))` : 'var(--c-surface-2)'

export function Heatmap({ data, lang, drill }: PanelProps) {
  const zh = lang === 'zh'
  const names = zh ? ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const [direction, setDirection] = useState<Direction>('received')
  const [selected, setSelected] = useState<number>()
  const { cells, peak } = useMemo(() => {
    const days = Array<number>(7).fill(0)
    // 在 15/30/90 天内各星期出现次数可能不同，按每日平均量着色，提示同时展示原始封数。
    if (!hourly(data.range)) for (const p of data.series) days[local(p.from).day()]++
    const counts = Array<number>(168).fill(0)
    for (const row of data.hours) counts[24 * row.weekday + row.hour] = row[direction]
    const cells = counts.map((count, i) => {
      const day = Math.floor(i / 24)
      return { day, hour: i % 24, count, avg: count / Math.max(1, days[day]) }
    })
    return { cells, peak: cells.reduce((a, b) => b.avg > a.avg ? b : a) }
  }, [data.hours, data.range, data.series, direction])
  const info = selected === undefined ? peak : cells[selected]
  const describe = (cell: typeof peak) => `${names[cell.day]} ${clock(cell.hour)}–${clock(cell.hour + 1)} · ${num(cell.count)} ${zh ? '封' : 'messages'}`
  const inspect = (cell: typeof peak) => {
    if (!cell.count || !drill) return
    drill(data, direction === 'sent' ? 'sentHour' : 'hour',
      `${cell.day}:${String(cell.hour).padStart(2, '0')}@${data.timeZone}`, `${names[cell.day]} ${clock(cell.hour)}–${clock(cell.hour + 1)}`)
  }
  const title = zh ? '时段分布' : 'Activity by hour'
  return (
    <Panel icon={CalendarClock} title={title} tools={
      <Segments<Direction> value={direction} label={title} onChange={next => { setDirection(next); setSelected(undefined) }}
        items={[{ value: 'received', label: zh ? '收件' : 'Received' }, { value: 'sent', label: zh ? '发件' : 'Sent' }]} />
    }>
      {!peak.count ? <Empty lang={lang} /> : <>
        <div className="grid flex-1 gap-[2px] text-[10px] text-fg-3 tabular-nums @md/panel:gap-[3px]"
          style={{ gridTemplateColumns: 'auto repeat(24, minmax(0, 1fr))', gridTemplateRows: 'repeat(7, minmax(19px, 1fr)) auto' }}
          onPointerLeave={event => { if (event.pointerType === 'mouse') setSelected(undefined) }}>
          {week.map(day => <div key={day} className="contents">
            <div className="self-center pr-1">{names[day]}</div>
            {cells.slice(day * 24, (day + 1) * 24).map(cell => {
              const i = day * 24 + cell.hour
              return <button key={i} type="button" aria-label={describe(cell)}
                tabIndex={info === cell ? 0 : -1} data-hour={i}
                onPointerEnter={() => setSelected(i)} onClick={() => { setSelected(i); inspect(cell) }} onFocus={() => setSelected(i)}
                onKeyDown={e => {
                  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -24, ArrowDown: 24 }[e.key]
                  if (!step) return
                  e.preventDefault()
                  e.currentTarget.parentElement?.parentElement?.querySelector<HTMLButtonElement>(`[data-hour="${(i + step + 168) % 168}"]`)?.focus()
                }}
                className={cn('min-w-0 rounded-[3px]', selected === i && 'outline-2 outline-offset-1 outline-accent', !!cell.count && drill && 'cursor-pointer')}
                style={{ backgroundColor: fill(Math.ceil(cell.avg * 5 / peak.avg)) }} />
            })}
          </div>)}
          <div />
          {Array.from({ length: 24 }, (_, i) => <div key={i} className="pt-1 text-center">{i % 3 === 0 && i}</div>)}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-2">
          <span className="tabular-nums">
            {selected === undefined && <span className="mr-1.5 rounded-md bg-accent-soft px-1.5 py-0.5 text-accent-ink">{zh ? '高峰' : 'Peak'}</span>}
            {describe(info)}
          </span>
          <span className="inline-flex items-center gap-1 text-fg-3">
            {!hourly(data.range) && (zh ? '日均' : 'Avg/day')} {zh ? '少' : 'Less'}
            {[0, 1, 2, 3, 4, 5].map(n => <span key={n} className="size-2 rounded-[2px]" style={{ backgroundColor: fill(n) }} />)}
            {zh ? '多' : 'More'}
          </span>
        </div>
      </>}
    </Panel>
  )
}
