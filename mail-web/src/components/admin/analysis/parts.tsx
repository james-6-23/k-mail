import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, AtSign, Inbox, Send, UserRoundPlus, type LucideIcon } from 'lucide-react'
import type { Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { num, type Counts, type Dashboard, type Drill } from './report'

export interface PanelProps {
  data: Dashboard
  lang: Lang
  drill?: Drill
}

export function Panel({ title, icon: Icon, tools, children, className, id }: {
  title: string; icon: LucideIcon; tools?: ReactNode; children: ReactNode; className?: string; id?: string
}) {
  return (
    <section id={id} className={cn('@container/panel flex min-w-0 scroll-mt-4 flex-col rounded-2xl border border-line bg-surface p-4 shadow-[0_2px_6px_rgba(15,23,42,0.018)] @lg:p-5', className)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-[14px] font-semibold tracking-tight text-fg">
          <Icon className="size-4 text-accent-ink" strokeWidth={1.85} />
          {title}
        </h2>
        {tools}
      </div>
      {children}
    </section>
  )
}

export function Segments<T extends string>({ value, items, onChange, label, stretch }: {
  value: T
  items: { value: T; label: string; icon?: LucideIcon }[]
  onChange: (value: T) => void
  label: string
  stretch?: boolean
}) {
  return (
    <div role="group" aria-label={label} className={cn('inline-flex min-w-0 items-center rounded-[10px] border border-line bg-surface-2/80 p-[3px]', stretch && 'w-full @4xl:w-auto')}>
      {items.map(({ value: key, label: text, icon: Icon }) => (
        <button key={key} type="button" title={text} aria-label={text} aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={cn('inline-flex h-[26px] min-w-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-[7px] px-2 text-[11.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent',
            stretch && 'flex-1 @2xl:px-3', value === key
              ? 'bg-[var(--c-surface-solid)] text-accent-ink shadow-[0_1px_4px_rgba(16,24,40,0.11)]'
              : 'text-fg-2 hover:text-fg')}>
          {Icon ? <Icon className="size-3.5" /> : text}
        </button>
      ))}
    </div>
  )
}

/** 仅首次接近滚动视口时挂载；保留已经使用的图表及其交互状态。 */
export function InView({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!window.IntersectionObserver) {
      setReady(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setReady(true)
        observer.disconnect()
      }
    }, { rootMargin: '120px 0px' })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return <div className={className} ref={ref}>{ready ? children : <Placeholder />}</div>
}

export function Placeholder() {
  return <div className="h-full min-h-12 rounded-xl bg-surface-2 motion-safe:animate-pulse" aria-hidden />
}

export function Empty({ lang }: { lang: Lang }) {
  return <div className="flex min-h-28 flex-1 items-center justify-center text-center text-xs text-fg-3">
    {lang === 'zh' ? '该时段暂无数据' : 'No data in this period'}
  </div>
}

export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const id = useId().replace(/:/g, '')
  const max = Math.max(...values, 1)
  const pts = values.length < 2 ? [values[0] ?? 0, values[0] ?? 0] : values
  const line = pts.map((n, i) => `${i ? 'L' : 'M'}${i * 100 / (pts.length - 1)} ${31 - 27 * n / max}`).join(' ')
  return (
    <svg viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden className={className}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="currentColor" stopOpacity=".23" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </linearGradient></defs>
      <path d={`${line}L100 36H0Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Delta({ value, previous, lang }: { value: number; previous: number; lang: Lang }) {
  const diff = value - previous
  if (!diff) return <span className="text-fg-2">{lang === 'zh' ? '持平' : 'Flat'}</span>
  const Icon = diff > 0 ? ArrowUpRight : ArrowDownRight
  return <span aria-label={lang === 'zh' ? `变化 ${diff > 0 ? '+' : ''}${num(diff)}` : `Change ${diff > 0 ? '+' : ''}${num(diff)}`}
    className={cn('inline-flex shrink-0 items-center gap-0.5 font-semibold',
    diff > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400')}>
    <Icon className="size-3.5" strokeWidth={2.4} />
    {previous >= 10 ? `${num(Math.abs(diff / previous) * 100)}%` : `${diff > 0 ? '+' : ''}${num(diff)}`}
  </span>
}

export function Metrics({ data, lang, drill }: PanelProps) {
  const zh = lang === 'zh'
  const compare = data.range === 'today' ? (zh ? '较昨日同时段' : 'vs. yesterday') : (zh ? '较上期' : 'vs. prior')
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start' })
  const cards: { key: keyof Counts; label: string; icon: LucideIcon; color: string; action?: () => void; tip: string }[] = [
    { key: 'received', label: zh ? '收件量' : 'Received', icon: Inbox, color: 'text-accent', action: drill && (() => drill(data, 'received')),
      tip: zh ? '包含无人收件的来信' : 'Includes mail without a recipient' },
    { key: 'sent', label: zh ? '有效发件' : 'Sent', icon: Send, color: 'text-teal-600 dark:text-teal-400', action: drill && (() => drill(data, 'sent')),
      tip: zh ? '状态为已提交或已投递的发件记录' : 'Submitted or delivered records' },
    { key: 'active', label: zh ? '活跃邮箱' : 'Active addresses', icon: AtSign, color: 'text-blue-500 dark:text-blue-400', action: () => scrollTo('address-stats'),
      tip: zh ? '当前有效且在所选时段收到邮件的邮箱' : 'Valid addresses receiving mail in this period' },
    { key: 'users', label: zh ? '新增用户' : 'New users', icon: UserRoundPlus, color: 'text-amber-600 dark:text-amber-400', action: () => scrollTo('user-growth'),
      tip: zh ? '所选时段注册且记录仍保留的用户' : 'Registrations still on record' },
  ]
  return (
    <div className="grid grid-cols-2 gap-2.5 @lg:gap-4 @3xl:grid-cols-4">
      {cards.map(({ key, label, icon: Icon, color, action, tip }) => {
        const value = data.summary[key]
        return (
          <button key={key} type="button" disabled={!action} onClick={action} title={`${tip} · ${compare} ${num(data.previous[key])}`}
            className="relative min-w-0 overflow-hidden rounded-2xl border border-line bg-surface p-3 text-left tabular-nums transition-shadow enabled:cursor-pointer enabled:hover:shadow-card focus-visible:outline-2 focus-visible:outline-accent @lg:p-4">
            <div className="flex items-center gap-1.5 text-xs font-medium text-fg-2">
              <span className={cn('grid size-6 shrink-0 place-items-center rounded-lg bg-current/10 @lg:size-7', color)}>
                <Icon className="size-3.5 @lg:size-4" />
              </span>
              {label}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <strong className="text-[22px] font-semibold leading-tight tracking-tight text-fg @lg:text-[27px]">{num(value)}</strong>
              <Sparkline values={data.series.map(p => p[key])} className={cn('h-7 w-[36%] min-w-0 max-w-28 @lg:h-9', color)} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-fg-3">
              <Delta value={value} previous={data.previous[key]} lang={lang} />
              <span>{compare}</span>
              <span className="hidden @lg:inline">{num(data.previous[key])}</span>
            </div>
          </button>
        )
      })}
    </div>
  )
}
