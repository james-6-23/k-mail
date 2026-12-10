import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Check, ChevronDown, Clock, Eraser, Loader2, PenSquare, Plus, Search, Send, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { api, type AccountItem } from '@/lib/api'
import { getText, type Lang } from '@/lib/i18n'
import { deleteDrafts, isDraftEmpty, newDraftId, saveDraft, type MailDraft } from '@/lib/drafts'
import type { ComposePreset } from '@/lib/reply'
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

function snapshot(sender: AccountItem | null, recipients: string[], subject: string, body: string) {
  return JSON.stringify({ s: sender?.accountId ?? null, r: recipients, j: subject, b: body })
}

export function ComposeModal({
  open,
  onOpenChange,
  fromAccount,
  accounts,
  primaryEmail,
  userId,
  draft,
  preset,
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
  /** 回复等场景的预填内容；未做任何修改就关闭时不存草稿 */
  preset?: ComposePreset | null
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
  const replyToRef = useRef<number | null>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  /** 打开时的内容快照，用来判断是否真的改过 */
  const baselineRef = useRef('')
  const autoFillRef = useRef<{ recipients: string[]; subject: string } | null>(null)
  /** 草稿是否是本次打开后才自动创建的 */
  const createdHereRef = useRef(false)
  const saveFailedRef = useRef(false)
  /** 草稿原来的发件邮箱已不可用（被删除等） */
  const [missingSender, setMissingSender] = useState<{ email: string; accountId: number } | null>(null)
  const baselineSenderId = () => {
    try {
      return (JSON.parse(baselineRef.current) as { s: number | null }).s
    } catch {
      return null
    }
  }

  const senderOptions = useMemo(() => {
    const list = accounts.length ? accounts : fromAccount ? [fromAccount] : []
    return fromAccount && !list.some((a) => a.accountId === fromAccount.accountId) ? [fromAccount, ...list] : list
  }, [accounts, fromAccount])

  const latest = useRef({ fromAccount, senderOptions })
  latest.current = { fromAccount, senderOptions }

  // 每次打开：有草稿就载入草稿，有预填（如回复）就用预填，否则以当前选中的邮箱开一封新邮件。
  // 同时记下打开时的内容作为基准，之后只有真正改过才会自动保存或提示「已存入草稿箱」
  useEffect(() => {
    if (!open) return
    finishedRef.current = false
    createdHereRef.current = false
    saveFailedRef.current = false
    const { fromAccount: current, senderOptions: options } = latest.current
    replyToRef.current = null
    setMissingSender(null)

    let initial: { sender: AccountItem | null; recipients: string[]; subject: string; body: string }
    if (draft) {
      draftIdRef.current = draft.id
      replyToRef.current = draft.replyToEmailId ?? null
      const original = options.find((a) => a.accountId === draft.accountId)
      // 原发件邮箱已不可用：临时换成当前邮箱并提示，草稿里记录的发件人保持不变，直到用户自己改
      if (!original) setMissingSender({ email: draft.fromEmail, accountId: draft.accountId })
      initial = { sender: original || current, recipients: draft.recipients, subject: draft.subject, body: draft.body }
      setSavedAt(draft.updatedAt)
    } else if (preset) {
      draftIdRef.current = null
      replyToRef.current = preset.replyToEmailId ?? null
      initial = {
        sender: options.find((a) => a.accountId === preset.accountId) || current,
        recipients: preset.recipients,
        subject: preset.subject,
        body: preset.body,
      }
      setSavedAt(null)
    } else {
      draftIdRef.current = null
      initial = { sender: current, recipients: [], subject: '', body: '' }
      setSavedAt(null)
    }

    baselineRef.current = snapshot(initial.sender, initial.recipients, initial.subject, initial.body)
    // 回复时自动填好的收件人和主题不算用户写的内容
    autoFillRef.current = preset && !draft ? { recipients: preset.recipients, subject: preset.subject } : null
    setSender(initial.sender)
    setRecipients(initial.recipients)
    setSubject(initial.subject)
    setBody(initial.body)

    if (preset && !draft) {
      // 回复时光标放在引用原文之前
      const id = window.requestAnimationFrame(() => {
        const el = bodyRef.current
        if (!el) return
        el.focus()
        el.setSelectionRange(0, 0)
        el.scrollTop = 0
      })
      return () => window.cancelAnimationFrame(id)
    }
  }, [open, draft, preset])

  const isDirty = () => snapshot(sender, recipients, subject, body) !== baselineRef.current
  /** 是否有值得存草稿的内容：正文有字，或收件人 / 主题是用户自己填的（不是回复时自动带出的） */
  const hasContent = () => {
    if (isDraftEmpty({ recipients, subject, body })) return false
    if (body.trim()) return true
    const auto = autoFillRef.current
    if (!auto) return true
    const ownSubject = subject.trim() !== '' && subject.trim() !== auto.subject.trim()
    const ownRecipients = recipients.length > 0 && recipients.join('\n') !== auto.recipients.join('\n')
    return ownSubject || ownRecipients
  }

  /** 返回是否写入成功；失败时只提示一次，不影响关闭窗口 */
  const persistDraft = (): boolean => {
    if (!sender || !hasContent()) return true
    const id = draftIdRef.current || newDraftId()
    if (!draftIdRef.current) createdHereRef.current = true
    draftIdRef.current = id
    const now = Date.now()
    // 用户没换过发件人时，保留草稿原来记录的（已不可用的）发件邮箱
    const keepOriginal = missingSender && sender.accountId === baselineSenderId()
    const ok = saveDraft(userId, {
      id,
      accountId: keepOriginal ? missingSender.accountId : sender.accountId,
      fromEmail: keepOriginal ? missingSender.email : sender.email,
      recipients,
      subject,
      body,
      updatedAt: now,
      ...(replyToRef.current ? { replyToEmailId: replyToRef.current } : {}),
    })
    if (ok) {
      saveFailedRef.current = false
      setSavedAt(now)
    } else if (!saveFailedRef.current) {
      saveFailedRef.current = true
      toast.error(t('draftSaveFailed'))
    }
    return ok
  }
  const persistRef = useRef(persistDraft)
  persistRef.current = persistDraft
  const dirtyRef = useRef(isDirty)
  dirtyRef.current = isDirty

  // 改过内容后停止输入 0.8 秒自动保存
  useEffect(() => {
    if (!open || finishedRef.current || !isDirty() || !hasContent()) return
    const timer = window.setTimeout(() => persistRef.current(), 800)
    return () => window.clearTimeout(timer)
  }, [open, sender, recipients, subject, body])

  // 关闭或刷新页面时，把还没来得及自动保存的修改立即存下
  useEffect(() => {
    if (!open) return
    const flush = () => {
      if (!finishedRef.current && dirtyRef.current()) persistRef.current()
    }
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [open])

  // 关闭时：没改过就什么都不做；改到没有内容了就删掉草稿；否则存进草稿箱
  function handleOpenChange(next: boolean) {
    if (!next && !finishedRef.current) {
      if (isDirty()) {
        if (!hasContent()) {
          if (draftIdRef.current) deleteDrafts(userId, [draftIdRef.current])
        } else if (persistDraft()) {
          toast(t('draftSaved'))
        }
      } else if (createdHereRef.current && draftIdRef.current) {
        // 本次打开时自动存下的草稿，又被改回了原样（如回复改了又删掉）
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

  // 只用于标题显示；发送时以 ref 为准
  const replyTo = open ? (draft ? draft.replyToEmailId : preset?.replyToEmailId) : undefined
  // 一键清空正文（如回复时不想保留引用原文），可在提示里撤销
  function clearBody() {
    const previous = body
    if (!previous) return
    setBody('')
    bodyRef.current?.focus()
    toast(t('composeCleared'), {
      action: {
        label: t('undo'),
        onClick: () => {
          setBody(previous)
          bodyRef.current?.focus()
        },
      },
    })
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
        ...(replyToRef.current ? { sendType: 'reply' as const, emailId: replyToRef.current } : {}),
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
      title={replyTo ? t('replyTitle') : t('sendTitle')}
      icon={<PenSquare className="h-5 w-5" />}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSend} onKeyDown={handleKeyDown}>
        {missingSender && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12.5px] text-amber-700 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {t('draftSenderMissing')
                .replace('{old}', missingSender.email)
                .replace('{now}', sender?.email || '')}
            </span>
          </div>
        )}
        <div className="rounded-2xl border border-line bg-surface/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
          <div className={cn(row, 'relative z-20 rounded-t-2xl focus-within:bg-surface-2/40')}>
            <span className={label}>{t('from')}</span>
            <SenderCombobox
              accounts={senderOptions}
              value={sender}
              onChange={(next) => {
                setSender(next)
                setMissingSender(null)
              }}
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
              ref={bodyRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={t('bodyPlaceholder')}
              rows={10}
              className="block w-full resize-none rounded-b-2xl bg-transparent px-3.5 pb-9 pt-3 text-[13.5px] leading-relaxed text-fg placeholder:text-fg-3 focus:outline-none"
            />
            <div className="absolute bottom-1.5 right-3 flex items-center gap-2">
              {body && (
                <button
                  type="button"
                  onClick={clearBody}
                  title={t('composeClear')}
                  className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg cursor-pointer"
                >
                  <Eraser className="h-3 w-3" />
                  {t('composeClear')}
                </button>
              )}
              <span className="pointer-events-none font-mono text-[10.5px] tabular-nums text-fg-3">
                {t('composeChars').replace('{n}', String(body.length))}
              </span>
            </div>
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
