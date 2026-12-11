import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ExternalLink, Loader2, Lock, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { http } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button, Input } from '@/components/ui'
import { useConfirm } from '../kit'
import { fmt, type Tt } from './dict'

type MxStatus = 'ok' | 'other' | 'none' | 'unknown'
type Filter = 'all' | 'ok' | 'issue'

interface DomainRow {
  domain: string
  source: 'env' | 'admin' | 'sub'
  /** source 为 sub 时：提供这个域名的收信子服务器 */
  subName?: string
  accounts: number
}

interface MxResult {
  status: MxStatus
  records: string[]
}

// 同时检测的域名数：域名很多时不一次性发出几十个请求
const CHECK_CONCURRENCY = 4
// 域名超过这个数才显示搜索框
const SEARCH_THRESHOLD = 6

/** 邮箱域名：部署配置里的只读，后台可以添加 / 删除；每个域名检测 MX 是否接入了 Cloudflare 邮件路由 */
export function MailDomainsPanel({
  lang,
  tt,
  canSet,
  onChanged,
  listClassName = 'max-h-[46vh]',
}: {
  lang: Lang
  tt: Tt
  canSet: boolean
  onChanged: () => void
  /** 列表的最大高度：独立页面里可以更高 */
  listClassName?: string
}) {
  const { confirm, confirmElement } = useConfirm(lang)
  const [rows, setRows] = useState<DomainRow[] | null>(null)
  const [mx, setMx] = useState<Record<string, MxResult | 'loading'>>({})
  const [draft, setDraft] = useState('')
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState('')
  const [guideOpen, setGuideOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const checkRun = useRef(0)

  const checkOne = useCallback(async (domain: string) => {
    setMx((m) => ({ ...m, [domain]: 'loading' }))
    try {
      const result = await http.get<MxResult>('/setting/domainCheck', { domain })
      setMx((m) => ({ ...m, [domain]: result }))
    } catch {
      setMx((m) => ({ ...m, [domain]: { status: 'unknown', records: [] } }))
    }
  }, [])

  /** 按并发上限依次检测；再次调用时放弃上一轮还没开始的 */
  const checkMany = useCallback(
    async (domains: string[]) => {
      const run = ++checkRun.current
      setMx((m) => Object.fromEntries([...Object.entries(m), ...domains.map((d) => [d, 'loading' as const])]))
      const queue = [...domains]
      const worker = async () => {
        while (queue.length && run === checkRun.current) {
          await checkOne(queue.shift()!)
        }
      }
      await Promise.all(Array.from({ length: Math.min(CHECK_CONCURRENCY, queue.length) }, worker))
    },
    [checkOne]
  )

  const load = useCallback(async () => {
    try {
      const list = await http.get<DomainRow[]>('/setting/domainList')
      setRows(list)
      return list
    } catch (err) {
      toast.error((err as Error).message)
      setRows([])
      return []
    }
  }, [])

  useEffect(() => {
    void load().then((list) => checkMany(list.map((row) => row.domain)))
  }, [load, checkMany])

  const add = async () => {
    const domain = draft.trim()
    if (!domain || adding) return
    setAdding(true)
    try {
      const res = await http.post<{ domain: string; mx: MxResult }>('/setting/domainAdd', { domain })
      setDraft('')
      setMx((m) => ({ ...m, [res.domain]: res.mx }))
      if (res.mx.status === 'ok') toast.success(fmt(tt('domainAdded'), { domain: res.domain }))
      else toast.warning(fmt(tt('domainAddedWarn'), { domain: res.domain }))
      setQuery('')
      setFilter('all')
      await load()
      onChanged()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setAdding(false)
    }
  }

  const remove = async (row: DomainRow) => {
    const ok = await confirm({
      title: fmt(tt('deleteDomainConfirm'), { domain: row.domain }),
      description: fmt(tt('deleteDomainDesc'), { n: row.accounts }),
      confirmText: tt('delete'),
      danger: true,
    })
    if (!ok) return
    setBusy(row.domain)
    try {
      await http.delete('/setting/domainDelete', { domain: row.domain })
      toast.success(tt('domainDeleted'))
      await load()
      onChanged()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy('')
    }
  }

  const statusOf = (domain: string) => {
    const result = mx[domain]
    return !result || result === 'loading' ? 'loading' : result.status
  }

  const counts = useMemo(() => {
    const list = rows || []
    const ok = list.filter((row) => statusOf(row.domain) === 'ok').length
    const loading = list.filter((row) => statusOf(row.domain) === 'loading').length
    return { all: list.length, ok, issue: list.length - ok - loading }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, mx])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (rows || []).filter((row) => {
      if (q && !row.domain.includes(q)) return false
      const status = statusOf(row.domain)
      if (filter === 'ok') return status === 'ok'
      if (filter === 'issue') return status !== 'ok' && status !== 'loading'
      return true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, mx, query, filter])

  const statusCell = (domain: string) => {
    const result = mx[domain]
    if (!result || result === 'loading') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[12px] text-fg-3">
          <Loader2 className="h-3 w-3 animate-spin" />
          <span className="max-sm:sr-only">{tt('mxChecking')}</span>
        </span>
      )
    }
    const ok = result.status === 'ok'
    const short = { ok: tt('mxOkShort'), other: tt('mxOtherShort'), none: tt('mxNoneShort'), unknown: tt('mxUnknownShort') }[result.status]
    const full = { ok: tt('mxOk'), other: tt('mxOther'), none: tt('mxNone'), unknown: tt('mxUnknown') }[result.status]
    return (
      <span
        title={[full, ...result.records].join('\n')}
        className={cn('inline-flex items-center gap-1.5 text-[12px]', ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400')}
      >
        <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', ok ? 'bg-emerald-500' : 'bg-amber-500')} />
        {/* 小屏只留状态圆点，完整说明在 title 里 */}
        <span className="max-sm:sr-only">{short}</span>
      </span>
    )
  }

  const filters: Array<{ id: Filter; label: string; n: number }> = [
    { id: 'all', label: tt('filterAll'), n: counts.all },
    { id: 'ok', label: tt('filterOk'), n: counts.ok },
    { id: 'issue', label: tt('filterIssue'), n: counts.issue },
  ]

  return (
    <div className="space-y-3">
      {canSet && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void add()
          }}
        >
          <Input
            value={draft}
            placeholder="example.com"
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => setDraft(e.target.value)}
            className="flex-1 font-mono text-[13px]"
          />
          <Button type="submit" variant="primary" disabled={adding || !draft.trim()}>
            {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {tt('addDomain')}
          </Button>
        </form>
      )}

      {/* Cloudflare 配置指引：默认收起 */}
      <div className="rounded-xl border border-line bg-surface-2/50">
        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-[12.5px] font-medium text-fg-2 hover:text-fg cursor-pointer"
        >
          {tt('domainsHowTo')}
          <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 transition-transform', guideOpen && 'rotate-180')} />
        </button>
        {guideOpen && (
          <div className="border-t border-line px-3.5 py-2.5">
            <ol className="space-y-1.5">
              {[tt('domainsGuide1'), tt('domainsGuide2'), tt('domainsGuide3')].map((text, i) => (
                <li key={i} className="flex items-start gap-2 text-[12.5px] leading-snug text-fg-2">
                  <span className="mt-px flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[10.5px] font-semibold text-accent-ink">
                    {i + 1}
                  </span>
                  <span>{text}</span>
                </li>
              ))}
            </ol>
            <a
              href="https://dash.cloudflare.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-0.5 text-[12px] font-medium text-accent hover:underline"
            >
              {tt('openCloudflare')}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}
      </div>

      {/* 筛选与搜索 */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="seg-track">
          {filters.map((f) => (
            <button key={f.id} type="button" data-active={filter === f.id} onClick={() => setFilter(f.id)} className="seg-item">
              {f.label}
              <span className="tabular-nums opacity-60">{f.n}</span>
            </button>
          ))}
        </div>
        {(rows?.length ?? 0) > SEARCH_THRESHOLD && (
          <div className="relative min-w-36 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-3" />
            <Input
              value={query}
              placeholder={tt('domainsSearch')}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 pl-8 text-[12.5px]"
            />
          </div>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          disabled={!rows?.length}
          onClick={() => void checkMany((rows || []).map((row) => row.domain))}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {tt('recheckAll')}
        </Button>
      </div>

      {/* 域名列表：一行一个，域名多时在框内滚动 */}
      <div className={cn('overflow-y-auto rounded-xl border border-line', listClassName)}>
        {!rows ? (
          <div className="flex justify-center py-6 text-fg-3">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : visible.length === 0 ? (
          <div className="py-6 text-center text-[12.5px] text-fg-3">{tt('domainsEmpty')}</div>
        ) : (
          visible.map((row) => (
            <div
              key={row.domain}
              className="group grid grid-cols-[minmax(0,1fr)_auto_3.5rem] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto_4.5rem_3.5rem] border-b border-line px-3 py-2 last:border-b-0 hover:bg-surface-2/50"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-mono text-[13px] text-fg">{row.domain}</span>
                <span
                  title={
                    row.source === 'env'
                      ? tt('envLockedHint')
                      : row.source === 'sub'
                        ? fmt(tt('subLockedHint'), { name: row.subName || '' })
                        : undefined
                  }
                  className={cn(
                    'inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-px text-[10.5px] font-medium',
                    row.source === 'env' && 'bg-surface-3 text-fg-3',
                    row.source === 'admin' && 'bg-accent-soft text-accent-ink',
                    row.source === 'sub' && 'bg-violet-500/12 text-violet-600 dark:text-violet-300'
                  )}
                >
                  {row.source !== 'admin' && <Lock className="h-2.5 w-2.5" />}
                  {row.source === 'env' ? tt('sourceEnvShort') : row.source === 'sub' ? tt('sourceSubShort') : tt('sourceAdminShort')}
                </span>
              </div>
              {statusCell(row.domain)}
              <span className="hidden text-right text-[12px] tabular-nums text-fg-3 sm:block">{fmt(tt('domainAccounts'), { n: row.accounts })}</span>
              <div className="flex items-center justify-end gap-0.5">
                <button
                  type="button"
                  title={tt('recheck')}
                  onClick={() => void checkOne(row.domain)}
                  className="rounded-md p-1.5 text-fg-3 transition hover:bg-surface-3 hover:text-fg sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
                {row.source === 'admin' && canSet && (
                  <button
                    type="button"
                    title={tt('delete')}
                    disabled={busy === row.domain}
                    onClick={() => void remove(row)}
                    className="rounded-md p-1.5 text-fg-3 transition hover:bg-red-500/10 hover:text-red-500 cursor-pointer disabled:opacity-50"
                  >
                    {busy === row.domain ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <p className="text-[12px] text-fg-3">{tt('domainsSendHint')}</p>
      {confirmElement}
    </div>
  )
}
