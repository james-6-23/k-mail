import { useEffect, useRef, useState } from 'react'
import dayjs from 'dayjs'
import { Check, Copy, Link2, Loader2, Minus, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { toastCopied } from '@/lib/toast'
import { api, type AccountItem, type MailShareLink } from '@/lib/api'
import { getText, type Lang } from '@/lib/i18n'
import { cn, copyToClipboard } from '@/lib/utils'
import { Button, Modal } from '@/components/ui'

const MIN_HOURS = 1
const MAX_HOURS = 168
const HOUR_PRESETS = [1, 24, 72, 168]

const clampHours = (n: number) => Math.min(MAX_HOURS, Math.max(MIN_HOURS, Math.round(n) || MIN_HOURS))
const formatTime = (ms: number) => dayjs(ms).format('YYYY-MM-DD HH:mm')

export function ShareInboxModal({
  open,
  onOpenChange,
  account,
  lang,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  account: AccountItem | null
  lang: Lang
}) {
  const t = (k: Parameters<typeof getText>[1]) => getText(lang, k)
  const [hours, setHours] = useState(1)
  const [hoursDraft, setHoursDraft] = useState('1')
  const [links, setLinks] = useState<MailShareLink[]>([])
  const [loading, setLoading] = useState(false)
  const [creating, setCreating] = useState(false)
  const [link, setLink] = useState('')
  const [createdId, setCreatedId] = useState('')
  const [copied, setCopied] = useState(false)
  const [confirmId, setConfirmId] = useState('')
  const [revokingId, setRevokingId] = useState('')
  // 弹窗关闭或切换邮箱后，丢弃旧请求的结果
  const generation = useRef(0)

  const accountId = account?.accountId

  useEffect(() => {
    generation.current++
    setLink('')
    setCreatedId('')
    setCopied(false)
    setConfirmId('')
    setLinks([])
    if (!open || !accountId) return

    setHours(1)
    setHoursDraft('1')
    setLoading(true)
    const run = generation.current
    api
      .listMailShares(accountId)
      .then((list) => {
        if (run === generation.current) setLinks(list)
      })
      .catch((err: any) => {
        if (run === generation.current) toast.error(err?.message || 'Failed')
      })
      .finally(() => {
        if (run === generation.current) setLoading(false)
      })
  }, [open, accountId])

  const applyHours = (n: number) => {
    const next = clampHours(n)
    setHours(next)
    setHoursDraft(String(next))
  }

  const handleCreate = async () => {
    if (!accountId || creating) return
    setCreating(true)
    const run = generation.current
    try {
      const data = await api.createMailShare(accountId, hours)
      if (run !== generation.current) return
      const url = `${window.location.origin}/share#${data.token}`
      setLink(url)
      setCreatedId(data.shareId)
      setLinks((prev) => [
        { shareId: data.shareId, createdAt: data.createdAt, expiresAt: data.expiresAt },
        ...prev,
      ])
      const ok = await copyToClipboard(url)
      setCopied(ok)
      toast.success(ok ? `${t('shareCreated')} · ${t('copied')}` : t('shareCreated'))
    } catch (err: any) {
      toast.error(err?.message || 'Failed')
    } finally {
      setCreating(false)
    }
  }

  const handleCopy = async () => {
    if (!link) return
    const ok = await copyToClipboard(link)
    if (ok) {
      setCopied(true)
      toastCopied(t('copied'))
    }
  }

  const handleRevoke = async (shareId: string) => {
    if (confirmId !== shareId) {
      setConfirmId(shareId)
      return
    }
    setRevokingId(shareId)
    try {
      await api.revokeMailShare(shareId)
      setLinks((prev) => prev.filter((item) => item.shareId !== shareId))
      if (createdId === shareId) {
        setLink('')
        setCreatedId('')
      }
      toast.success(t('shareRevoked'))
    } catch (err: any) {
      toast.error(err?.message || 'Failed')
    } finally {
      setRevokingId('')
      setConfirmId('')
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t('shareInbox')}
      icon={<Link2 className="h-5 w-5" />}
      maxWidth="max-w-[480px]"
    >
      <div className="space-y-4">
        <div>
          <div className="break-all font-mono text-[14px] font-semibold text-fg">{account?.email}</div>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg-3">{t('shareInboxDesc')}</p>
          {account?.expireTime && (
            <p className="mt-1 text-[12px] leading-relaxed text-amber-600 dark:text-amber-400">
              {t('shareTempNote')}
            </p>
          )}
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="share-hours" className="text-[13px] font-medium text-fg-2">
              {t('shareHours')}
            </label>
            <div className="flex h-9 items-stretch overflow-hidden rounded-xl border border-line-strong bg-surface focus-within:border-accent focus-within:ring-3 focus-within:ring-accent/15">
              <button
                type="button"
                onClick={() => applyHours(hours - 1)}
                disabled={hours <= MIN_HOURS}
                className="flex w-8 items-center justify-center text-fg-3 transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-40 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                id="share-hours"
                inputMode="numeric"
                value={hoursDraft}
                onChange={(e) => setHoursDraft(e.target.value.replace(/\D/g, '').slice(0, 3))}
                onBlur={() => applyHours(Number(hoursDraft))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') applyHours(Number(hoursDraft))
                }}
                className="w-12 border-x border-line bg-transparent text-center font-mono text-sm tabular-nums text-fg focus:outline-none"
              />
              <button
                type="button"
                onClick={() => applyHours(hours + 1)}
                disabled={hours >= MAX_HOURS}
                className="flex w-8 items-center justify-center text-fg-3 transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <Button
              variant="primary"
              onClick={handleCreate}
              disabled={creating || loading || !accountId}
              className="ml-auto"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
              <span>{t('shareCreate')}</span>
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {HOUR_PRESETS.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => applyHours(h)}
                className={cn(
                  'h-7 rounded-lg border px-2.5 text-[12px] font-medium transition-colors cursor-pointer',
                  hours === h
                    ? 'border-accent bg-accent-soft text-accent-ink'
                    : 'border-line bg-surface text-fg-2 hover:border-fg-3/50 hover:text-fg'
                )}
              >
                {h % 24 === 0 ? `${h / 24}${lang === 'zh' ? ' 天' : 'd'}` : `${h}${lang === 'zh' ? ' 小时' : 'h'}`}
              </button>
            ))}
          </div>
        </div>

        {link && (
          <div className="rounded-xl border border-accent/25 bg-accent-soft/60 p-3">
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={link}
                aria-label={t('shareLink')}
                onFocus={(e) => e.currentTarget.select()}
                className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 font-mono text-[12px] text-fg focus:outline-none"
              />
              <Button variant="secondary" size="sm" onClick={handleCopy} className="h-9 shrink-0 rounded-lg">
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? t('copied') : t('copyLink')}</span>
              </Button>
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-fg-3">{t('shareKeepLink')}</p>
          </div>
        )}

        <div className="border-t border-line pt-3">
          <div className="mb-2 flex items-center justify-between text-[13px]">
            <span className="font-medium text-fg">{t('shareActiveLinks')}</span>
            <span className="font-mono tabular-nums text-fg-3">{links.length}</span>
          </div>
          {loading ? (
            <div className="flex justify-center py-4">
              <Loader2 className="h-4 w-4 animate-spin text-fg-3" />
            </div>
          ) : links.length === 0 ? (
            <div className="py-2 text-[12.5px] text-fg-3">{t('shareNoLinks')}</div>
          ) : (
            <div className="max-h-56 space-y-1.5 overflow-y-auto">
              {links.map((item) => (
                <div
                  key={item.shareId}
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-xl border px-3 py-2',
                    item.shareId === createdId ? 'border-accent/30 bg-accent-soft/40' : 'border-line bg-surface-2/40'
                  )}
                >
                  <div className="min-w-0 text-[12px] leading-5">
                    <div className="text-fg">
                      <span className="text-fg-3">{t('shareExpiresAt')} </span>
                      <span className="font-mono tabular-nums">{formatTime(item.expiresAt)}</span>
                    </div>
                    <div className="text-fg-3">
                      {t('shareCreatedAt')} <span className="font-mono tabular-nums">{formatTime(item.createdAt)}</span>
                    </div>
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => handleRevoke(item.shareId)}
                    onBlur={() => setConfirmId((prev) => (prev === item.shareId ? '' : prev))}
                    disabled={revokingId === item.shareId}
                    className="shrink-0"
                  >
                    {revokingId === item.shareId && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{confirmId === item.shareId ? t('shareRevokeConfirm') : t('shareRevoke')}</span>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
