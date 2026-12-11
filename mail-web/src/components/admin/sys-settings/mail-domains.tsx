import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, CircleAlert, ExternalLink, Loader2, Lock, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { http } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button, Input } from '@/components/ui'
import { Badge, IconAction, useConfirm } from '../kit'
import { fmt, type Tt } from './dict'

type MxStatus = 'ok' | 'other' | 'none' | 'unknown'

interface DomainRow {
  domain: string
  source: 'env' | 'admin'
  accounts: number
}

interface MxResult {
  status: MxStatus
  records: string[]
}

/** 邮箱域名：部署配置里的只读，后台可以添加 / 删除；每个域名检测 MX 是否接入了 Cloudflare 邮件路由 */
export function MailDomainsPanel({
  lang,
  tt,
  canSet,
  onChanged,
}: {
  lang: Lang
  tt: Tt
  canSet: boolean
  onChanged: () => void
}) {
  const { confirm, confirmElement } = useConfirm(lang)
  const [rows, setRows] = useState<DomainRow[] | null>(null)
  const [mx, setMx] = useState<Record<string, MxResult | 'loading'>>({})
  const [draft, setDraft] = useState('')
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState('')

  const check = useCallback(async (domain: string) => {
    setMx((m) => ({ ...m, [domain]: 'loading' }))
    try {
      const result = await http.get<MxResult>('/setting/domainCheck', { domain })
      setMx((m) => ({ ...m, [domain]: result }))
    } catch {
      setMx((m) => ({ ...m, [domain]: { status: 'unknown', records: [] } }))
    }
  }, [])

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
    void load().then((list) => list.forEach((row) => void check(row.domain)))
  }, [load, check])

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

  const mxBadge = (domain: string) => {
    const result = mx[domain]
    if (!result || result === 'loading') {
      return (
        <span className="inline-flex items-center gap-1 text-[11.5px] text-fg-3">
          <Loader2 className="h-3 w-3 animate-spin" />
          {tt('mxChecking')}
        </span>
      )
    }
    const ok = result.status === 'ok'
    const label = { ok: tt('mxOk'), other: tt('mxOther'), none: tt('mxNone'), unknown: tt('mxUnknown') }[result.status]
    return (
      <span
        title={result.records.join('\n') || undefined}
        className={cn(
          'inline-flex items-center gap-1 text-[11.5px]',
          ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
        )}
      >
        {ok ? <CheckCircle2 className="h-3 w-3" /> : <CircleAlert className="h-3 w-3" />}
        {label}
      </span>
    )
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line bg-surface-2/60 px-3.5 py-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-fg">{tt('domainsGuideTitle')}</span>
          <a
            href="https://dash.cloudflare.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-0.5 text-[12px] font-medium text-accent hover:underline"
          >
            {tt('openCloudflare')}
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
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
      </div>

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

      <div className="overflow-hidden rounded-xl border border-line">
        {!rows ? (
          <div className="flex justify-center py-6 text-fg-3">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          rows.map((row) => (
            <div key={row.domain} className="flex items-center gap-3 border-b border-line px-3.5 py-2.5 last:border-b-0">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate font-mono text-[13px] text-fg">{row.domain}</span>
                  <Badge tone={row.source === 'env' ? 'gray' : 'blue'}>
                    {row.source === 'env' && <Lock className="h-2.5 w-2.5" />}
                    {row.source === 'env' ? tt('sourceEnv') : tt('sourceAdmin')}
                  </Badge>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  {mxBadge(row.domain)}
                  <span className="text-[11.5px] text-fg-3">{fmt(tt('domainAccounts'), { n: row.accounts })}</span>
                </div>
              </div>
              <IconAction title={tt('recheck')} onClick={() => void check(row.domain)}>
                <RefreshCw className="h-3.5 w-3.5" />
              </IconAction>
              {row.source === 'admin' ? (
                canSet && (
                  <IconAction title={tt('delete')} onClick={() => void remove(row)} disabled={busy === row.domain}>
                    {busy === row.domain ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  </IconAction>
                )
              ) : (
                <span title={tt('envLockedHint')} className="flex h-8 w-8 items-center justify-center text-fg-3/60">
                  <Lock className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
          ))
        )}
      </div>

      <p className="text-[12px] text-fg-3">{tt('domainsSendHint')}</p>
      {confirmElement}
    </div>
  )
}
