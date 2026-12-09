import React, { useEffect, useRef, useState } from 'react'
import {
  AtSign,
  Clock,
  Dices,
  Infinity as InfinityIcon,
  Loader2,
  PenSquare,
  Send,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, type AccountItem } from '@/lib/api'
import { getText, type Lang } from '@/lib/i18n'
import type { ThemeMode } from '@/lib/theme'
import { cn, TTL_PRESETS } from '@/lib/utils'
import { Button, Kbd, Modal, Select } from '@/components/ui'
import { useTurnstileGate } from '@/components/auth/useTurnstileGate'
import type { AddMailboxVerify } from '@/components/auth/useAddMailboxVerify'
import { authText } from '@/components/auth/texts'
import { isEmail } from '@/components/auth/verify'

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <label className="mb-2 block text-[13px] font-medium text-fg-2">{children}</label>
}

function ChoiceChip({
  active,
  onClick,
  children,
  className,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-xl border text-[13px] font-medium transition-all duration-150 cursor-pointer active:scale-[0.98]',
        active
          ? 'border-accent bg-accent-soft text-accent-ink'
          : 'border-line-strong bg-surface text-fg-2 hover:border-fg-3/50 hover:text-fg',
        className
      )}
    >
      {children}
    </button>
  )
}

export function CreateMailboxModal({
  open,
  onOpenChange,
  domains,
  lang,
  onCreated,
  minEmailPrefix,
  verify,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  domains: string[]
  lang: Lang
  onCreated: (acc: AccountItem) => void
  minEmailPrefix?: number
  verify?: Pick<AddMailboxVerify, 'required' | 'siteKey' | 'setOpen'>
}) {
  const t = (k: Parameters<typeof getText>[1]) => getText(lang, k)
  const list = domains.length ? domains : ['@example.com']
  const [prefix, setPrefix] = useState('')
  const [selectedDomain, setSelectedDomain] = useState(list[0])
  const [ttlMinutes, setTtlMinutes] = useState<number>(1440)
  const [loading, setLoading] = useState(false)

  const domain = list.includes(selectedDomain) ? selectedDomain : list[0]
  const cleanPrefix = prefix.trim()

  function fillRandom() {
    const words = ['nova', 'mint', 'echo', 'jade', 'swift', 'crisp', 'pulse', 'cloud', 'aero', 'spark']
    const w = words[Math.floor(Math.random() * words.length)]
    const num = Math.floor(1000 + Math.random() * 9000)
    setPrefix(`${w}-${num}`)
  }

  const submitRef = useRef<() => void>(() => {})
  const gate = useTurnstileGate({
    siteKey: verify?.siteKey,
    lang,
    onVerified: () => submitRef.current(),
  })
  const { clear: clearGate } = gate

  useEffect(() => {
    if (!open) clearGate()
  }, [open, clearGate])

  async function submit() {
    if (!cleanPrefix || loading) return
    if (minEmailPrefix && cleanPrefix.length < minEmailPrefix) {
      toast.error(authText(lang, 'minEmailPrefix', { n: minEmailPrefix }))
      return
    }
    const email = `${cleanPrefix}${domain}`
    if (!isEmail(email)) {
      toast.error(authText(lang, 'notEmail'))
      return
    }
    if (gate.block(!!verify?.required)) return

    const token = gate.token()
    setLoading(true)
    try {
      const acc = await api.addAccount(email, ttlMinutes, token || undefined)
      verify?.setOpen(!!acc.addVerifyOpen)
      gate.clear()
      toast.success(`${t('createdSuccess')}: ${acc.email}`)
      setPrefix('')
      onCreated(acc)
      onOpenChange(false)
    } catch (err: any) {
      toast.error(err?.message || 'Failed')
      const code = typeof err?.code === 'number' ? err.code : undefined
      if (code === 400) verify?.setOpen(true)
      gate.fail(code, !!token)
    } finally {
      setLoading(false)
    }
  }
  submitRef.current = submit

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    void submit()
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t('createMailboxTitle')}
      description={t('createMailboxDesc')}
      icon={<AtSign className="h-5 w-5" />}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <FieldLabel>{t('mailboxAddress')}</FieldLabel>
          <div className="flex gap-2">
            {/* 前缀 + 域名组合输入：域名较多时下拉内可搜索 */}
            <div className="flex h-10 min-w-0 flex-1 items-stretch rounded-xl border border-line-strong bg-surface transition-[border-color,box-shadow] focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/12">
              <input
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder={lang === 'zh' ? '例如 nova-2048' : 'e.g. nova-2048'}
                autoFocus
                className="min-w-0 flex-1 rounded-l-xl bg-transparent px-3.5 text-sm text-fg placeholder:text-fg-3 focus:outline-none"
              />
              {list.length > 1 ? (
                <Select
                  value={domain}
                  onChange={setSelectedDomain}
                  options={list.map((d) => ({ value: d, label: d }))}
                  label={t('selectDomain')}
                  searchPlaceholder={t('searchDomain')}
                  align="end"
                  className="h-full max-w-[55%] shrink-0 rounded-l-none rounded-r-xl border-0 border-l border-line bg-surface-2 hover:bg-surface-3 focus-visible:border-line focus-visible:ring-0 data-[state=open]:border-line data-[state=open]:bg-surface-3 data-[state=open]:ring-0"
                />
              ) : (
                <span className="flex shrink-0 items-center rounded-r-xl border-l border-line bg-surface-2 px-3 text-[13px] text-fg-2">
                  {domain}
                </span>
              )}
            </div>
            <Button variant="secondary" onClick={fillRandom} title={t('randomMailbox')} className="h-10 shrink-0 rounded-xl px-3">
              <Dices className="h-4 w-4" />
            </Button>
          </div>
          <div className="mt-2 truncate rounded-xl bg-surface-2 px-3.5 py-2.5 text-[13px]">
            <span className={cn('font-medium', cleanPrefix ? 'text-fg' : 'text-fg-3')}>
              {cleanPrefix || 'your-name'}
            </span>
            <span className="text-accent">{domain}</span>
          </div>
        </div>

        <div>
          <FieldLabel>{t('ttlLabel')}</FieldLabel>
          <div className="grid grid-cols-5 gap-2">
            {TTL_PRESETS.map((p) => (
              <ChoiceChip
                key={p.minutes}
                active={ttlMinutes === p.minutes}
                onClick={() => setTtlMinutes(p.minutes)}
                className="h-14 flex-col gap-1 px-1 text-xs"
              >
                {p.minutes === 0 ? <InfinityIcon className="h-4 w-4" /> : <Clock className="h-3.5 w-3.5" />}
                <span className="truncate">{lang === 'zh' ? p.zh : p.en}</span>
              </ChoiceChip>
            ))}
          </div>
        </div>

        {gate.widget}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={loading || !cleanPrefix}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <span>{t('create')}</span>
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function ComposeModal({
  open,
  onOpenChange,
  fromAccount,
  lang,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  fromAccount: AccountItem | null
  lang: Lang
}) {
  const t = (k: Parameters<typeof getText>[1]) => getText(lang, k)
  const [to, setTo] = useState('')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)

  async function submitSend() {
    if (!fromAccount || !to.trim() || sending) return
    setSending(true)
    try {
      const recipients = to
        .split(/[,;\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      await api.sendEmail({
        accountId: fromAccount.accountId,
        name: fromAccount.name,
        receiveEmail: recipients,
        subject: subject.trim() || t('noSubject'),
        text: body,
        content: `<div style="white-space:pre-wrap;font-family:sans-serif">${body.replace(/</g, '&lt;')}</div>`,
      })
      toast.success(t('sentSuccess'))
      setTo('')
      setSubject('')
      setBody('')
      onOpenChange(false)
    } catch (err: any) {
      toast.error(err?.message || 'Send failed')
    } finally {
      setSending(false)
    }
  }

  function handleSend(e: React.FormEvent) {
    e.preventDefault()
    void submitSend()
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      void submitSend()
    }
  }

  const lineField =
    'flex items-center gap-3 border-b border-line px-1 py-2.5 transition-colors focus-within:border-accent'

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t('sendTitle')}
      icon={<PenSquare className="h-5 w-5" />}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSend}>
        {fromAccount && (
          <div className={lineField}>
            <span className="w-14 shrink-0 text-[13px] text-fg-3">{t('from')}</span>
            <span className="truncate text-sm text-fg">{fromAccount.email}</span>
          </div>
        )}
        <div className={lineField}>
          <span className="w-14 shrink-0 text-[13px] text-fg-3">{t('to')}</span>
          <input
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder={t('recipientEmail')}
            className="min-w-0 flex-1 bg-transparent text-sm text-fg placeholder:text-fg-3 focus:outline-none"
            autoFocus
          />
        </div>
        <div className={lineField}>
          <span className="w-14 shrink-0 text-[13px] text-fg-3">{t('subject')}</span>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-sm text-fg placeholder:text-fg-3 focus:outline-none"
          />
        </div>

        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t('bodyPlaceholder')}
          rows={9}
          className="mt-3 w-full resize-none bg-transparent px-1 text-sm leading-relaxed text-fg placeholder:text-fg-3 focus:outline-none"
        />

        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs text-fg-3">
            <Kbd>⌘</Kbd>
            <Kbd>↵</Kbd>
            <span>{t('send')}</span>
          </span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={sending || !to.trim()} className="px-5">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{sending ? t('sending') : t('send')}</span>
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

export function ThemePreviewMini({ variant }: { variant: ThemeMode }) {
  const pane = (dark: boolean) => (
    <div className={cn('flex h-full w-full gap-1 p-1.5', dark ? 'bg-[#0f1115]' : 'bg-[#f4f6fa]')}>
      <div className="flex w-4 shrink-0 flex-col gap-1 pt-0.5">
        <div className="h-1.5 w-full rounded-full bg-blue-500/80" />
        <div className={cn('h-1 w-full rounded-full', dark ? 'bg-white/15' : 'bg-slate-300')} />
        <div className={cn('h-1 w-2/3 rounded-full', dark ? 'bg-white/10' : 'bg-slate-200')} />
      </div>
      <div
        className={cn(
          'flex flex-1 flex-col gap-1 rounded-[5px] p-1.5',
          dark ? 'bg-[#16181d]' : 'bg-white shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
        )}
      >
        <div className="flex items-center gap-1">
          <div className="h-1.5 w-1.5 rounded-full bg-blue-500" />
          <div className={cn('h-1.5 w-8 rounded-full', dark ? 'bg-white/30' : 'bg-slate-700/70')} />
        </div>
        <div className={cn('h-1 w-full rounded-full', dark ? 'bg-white/12' : 'bg-slate-200')} />
        <div className={cn('h-1 w-3/5 rounded-full', dark ? 'bg-white/10' : 'bg-slate-200/80')} />
      </div>
    </div>
  )

  return (
    <div className="relative h-16 w-full overflow-hidden rounded-xl border border-line">
      {variant === 'system' ? (
        <div className="flex h-full">
          <div className="h-full w-1/2 overflow-hidden">{pane(false)}</div>
          <div className="h-full w-1/2 overflow-hidden">{pane(true)}</div>
        </div>
      ) : (
        pane(variant === 'dark')
      )}
    </div>
  )
}
