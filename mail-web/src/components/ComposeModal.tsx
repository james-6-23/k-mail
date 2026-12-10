import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Clock, Loader2, PenSquare, Plus, Search, Send, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { api, type AccountItem } from '@/lib/api'
import { getText, type Lang } from '@/lib/i18n'
import { deleteDrafts, isDraftEmpty, newDraftId, saveDraft, type MailDraft } from '@/lib/drafts'
import {
  cn,
  formatClockTime,
  formatRemainingTime,
  getMailboxMonogram,
  getMailboxSquircleTone,
  isExpired,
} from '@/lib/utils'
import { Button, Modal } from '@/components/ui'
import { isEmail } from '@/components/auth/verify'

const MAX_RECIPIENTS = 50

type T = (k: Parameters<typeof getText>[1]) => string

function splitAddress(address: string) {
  const at = address.indexOf('@')
  return at === -1 ? { local: address, domain: '' } : { local: address.slice(0, at), domain: address.slice(at) }
}

function matchAccounts(accounts: AccountItem[], query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return accounts
  return accounts.filter((a) => a.email.toLowerCase().includes(q) || (a.name || '').toLowerCase().includes(q))
}

/** 下拉里的一行邮箱：头像 + 地址（命中部分高亮）+ 主号 / 剩余时间标记 */
function MailboxOption({
  account,
  query,
  active,
  selected,
  primary,
  lang,
  t,
  id,
  onPick,
  onHover,
}: {
  account: AccountItem
  query: string
  active: boolean
  selected: boolean
  primary: boolean
  lang: Lang
  t: T
  id: string
  onPick: () => void
  onHover: () => void
}) {
  const { local, domain } = splitAddress(account.email)
  const expired = isExpired(account.expireTime)
  const q = query.trim().toLowerCase()
  const hit = q ? account.email.toLowerCase().indexOf(q) : -1

  const renderAddress = () => {
    if (hit < 0) {
      return (
        <>
          <span className="text-fg">{local}</span>
          <span className="text-fg-3">{domain}</span>
        </>
      )
    }
    const before = account.email.slice(0, hit)
    const match = account.email.slice(hit, hit + q.length)
    const after = account.email.slice(hit + q.length)
    return (
      <span className="text-fg-2">
        {before}
        <mark className="rounded-sm bg-accent/20 px-px text-accent-ink">{match}</mark>
        {after}
      </span>
    )
  }

  return (
    <div
      id={id}
      role="option"
      aria-selected={selected}
      aria-disabled={expired}
      onMouseDown={(e) => e.preventDefault()}
      onMouseEnter={onHover}
      onClick={() => !expired && onPick()}
      className={cn(
        'flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors',
        active && 'bg-surface-3/80',
        expired && 'cursor-not-allowed opacity-50'
      )}
    >
      <span
        className={cn(
          'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold',
          getMailboxSquircleTone(account.email)
        )}
      >
        {getMailboxMonogram(local)}
      </span>
      <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]">{renderAddress()}</span>
      {primary && (
        <span className="shrink-0 rounded-full bg-accent/12 px-1.5 text-[10px] font-semibold leading-4 text-accent">
          {t('composePrimary')}
        </span>
      )}
      {account.expireTime && (
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-0.5 font-mono text-[10.5px] tabular-nums',
            expired ? 'text-red-500' : 'text-fg-3'
          )}
        >
          <Clock className="h-2.5 w-2.5" />
          {expired ? t('composeExpired') : formatRemainingTime(account.expireTime, lang)}
        </span>
      )}
      {selected && <Check className="h-3.5 w-3.5 shrink-0 text-accent" />}
    </div>
  )
}

function OptionsPanel({ children, listId }: { children: React.ReactNode; listId: string }) {
  return (
    <motion.div
      id={listId}
      role="listbox"
      initial={{ opacity: 0, y: -4, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.98 }}
      transition={{ duration: 0.12 }}
      className="rc-frosted-popover absolute inset-x-2 top-full z-30 mt-1 max-h-64 overflow-y-auto overscroll-contain rounded-2xl p-1.5"
    >
      {children}
    </motion.div>
  )
}

/** 发件人：可输入筛选的邮箱选择器，也可点右侧箭头直接展开列表 */
function SenderCombobox({
  accounts,
  value,
  onChange,
  primaryEmail,
  lang,
  t,
}: {
  accounts: AccountItem[]
  value: AccountItem | null
  onChange: (account: AccountItem) => void
  primaryEmail?: string
  lang: Lang
  t: T
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [typing, setTyping] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()

  // 刚聚焦时展示全部邮箱；开始输入后才按关键字筛选
  const filtered = useMemo(() => matchAccounts(accounts, typing ? query : ''), [accounts, query, typing])

  useEffect(() => {
    if (!open) return
    const index = filtered.findIndex((a) => a.accountId === value?.accountId)
    setActive(index >= 0 ? index : 0)
  }, [open, filtered, value?.accountId])

  const openList = () => {
    setQuery(value?.email || '')
    setTyping(false)
    setOpen(true)
  }

  const close = () => {
    setOpen(false)
    setTyping(false)
    setQuery('')
  }

  const pick = (account: AccountItem) => {
    if (isExpired(account.expireTime)) return
    onChange(account)
    close()
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return openList()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => (filtered.length ? (i + step + filtered.length) % filtered.length : 0))
    } else if (e.key === 'Enter') {
      if (!open) return
      e.preventDefault()
      const target = filtered[active]
      if (target) pick(target)
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      e.stopPropagation()
      close()
    }
  }

  const { local, domain } = splitAddress(value?.email || '')

  return (
    <div className="relative flex min-w-0 flex-1 items-center">
      {value && !open && (
        <span
          className={cn(
            'mr-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[9.5px] font-bold',
            getMailboxSquircleTone(value.email)
          )}
        >
          {getMailboxMonogram(local)}
        </span>
      )}
      <div className="relative min-w-0 flex-1">
        <input
          ref={inputRef}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && filtered[active] ? `${listId}-${filtered[active].accountId}` : undefined}
          value={open ? query : ''}
          onChange={(e) => {
            setQuery(e.target.value)
            setTyping(true)
            setOpen(true)
          }}
          onFocus={(e) => {
            openList()
            requestAnimationFrame(() => e.target.select())
          }}
          onBlur={close}
          onKeyDown={onKeyDown}
          placeholder={open ? t('composeFromPlaceholder') : value ? '' : t('composeFromPlaceholder')}
          autoComplete="off"
          spellCheck={false}
          className="h-11 w-full bg-transparent font-mono text-[13px] text-fg placeholder:font-sans placeholder:text-fg-3 focus:outline-none"
        />
        {/* 未聚焦时用富文本展示当前发件人，聚焦后切换为可编辑文字 */}
        {!open && value && (
          <span className="pointer-events-none absolute inset-y-0 left-0 right-0 flex items-center truncate font-mono text-[13px]">
            <span className="text-fg">{local}</span>
            <span className="text-fg-3">{domain}</span>
          </span>
        )}
      </div>
      <button
        type="button"
        tabIndex={-1}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if (open) close()
          else inputRef.current?.focus()
        }}
        className="ml-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-2 hover:text-fg cursor-pointer"
      >
        <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
      </button>

      <AnimatePresence>
        {open && (
          <OptionsPanel listId={listId}>
            <div className="flex items-center gap-1.5 px-2.5 pb-1 pt-1 text-[10.5px] font-semibold uppercase tracking-wider text-fg-3">
              <Search className="h-3 w-3" />
              {t('composeMyMailboxes')}
              <span className="font-mono font-medium normal-case">{filtered.length}</span>
            </div>
            {filtered.length === 0 ? (
              <div className="px-2.5 py-3 text-center text-[12px] text-fg-3">{t('composeNoMatch')}</div>
            ) : (
              filtered.map((a, i) => (
                <MailboxOption
                  key={a.accountId}
                  id={`${listId}-${a.accountId}`}
                  account={a}
                  query={typing ? query : ''}
                  active={i === active}
                  selected={a.accountId === value?.accountId}
                  primary={a.email === primaryEmail}
                  lang={lang}
                  t={t}
                  onHover={() => setActive(i)}
                  onPick={() => pick(a)}
                />
              ))
            )}
          </OptionsPanel>
        )}
      </AnimatePresence>
    </div>
  )
}

/** 收件人：输入即出联想，回车 / 逗号 / 空格生成标签，支持粘贴多个地址 */
function RecipientInput({
  value,
  onChange,
  accounts,
  exclude,
  primaryEmail,
  lang,
  t,
  autoFocus,
}: {
  value: string[]
  onChange: (next: string[]) => void
  accounts: AccountItem[]
  exclude?: string
  primaryEmail?: string
  lang: Lang
  t: T
  autoFocus?: boolean
}) {
  const [draft, setDraft] = useState('')
  const [focused, setFocused] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()

  const added = useMemo(() => new Set(value.map((v) => v.toLowerCase())), [value])
  const suggestions = useMemo(() => {
    if (!draft.trim()) return []
    return matchAccounts(accounts, draft)
      .filter((a) => !added.has(a.email.toLowerCase()) && a.email !== exclude)
      .slice(0, 8)
  }, [accounts, draft, added, exclude])

  const typed = draft.trim().replace(/[,;]+$/, '')
  const showTyped = Boolean(typed) && !suggestions.some((a) => a.email.toLowerCase() === typed.toLowerCase())
  // 输入已经是完整地址时「添加」排第一；否则先给联想到的邮箱，回车不会误加半截地址
  const typedOption = showTyped ? [{ kind: 'typed' as const, email: typed }] : []
  const accountOptions = suggestions.map((a) => ({ kind: 'account' as const, email: a.email, account: a }))
  const options = isEmail(typed) ? [...typedOption, ...accountOptions] : [...accountOptions, ...typedOption]
  const open = focused && options.length > 0

  useEffect(() => setActive(0), [draft])

  const commit = (raw: string) => {
    const parts = raw
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (!parts.length) return
    const next = [...value]
    for (const p of parts) {
      if (next.length >= MAX_RECIPIENTS) {
        toast.error(t('composeRecipientLimit'))
        break
      }
      if (!next.some((v) => v.toLowerCase() === p.toLowerCase())) next.push(p)
    }
    onChange(next)
    setDraft('')
  }

  const remove = (email: string) => onChange(value.filter((v) => v !== email))

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => (i + step + options.length) % options.length)
      return
    }
    if (e.key === 'Enter' || e.key === ',' || e.key === ';' || (e.key === ' ' && draft.trim()) || (e.key === 'Tab' && draft.trim())) {
      if (!draft.trim()) return
      e.preventDefault()
      const option = open ? options[active] : null
      commit(option ? option.email : draft)
      return
    }
    if (e.key === 'Backspace' && !draft && value.length) {
      e.preventDefault()
      onChange(value.slice(0, -1))
    }
    if (e.key === 'Escape' && draft) {
      e.preventDefault()
      e.stopPropagation()
      setDraft('')
    }
  }

  return (
    <div className="relative min-w-0 flex-1" onClick={() => inputRef.current?.focus()}>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 py-2">
        <AnimatePresence initial={false}>
          {value.map((email) => {
            const valid = isEmail(email)
            const { local, domain } = splitAddress(email)
            return (
              <motion.span
                key={email}
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.12 }}
                title={valid ? email : t('composeInvalidRecipient')}
                className={cn(
                  'inline-flex h-7 max-w-full items-center gap-1.5 rounded-lg border pl-1 pr-1 font-mono text-[12px]',
                  valid
                    ? 'border-accent/25 bg-accent-soft text-accent-ink'
                    : 'border-red-500/35 bg-red-500/10 text-red-600 dark:text-red-400'
                )}
              >
                <span
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[8.5px] font-bold',
                    valid ? getMailboxSquircleTone(email) : 'bg-red-500/15'
                  )}
                >
                  {valid ? getMailboxMonogram(local) : '!'}
                </span>
                <span className="truncate">
                  {local}
                  <span className="opacity-60">{domain}</span>
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    remove(email)
                  }}
                  className="inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded opacity-60 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </motion.span>
            )
          })}
        </AnimatePresence>
        <input
          ref={inputRef}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          value={draft}
          autoFocus={autoFocus}
          onChange={(e) => {
            const v = e.target.value
            if (/[,;\n]/.test(v)) commit(v)
            else setDraft(v)
          }}
          onPaste={(e) => {
            const text = e.clipboardData.getData('text')
            if (/[,;\s]/.test(text.trim())) {
              e.preventDefault()
              commit(draft + text)
            }
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false)
            if (draft.trim()) commit(draft)
          }}
          onKeyDown={onKeyDown}
          placeholder={value.length ? '' : t('composeToPlaceholder')}
          autoComplete="off"
          spellCheck={false}
          className="h-7 min-w-[140px] flex-1 bg-transparent font-mono text-[13px] text-fg placeholder:font-sans placeholder:text-fg-3 focus:outline-none"
        />
      </div>

      <AnimatePresence>
        {open && (
          <OptionsPanel listId={listId}>
            {options.map((o, i) =>
              o.kind === 'typed' ? (
                <div
                  key="__typed"
                  role="option"
                  aria-selected={false}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => commit(o.email)}
                  className={cn(
                    'flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-[12.5px] transition-colors',
                    i === active && 'bg-surface-3/80'
                  )}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                    <Plus className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-fg-3">{t('composeAddRecipient')}</span>
                  <span className={cn('min-w-0 truncate font-mono', isEmail(o.email) ? 'text-fg' : 'text-red-500')}>
                    {o.email}
                  </span>
                </div>
              ) : (
                <MailboxOption
                  key={o.account.accountId}
                  id={`${listId}-${o.account.accountId}`}
                  account={o.account}
                  query={draft}
                  active={i === active}
                  selected={false}
                  primary={o.email === primaryEmail}
                  lang={lang}
                  t={t}
                  onHover={() => setActive(i)}
                  onPick={() => commit(o.email)}
                />
              )
            )}
          </OptionsPanel>
        )}
      </AnimatePresence>
    </div>
  )
}

export function ComposeModal({
  open,
  onOpenChange,
  fromAccount,
  accounts,
  primaryEmail,
  userId,
  draft,
  lang,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  fromAccount: AccountItem | null
  accounts: AccountItem[]
  primaryEmail?: string
  userId: number
  /** 从草稿箱打开时传入，继续编辑该草稿 */
  draft?: MailDraft | null
  lang: Lang
}) {
  const t: T = (k) => getText(lang, k)
  const [sender, setSender] = useState<AccountItem | null>(fromAccount)
  const [recipients, setRecipients] = useState<string[]>([])
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const draftIdRef = useRef<string | null>(null)
  // 已发送或已丢弃后，关闭弹窗时不再存草稿
  const finishedRef = useRef(false)

  const senderOptions = useMemo(() => {
    const list = accounts.length ? accounts : fromAccount ? [fromAccount] : []
    return fromAccount && !list.some((a) => a.accountId === fromAccount.accountId) ? [fromAccount, ...list] : list
  }, [accounts, fromAccount])

  const latest = useRef({ fromAccount, senderOptions })
  latest.current = { fromAccount, senderOptions }

  // 每次打开：有草稿就载入草稿，否则以当前选中的邮箱作为发件人开一封新邮件
  useEffect(() => {
    if (!open) return
    finishedRef.current = false
    const { fromAccount: current, senderOptions: options } = latest.current
    if (draft) {
      draftIdRef.current = draft.id
      setSender(options.find((a) => a.accountId === draft.accountId) || current)
      setRecipients(draft.recipients)
      setSubject(draft.subject)
      setBody(draft.body)
      setSavedAt(draft.updatedAt)
    } else {
      draftIdRef.current = null
      setSender(current)
      setRecipients([])
      setSubject('')
      setBody('')
      setSavedAt(null)
    }
  }, [open, draft])

  const persistDraft = () => {
    if (!sender) return
    const content = { recipients, subject, body }
    if (isDraftEmpty(content)) return
    const id = draftIdRef.current || newDraftId()
    draftIdRef.current = id
    const now = Date.now()
    saveDraft(userId, { id, accountId: sender.accountId, fromEmail: sender.email, ...content, updatedAt: now })
    setSavedAt(now)
  }
  const persistRef = useRef(persistDraft)
  persistRef.current = persistDraft

  // 停止输入 0.8 秒后自动保存
  useEffect(() => {
    if (!open || finishedRef.current || isDraftEmpty({ recipients, subject, body })) return
    const timer = window.setTimeout(() => persistRef.current(), 800)
    return () => window.clearTimeout(timer)
  }, [open, sender, recipients, subject, body])

  // 关闭时：有内容就存进草稿箱；内容被清空了就删掉原草稿
  function handleOpenChange(next: boolean) {
    if (!next && !finishedRef.current) {
      if (!isDraftEmpty({ recipients, subject, body })) {
        persistDraft()
        toast(t('draftSaved'))
      } else if (draftIdRef.current) {
        deleteDrafts(userId, [draftIdRef.current])
      }
    }
    onOpenChange(next)
  }

  function discardDraft() {
    finishedRef.current = true
    if (draftIdRef.current) deleteDrafts(userId, [draftIdRef.current])
    toast(t('draftDiscarded'))
    onOpenChange(false)
  }

  const invalid = recipients.filter((r) => !isEmail(r))
  const canSend = Boolean(sender) && recipients.length > 0 && invalid.length === 0 && !sending

  async function submitSend() {
    if (!sender || sending) return
    if (invalid.length) {
      toast.error(t('composeInvalidRecipient'))
      return
    }
    if (!recipients.length) return
    setSending(true)
    try {
      await api.sendEmail({
        accountId: sender.accountId,
        name: sender.name,
        receiveEmail: recipients,
        subject: subject.trim() || t('noSubject'),
        text: body,
        content: `<div style="white-space:pre-wrap;font-family:sans-serif">${body.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</div>`,
      })
      toast.success(t('sentSuccess'))
      finishedRef.current = true
      if (draftIdRef.current) deleteDrafts(userId, [draftIdRef.current])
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

  // ⌘ / Ctrl + Enter 在任意输入框里都能直接发送
  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      void submitSend()
    }
  }

  const row = 'flex items-center gap-3 border-b border-line px-3.5'
  const label = 'w-12 shrink-0 text-[12.5px] font-medium text-fg-3'

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      title={t('sendTitle')}
      icon={<PenSquare className="h-5 w-5" />}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSend} onKeyDown={handleKeyDown}>
        <div className="rounded-2xl border border-line bg-surface/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
          <div className={cn(row, 'relative z-20 rounded-t-2xl focus-within:bg-surface-2/40')}>
            <span className={label}>{t('from')}</span>
            <SenderCombobox
              accounts={senderOptions}
              value={sender}
              onChange={setSender}
              primaryEmail={primaryEmail}
              lang={lang}
              t={t}
            />
          </div>

          <div className={cn(row, 'relative z-10 items-start focus-within:bg-surface-2/40')}>
            <span className={cn(label, 'pt-3.5')}>{t('to')}</span>
            <RecipientInput
              value={recipients}
              onChange={setRecipients}
              accounts={senderOptions}
              exclude={sender?.email}
              primaryEmail={primaryEmail}
              lang={lang}
              t={t}
              autoFocus
            />
            {recipients.length > 1 && (
              <span className="shrink-0 pt-3.5 font-mono text-[11px] tabular-nums text-fg-3">{recipients.length}</span>
            )}
          </div>

          <div className={cn(row, 'focus-within:bg-surface-2/40')}>
            <span className={label}>{t('subject')}</span>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={t('composeSubjectPlaceholder')}
              className="h-11 min-w-0 flex-1 bg-transparent text-[13.5px] font-medium text-fg placeholder:font-normal placeholder:text-fg-3 focus:outline-none"
            />
          </div>

          <div className="relative">
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={t('bodyPlaceholder')}
              rows={10}
              className="block w-full resize-none rounded-b-2xl bg-transparent px-3.5 pb-7 pt-3 text-[13.5px] leading-relaxed text-fg placeholder:text-fg-3 focus:outline-none"
            />
            <span className="pointer-events-none absolute bottom-2 right-3.5 font-mono text-[10.5px] tabular-nums text-fg-3">
              {t('composeChars').replace('{n}', String(body.length))}
            </span>
          </div>
        </div>

        {invalid.length > 0 && (
          <p className="mt-2 text-[12px] text-red-500">{t('composeInvalidRecipient')}</p>
        )}

        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {(savedAt || draftIdRef.current) && (
              <button
                type="button"
                onClick={discardDraft}
                title={t('draftDiscard')}
                aria-label={t('draftDiscard')}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-fg-3 transition-colors hover:bg-red-500/10 hover:text-red-500 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            {savedAt && (
              <span className="inline-flex min-w-0 items-center gap-1 truncate text-[11.5px] text-fg-3">
                <Check className="h-3 w-3 shrink-0 text-emerald-500" />
                {t('draftAutoSaved')} · {formatClockTime(new Date(savedAt).toISOString())}
              </span>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" onClick={() => handleOpenChange(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={!canSend} className="px-5">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{sending ? t('sending') : t('send')}</span>
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
