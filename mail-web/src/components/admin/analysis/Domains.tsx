import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ChartSpline, ChevronLeft, ChevronRight, Globe2, Search } from 'lucide-react'
import { http } from '@/lib/api'
import { Button, Modal, Select } from '@/components/ui'
import { cn } from '@/lib/utils'
import { Panel, Placeholder, type PanelProps } from './parts'
import { num, pct, windowLabel, type Domain } from './report'
import { DomainChart } from './Trends'

const PAGE_SIZE = 6
type Filter = Domain['source'] | 'all' | 'idle'
type Sort = 'accounts' | 'active' | 'received' | 'ratio'

function Detail({ item, data, lang, drill, close }: PanelProps & { item: Domain; close: () => void }) {
  const [series, setSeries] = useState<number[]>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const zh = lang === 'zh'
  const domain = item.domain
  useEffect(() => {
    const controller = new AbortController()
    setSeries(undefined)
    setError(false)
    const frame = requestAnimationFrame(() => {
      void http.get<number[]>('/analysis/echarts', {
        view: 'domain', domain, range: data.range, at: data.generatedAt, timeZone: data.timeZone,
      }, AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]))
        .then(values => { if (!controller.signal.aborted) setSeries(values) })
        .catch(() => { if (!controller.signal.aborted) setError(true) })
    })
    return () => {
      cancelAnimationFrame(frame)
      controller.abort()
    }
  }, [domain, data.range, data.timeZone, data.generatedAt, attempt])
  return (
    <Modal open onOpenChange={open => { if (!open) close() }} title={domain} icon={<ChartSpline className="size-5" />}
      description={`${zh ? '收件趋势' : 'Inbound traffic'} · ${windowLabel(data, data.range)}`} maxWidth="max-w-xl">
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2 tabular-nums">
        <span>{zh ? '收件' : 'Received'} <b>{num(item.received)}</b></span>
        <span>{zh ? '活跃邮箱' : 'Active'} <b>{num(item.active)}</b></span>
        <span>{zh ? '验证码占比' : 'With codes'} <b>{pct(item.codes, item.received)}</b></span>
      </div>
      {error ? (
        <div className="flex h-[228px] items-center justify-center gap-2 text-xs text-fg-2">
          {zh ? '趋势加载失败' : 'Could not load trend'}
          <Button size="sm" onClick={() => setAttempt(v => v + 1)}>{zh ? '重试' : 'Retry'}</Button>
        </div>
      ) : series ? <DomainChart domain={domain} values={series} data={data} drill={drill} />
        : <div className="h-[228px]"><Placeholder /></div>}
      {drill && <div className="mt-4 flex justify-end">
        <Button size="sm" variant="primary" onClick={() => drill(data, 'domain', domain)}>
          {zh ? '查看邮件' : 'View mail'}<ChevronRight className="size-3" />
        </Button>
      </div>}
    </Modal>
  )
}

export function Domains(props: PanelProps) {
  const { data, lang, drill } = props
  const zh = lang === 'zh'
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('received')
  const [asc, setAsc] = useState(false)
  const [page, setPage] = useState(0)
  const [expanded, setExpanded] = useState<string>()
  const item = data.domains.find(row => row.domain === expanded)
  const list = useMemo(() => {
    const search = query.trim().replace(/^@/, '').toLowerCase()
    const value = (row: Domain) => sort === 'ratio' ? row.codes / (row.received || 1) : row[sort]
    return data.domains.filter(row => {
      if (filter === 'idle' && row.received > 0) return false
      if (filter !== 'all' && filter !== 'idle' && row.source !== filter) return false
      return row.domain.includes(search)
    }).sort((a, b) => (value(a) - value(b)) * (asc ? 1 : -1) || a.domain.localeCompare(b.domain))
  }, [data.domains, query, filter, sort, asc])
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const rows = list.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)
  const trend = zh ? '查看趋势' : 'View trend'
  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: zh ? '全部域名' : 'All domains' },
    { value: 'main', label: zh ? '主站' : 'Main' },
    { value: 'sub', label: zh ? '子站' : 'Sub-server' },
    { value: 'history', label: zh ? '已移除' : 'Removed' },
    { value: 'idle', label: zh ? '无收件' : 'No mail' },
  ]
  const columns: { key: Sort; label: string; wide?: boolean }[] = [
    { key: 'accounts', label: zh ? '有效邮箱' : 'Addresses', wide: true },
    { key: 'active', label: zh ? '活跃' : 'Active', wide: true },
    { key: 'received', label: zh ? '收件量' : 'Received' },
    { key: 'ratio', label: zh ? '验证码' : 'Codes' },
  ]
  return (
    <Panel icon={Globe2} title={zh ? '收件域名' : 'Receiving domains'} tools={
      <div className="flex min-w-0 items-center gap-2">
        <label className="relative min-w-0">
          <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-fg-3" />
          <input type="search" value={query} onChange={e => { setQuery(e.target.value); setPage(0) }}
            placeholder={zh ? '搜索域名' : 'Find domain'} aria-label={zh ? '搜索域名' : 'Find domain'}
            className="rc-search-input h-8 w-[120px] max-w-full rounded-lg pr-2 pl-7 text-xs @lg/panel:w-[156px]" />
        </label>
        <Select<Filter> value={filter} options={filters} onChange={f => { setFilter(f); setPage(0) }} align="end"
          className="h-8 shrink-0 gap-1 rounded-lg px-2.5 text-xs" />
      </div>
    }>
      <table className="w-full table-fixed text-left text-xs tabular-nums">
        <thead className="text-[11px] text-fg-3">
          <tr>
            <th className="pb-2 pl-1 font-medium">{zh ? '邮箱后缀' : 'Domain'}</th>
            {columns.map(col => (
              <th key={col.key} aria-sort={sort !== col.key ? 'none' : asc ? 'ascending' : 'descending'}
                className={cn('w-[22%] pb-2 text-right font-medium @lg/panel:w-[14%]',
                  col.wide && 'hidden @lg/panel:table-cell')}>
                <button type="button" className={cn('inline-flex cursor-pointer items-center gap-0.5 whitespace-nowrap hover:text-accent-ink', sort === col.key && 'text-accent-ink')}
                  onClick={() => { setAsc(col.key === sort && !asc); setSort(col.key); setPage(0) }}>
                  {col.label}
                  {sort === col.key && (asc ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                </button>
              </th>
            ))}
            <th className="hidden w-[14%] pb-2 text-right font-medium @lg/panel:table-cell">{zh ? '流量占比' : 'Share'}</th>
            <th className="w-9"><span className="sr-only">{trend}</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.domain} className="border-t border-line text-fg-2 hover:bg-surface-2/55">
              <td className="py-1.5 pl-1">
                <div className="flex min-w-0 items-center gap-1">
                  <button type="button" title={row.domain} onClick={() => drill ? drill(data, 'domain', row.domain) : setExpanded(row.domain)}
                    className="truncate py-1 text-left font-medium text-fg hover:text-accent-ink hover:underline">{row.domain}</button>
                  {row.source !== 'main' && <span className="shrink-0 rounded bg-surface-2 px-1 text-[10px] text-fg-3">
                    {row.source === 'sub' ? (zh ? '子站' : 'Sub') : (zh ? '历史' : 'Past')}
                  </span>}
                </div>
                <div className="truncate text-[10px] text-fg-3 @lg/panel:hidden">
                  {zh ? '活跃' : 'Active'} {num(row.active)}/{num(row.accounts)} · {pct(row.received, data.summary.received)}
                </div>
              </td>
              <td className="hidden text-right @lg/panel:table-cell">{num(row.accounts)}</td>
              <td className="hidden text-right @lg/panel:table-cell">{num(row.active)}</td>
              <td className="text-right font-semibold text-fg">{num(row.received)}</td>
              <td className="text-right" title={`${num(row.codes)} / ${num(row.received)}`}>{pct(row.codes, row.received)}</td>
              <td className="hidden text-right @lg/panel:table-cell">
                {pct(row.received, data.summary.received)}
                <div className="mt-1 ml-auto h-[3px] w-4/5 overflow-hidden rounded-full bg-surface-3">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${100 * row.received / Math.max(1, data.summary.received)}%` }} />
                </div>
              </td>
              <td className="text-right">
                <button type="button" onClick={() => setExpanded(row.domain)} title={trend} aria-label={`${trend} · ${row.domain}`}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-fg-3 hover:bg-accent-soft hover:text-accent-ink">
                  <ChartSpline className="size-4" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <div className="py-10 text-center text-xs text-fg-3">{zh ? '没有匹配的域名' : 'No matching domains'}</div>}
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-fg-3">
        <span>{zh ? `共 ${num(list.length)} 个域名` : `${num(list.length)} domains`}</span>
        {pages > 1 && <div className="flex items-center gap-2 tabular-nums">
          <button className="p-1 disabled:opacity-30" aria-label={zh ? '上一页' : 'Previous page'} disabled={!current} onClick={() => setPage(current - 1)}>
            <ChevronLeft className="size-4" />
          </button>
          {current + 1} / {pages}
          <button className="p-1 disabled:opacity-30" aria-label={zh ? '下一页' : 'Next page'} disabled={current + 1 === pages} onClick={() => setPage(current + 1)}>
            <ChevronRight className="size-4" />
          </button>
        </div>}
      </div>
      {item && <Detail {...props} item={item} close={() => setExpanded(undefined)} />}
    </Panel>
  )
}
