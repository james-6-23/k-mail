import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Inbox,
  Infinity as InfinityIcon,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Menu,
  Moon,
  MoreHorizontal,
  PenSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  Sparkles,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  api,
  type AccountItem,
  type EmailItem,
  type UserInfo,
  type WebsiteConfig,
} from '@/lib/api'
import { getText, type Lang } from '@/lib/i18n'
import { useTheme } from '@/lib/theme'
import { createRealtimeClient } from '@/lib/ws'
import {
  cn,
  copyToClipboard,
  formatEmailTime,
  formatRemainingTime,
  fuzzyMatch,
  getAvatarTone,
  getInitials,
  isExpired,
  stripHtmlSummary,
  TTL_PRESETS,
} from '@/lib/utils'
import {
  Button,
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
  DropdownTrigger,
  Kbd,
} from '@/components/ui'
import { EmailDetail } from '@/components/EmailDetail'
import { ComposeModal, CreateMailboxModal } from '@/components/Modals'
import { useAddMailboxVerify } from '@/components/auth/useAddMailboxVerify'
import { LoadingBlock } from '@/components/admin/kit'
import { ADMIN_VIEWS, isAdminView, type AdminView } from '@/components/admin/registry'

type NavTab = 'inbox' | 'starred' | 'sent'
type WorkspaceView = 'mail' | AdminView

function readViewFromHash(): WorkspaceView {
  // hash 形如 #/all-email?sender=xxx，问号后的参数留给具体页面读取
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0]
  return isAdminView(raw) ? raw : 'mail'
}

export interface WorkspaceProps {
  config: WebsiteConfig
  user: UserInfo
  lang: Lang
  onChangeLang: (lang: Lang) => void
  onLogout: () => void
  onRefreshConfig: () => Promise<void>
}

function splitEmailAddress(email: string): { local: string; domain: string } {
  const atIndex = email.indexOf('@')
  if (atIndex === -1) return { local: email, domain: '' }
  return {
    local: email.slice(0, atIndex),
    domain: email.slice(atIndex),
  }
}

/** 按命中下标高亮文字；offset 为该片段在完整邮箱地址中的起始位置 */
function renderHighlighted(text: string, hits: Set<number> | null, offset: number) {
  if (!hits || hits.size === 0) return text
  const out: React.ReactNode[] = []
  let buffer = ''
  let marked = false
  const flush = (key: number) => {
    if (!buffer) return
    out.push(
      marked ? (
        <mark key={key} className="rounded-[3px] bg-amber-200/70 text-inherit dark:bg-amber-400/30">
          {buffer}
        </mark>
      ) : (
        buffer
      )
    )
    buffer = ''
  }
  for (let i = 0; i < text.length; i++) {
    const hit = hits.has(offset + i)
    if (hit !== marked) {
      flush(i)
      marked = hit
    }
    buffer += text[i]
  }
  flush(text.length)
  return out
}

export function Workspace({ config, user, lang, onChangeLang, onLogout, onRefreshConfig }: WorkspaceProps) {
  const t = useCallback((k: Parameters<typeof getText>[1]) => getText(lang, k), [lang])
  const { isDark, toggleQuick } = useTheme()

  const permSet = useMemo(() => new Set(user.permKeys || []), [user.permKeys])
  const hasPerm = useCallback(
    (key: string) => permSet.has(key) || permSet.has('*'),
    [permSet]
  )

  const canAddAccount =
    hasPerm('account:add') && config.addEmail === 0 && config.manyEmail === 0
  const canDeleteAccount = hasPerm('account:delete')
  const canDeleteEmail = hasPerm('email:delete')
  const canSendEmail = hasPerm('email:send') && config.send === 0

  const [tab, setTab] = useState<NavTab>('inbox')
  const [accounts, setAccounts] = useState<AccountItem[]>([user.account])
  const [activeAccountId, setActiveAccountId] = useState<number>(user.account.accountId)
  const [emails, setEmails] = useState<EmailItem[]>([])
  const [selectedEmailId, setSelectedEmailId] = useState<number | null>(null)
  const [loadingEmails, setLoadingEmails] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [wsConnected, setWsConnected] = useState(false)
  const [generatingRandom, setGeneratingRandom] = useState(false)
  const [copiedAddr, setCopiedAddr] = useState(false)
  const [copiedAccountId, setCopiedAccountId] = useState<number | null>(null)
  const [copiedCodeEmailId, setCopiedCodeEmailId] = useState<number | null>(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem('kmail_sidebar') === 'collapsed'
  )
  const [createOpen, setCreateOpen] = useState(false)
  const [composeOpen, setComposeOpen] = useState(false)
  const [view, setView] = useState<WorkspaceView>(readViewFromHash)
  const [adminGroupOpen, setAdminGroupOpen] = useState(
    () => localStorage.getItem('kmail_admin_group') !== 'collapsed'
  )
  const [tick, setTick] = useState(Date.now())

  const searchInputRef = useRef<HTMLInputElement>(null)
  const mailboxSearchRef = useRef<HTMLInputElement>(null)
  const [mailboxQuery, setMailboxQuery] = useState('')
  const [mailboxSearchOpen, setMailboxSearchOpen] = useState(false)
  const latestEmailIdRef = useRef<number>(0)

  const activeAccount = useMemo(
    () => accounts.find((a) => a.accountId === activeAccountId) || accounts[0] || user.account,
    [accounts, activeAccountId, user.account]
  )

  const selectedEmail = useMemo(
    () => emails.find((e) => e.emailId === selectedEmailId) || null,
    [emails, selectedEmailId]
  )

  const unreadCount = useMemo(
    () => (tab === 'inbox' ? emails.filter((e) => e.unread === 0).length : 0),
    [emails, tab]
  )

  // 邮箱较多时常驻显示搜索框，否则点放大镜展开
  const mailboxSearchVisible = mailboxSearchOpen || accounts.length >= 8 || mailboxQuery !== ''

  const filteredAccounts = useMemo(() => {
    const q = mailboxQuery.trim()
    if (!q) return accounts.map((acc) => ({ acc, hits: null as Set<number> | null }))
    return accounts
      .map((acc) => ({ acc, match: fuzzyMatch(acc.email, q) }))
      .filter((r): r is { acc: AccountItem; match: { indices: number[]; score: number } } => r.match !== null)
      .sort((a, b) => b.match.score - a.match.score)
      .map(({ acc, match }) => ({ acc, hits: new Set(match.indices) }))
  }, [accounts, mailboxQuery])

  const activeEmailParts = useMemo(
    () => splitEmailAddress(activeAccount.email),
    [activeAccount.email]
  )

  useEffect(() => {
    localStorage.setItem('kmail_sidebar', sidebarCollapsed ? 'collapsed' : 'expanded')
  }, [sidebarCollapsed])

  useEffect(() => {
    localStorage.setItem('kmail_admin_group', adminGroupOpen ? 'expanded' : 'collapsed')
  }, [adminGroupOpen])

  // 页面视图与 URL hash 同步，刷新后保持在当前页面
  useEffect(() => {
    const target = view === 'mail' ? '' : `#/${view}`
    if (window.location.hash.split('?')[0] !== target) {
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}${target}`)
    }
  }, [view])

  useEffect(() => {
    const onHashChange = () => setView(readViewFromHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const visibleViews = useMemo(
    () => ADMIN_VIEWS.filter((v) => !v.perm || hasPerm(v.perm)),
    [hasPerm]
  )
  const personalViews = visibleViews.filter((v) => v.group === 'personal')
  const adminViews = visibleViews.filter((v) => v.group === 'admin')
  const activeAdminView = view === 'mail' ? null : visibleViews.find((v) => v.id === view) || null

  // 定时刷新倒计时显示
  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [])

  // 加载邮箱列表
  const loadAccounts = useCallback(async () => {
    if (!hasPerm('account:query')) return
    try {
      // 后端单次最多返回 30 个，按游标翻页直到取完
      const all: AccountItem[] = []
      let cursorId = 0
      let cursorSort = 9999999999
      for (let page = 0; page < 100; page++) {
        const list = await api.getAccounts(cursorId, 30, cursorSort)
        if (!list || list.length === 0) break
        all.push(...list)
        if (list.length < 30) break
        const last = list[list.length - 1]
        cursorId = last.accountId
        cursorSort = last.sort
      }
      if (all.length > 0) {
        setAccounts(all)
      }
    } catch {
      // 保留主账号
    }
  }, [hasPerm])

  useEffect(() => {
    void loadAccounts()
  }, [loadAccounts])

  // 加载邮件列表
  const loadEmails = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoadingEmails(true)
      try {
        if (tab === 'starred') {
          const res = await api.getStarredEmails(0, 30)
          setEmails(res.list || [])
        } else {
          const res = await api.getEmails({
            accountId: activeAccount.accountId,
            allReceive: activeAccount.allReceive || 0,
            type: tab === 'sent' ? 1 : 0,
            text: searchQuery.trim() || undefined,
            searchType: searchQuery.trim() ? 'subject' : undefined,
          })
          const list = res.list || []
          setEmails(list)
          if (list.length > 0) {
            latestEmailIdRef.current = Math.max(latestEmailIdRef.current, list[0].emailId)
          }
        }
      } catch (err: any) {
        if (!opts?.silent) toast.error(err?.message || 'Failed to load emails')
      } finally {
        if (!opts?.silent) setLoadingEmails(false)
      }
    },
    [tab, activeAccount.accountId, activeAccount.allReceive, searchQuery]
  )

  useEffect(() => {
    latestEmailIdRef.current = 0
    void loadEmails()
  }, [loadEmails])

  // WebSocket 实时新邮件监听
  useEffect(() => {
    const client = createRealtimeClient()
    let pullTimer: number | null = null

    client.start({
      enabled: Number(config.autoRefresh) !== 1,
      onStatusChange: setWsConnected,
      onMail: (event) => {
        if (
          !activeAccount.allReceive &&
          event.accountId != null &&
          Number(event.accountId) !== Number(activeAccount.accountId)
        ) {
          return
        }
        if (pullTimer) window.clearTimeout(pullTimer)
        pullTimer = window.setTimeout(async () => {
          try {
            const latest = await api.getLatestEmails(
              latestEmailIdRef.current,
              activeAccount.accountId,
              activeAccount.allReceive || 0
            )
            if (latest && latest.length > 0) {
              latestEmailIdRef.current = Math.max(
                latestEmailIdRef.current,
                ...latest.map((m) => m.emailId)
              )
              setEmails((prev) => {
                const existing = new Set(prev.map((m) => m.emailId))
                const fresh = latest.filter((m) => !existing.has(m.emailId))
                if (fresh.length === 0) return prev
                const first = fresh[0]
                toast.info(
                  first.code
                    ? `${first.subject || t('noSubject')} · ${t('codeLabel')}: ${first.code}`
                    : `${first.name || first.sendEmail}: ${first.subject || t('noSubject')}`
                )
                return [...fresh, ...prev]
              })
            } else {
              void loadEmails({ silent: true })
            }
          } catch {
            void loadEmails({ silent: true })
          }
        }, 180)
      },
    })

    return () => {
      if (pullTimer) window.clearTimeout(pullTimer)
      client.stop()
    }
  }, [config.autoRefresh, activeAccount.accountId, activeAccount.allReceive, loadEmails, t])

  const handleSelectEmail = useCallback((item: EmailItem) => {
    setSelectedEmailId(item.emailId)
    if (item.unread === 0) {
      setEmails((prev) =>
        prev.map((m) => (m.emailId === item.emailId ? { ...m, unread: 1 } : m))
      )
      void api.markRead([item.emailId]).catch(() => {})
    }
  }, [])

  // 全局键盘导航快捷键：j/k (ArrowDown/ArrowUp)、/ 或 ⌘K、r 刷新、c 写信
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const tagName = target?.tagName
      const isTyping =
        tagName === 'INPUT' ||
        tagName === 'TEXTAREA' ||
        tagName === 'SELECT' ||
        Boolean(target?.isContentEditable)

      if (createOpen || composeOpen || view !== 'mail') return

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
        searchInputRef.current?.select()
        return
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return

      const key = e.key

      if (key === '/') {
        e.preventDefault()
        searchInputRef.current?.focus()
        return
      }

      if (key === 'r' || key === 'R') {
        e.preventDefault()
        void loadEmails()
        return
      }

      if ((key === 'c' || key === 'C') && canSendEmail) {
        e.preventDefault()
        setComposeOpen(true)
        return
      }

      if (key === 'j' || key === 'ArrowDown' || key === 'k' || key === 'ArrowUp') {
        if (emails.length === 0) return
        e.preventDefault()
        const isNext = key === 'j' || key === 'ArrowDown'
        const currentIndex = emails.findIndex((m) => m.emailId === selectedEmailId)
        let nextIndex: number
        if (currentIndex === -1) {
          nextIndex = isNext ? 0 : emails.length - 1
        } else {
          nextIndex = isNext
            ? Math.min(emails.length - 1, currentIndex + 1)
            : Math.max(0, currentIndex - 1)
        }
        const nextEmail = emails[nextIndex]
        if (nextEmail && nextEmail.emailId !== selectedEmailId) {
          handleSelectEmail(nextEmail)
          window.requestAnimationFrame(() => {
            document
              .querySelector(`[data-email-id="${nextEmail.emailId}"]`)
              ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
          })
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    emails,
    selectedEmailId,
    canSendEmail,
    createOpen,
    composeOpen,
    view,
    loadEmails,
    handleSelectEmail,
  ])

  const handleCopyAddress = async (addr = activeAccount.email, accountId?: number) => {
    const ok = await copyToClipboard(addr)
    if (ok) {
      if (addr === activeAccount.email) {
        setCopiedAddr(true)
        window.setTimeout(() => setCopiedAddr(false), 1800)
      }
      if (accountId !== undefined) {
        setCopiedAccountId(accountId)
        window.setTimeout(() => {
          setCopiedAccountId((prev) => (prev === accountId ? null : prev))
        }, 1600)
      }
      toast.success(`${t('copied')}: ${addr}`)
    }
  }

  const addVerify = useAddMailboxVerify(config, lang)

  const handleQuickRandom = async (ttlMinutes = 1440) => {
    if (generatingRandom) return
    setGeneratingRandom(true)
    try {
      const created = await addVerify.run((token) =>
        api.addRandomAccount({ ttlMinutes, style: 'readable', token })
      )
      if (!created) return
      setAccounts((prev) => [created, ...prev.filter((a) => a.accountId !== created.accountId)])
      setActiveAccountId(created.accountId)
      setSelectedEmailId(null)
      setTab('inbox')
      setMobileMenuOpen(false)
      await copyToClipboard(created.email)
      toast.success(`${t('createdSuccess')} · ${created.email}`)
    } catch (err: any) {
      toast.error(err?.message || 'Failed')
    } finally {
      setGeneratingRandom(false)
    }
  }

  const handleExtendAccount = async (accountId: number, ttlMinutes: number) => {
    try {
      const updated = await api.extendAccount(accountId, ttlMinutes)
      setAccounts((prev) =>
        prev.map((a) => (a.accountId === accountId ? { ...a, ...updated } : a))
      )
      toast.success(t('extendedSuccess'))
    } catch (err: any) {
      toast.error(err?.message || 'Failed')
    }
  }

  const handleDeleteAccount = async (acc: AccountItem) => {
    if (acc.accountId === user.account.accountId) return
    try {
      await api.deleteAccount(acc.accountId)
      setAccounts((prev) => {
        const next = prev.filter((a) => a.accountId !== acc.accountId)
        if (activeAccountId === acc.accountId && next.length > 0) {
          setActiveAccountId(next[0].accountId)
        }
        return next
      })
      toast.success(t('deletedSuccess'))
    } catch (err: any) {
      toast.error(err?.message || 'Failed')
    }
  }

  const handleToggleStar = async (item: EmailItem) => {
    const nextStar = item.isStar ? 0 : 1
    setEmails((prev) =>
      prev.map((m) => (m.emailId === item.emailId ? { ...m, isStar: nextStar } : m))
    )
    try {
      if (nextStar) {
        await api.addStar(item.emailId)
      } else {
        await api.cancelStar(item.emailId)
        if (tab === 'starred') {
          setEmails((prev) => prev.filter((m) => m.emailId !== item.emailId))
          if (selectedEmailId === item.emailId) setSelectedEmailId(null)
        }
      }
    } catch {
      setEmails((prev) =>
        prev.map((m) => (m.emailId === item.emailId ? { ...m, isStar: item.isStar } : m))
      )
    }
  }

  const handleDeleteEmail = async (item: EmailItem) => {
    try {
      await api.deleteEmails([item.emailId])
      setEmails((prev) => prev.filter((m) => m.emailId !== item.emailId))
      if (selectedEmailId === item.emailId) setSelectedEmailId(null)
      toast.success(t('deletedSuccess'))
    } catch (err: any) {
      toast.error(err?.message || 'Delete failed')
    }
  }

  const handleCopyCodeDirect = async (e: React.MouseEvent, item: EmailItem) => {
    e.stopPropagation()
    if (!item.code) return
    const ok = await copyToClipboard(item.code)
    if (ok) {
      setCopiedCodeEmailId(item.emailId)
      window.setTimeout(() => {
        setCopiedCodeEmailId((prev) => (prev === item.emailId ? null : prev))
      }, 1600)
      toast.success(`${t('copied')}: ${item.code}`)
    }
  }

  const openView = (next: WorkspaceView) => {
    setView(next)
    setMobileMenuOpen(false)
  }

  const selectTab = (next: NavTab) => {
    setView('mail')
    setTab(next)
    setSelectedEmailId(null)
    setMobileMenuOpen(false)
  }

  const selectAccount = (accountId: number) => {
    setView('mail')
    setActiveAccountId(accountId)
    setTab('inbox')
    setSelectedEmailId(null)
    setMobileMenuOpen(false)
  }

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'inbox', label: t('inbox'), icon: <Inbox className="h-[18px] w-[18px]" />, badge: unreadCount },
    { id: 'starred', label: t('starred'), icon: <Star className="h-[18px] w-[18px]" /> },
    ...(canSendEmail
      ? [{ id: 'sent' as NavTab, label: t('sent'), icon: <Send className="h-[18px] w-[18px]" /> }]
      : []),
  ]

  void tick

  const renderExtendItems = (accountId: number) =>
    TTL_PRESETS.map((p) => (
      <DropdownItem key={p.minutes} onSelect={() => handleExtendAccount(accountId, p.minutes)}>
        {p.minutes === 0 ? (
          <InfinityIcon className="h-4 w-4 text-fg-3" />
        ) : (
          <Clock className="h-4 w-4 text-fg-3" />
        )}
        <span>{lang === 'zh' ? p.zh : p.en}</span>
      </DropdownItem>
    ))

  /* ---------------------------- 侧栏主按钮 ---------------------------- */
  const primaryAction = canSendEmail
    ? {
        label: t('compose'),
        icon: <PenSquare className="h-5 w-5" />,
        onClick: () => {
          setComposeOpen(true)
          setMobileMenuOpen(false)
        },
        loading: false,
      }
    : canAddAccount
      ? {
          label: t('newMailbox'),
          icon: <Sparkles className="h-5 w-5" />,
          onClick: () => void handleQuickRandom(1440),
          loading: generatingRandom,
        }
      : null

  const renderViewNavItem = (item: (typeof ADMIN_VIEWS)[number]) => {
    const active = view === item.id
    const Icon = item.icon
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => openView(item.id)}
        className={cn(
          'flex h-9 w-full items-center gap-4 rounded-r-full pl-6 pr-4 text-[13px] transition-colors cursor-pointer',
          active ? 'bg-accent-tint font-semibold text-accent-ink' : 'text-fg-2 hover:bg-surface-3/70 hover:text-fg'
        )}
      >
        <Icon className="h-[18px] w-[18px]" />
        <span className="truncate">{item.label[lang]}</span>
      </button>
    )
  }

  /* ---------------------------- 展开态侧栏 ---------------------------- */
  const expandedSidebar = (
    <div className="flex h-full flex-col">
      {primaryAction && (
        <div className="px-3 pb-3 pt-1">
          <button
            type="button"
            onClick={primaryAction.onClick}
            disabled={primaryAction.loading}
            className="inline-flex h-12 items-center gap-3 rounded-2xl bg-accent-tint pl-4 pr-6 text-sm font-semibold text-accent-ink shadow-card transition-all hover:shadow-pop active:scale-[0.98] disabled:opacity-60 cursor-pointer"
          >
            {primaryAction.loading ? <Loader2 className="h-5 w-5 animate-spin" /> : primaryAction.icon}
            <span>{primaryAction.label}</span>
          </button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto pb-4">
      <nav className="space-y-0.5 pr-3">
        {navItems.map((item) => {
          const active = view === 'mail' && tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={cn(
                'flex h-9 w-full items-center justify-between rounded-r-full pl-6 pr-4 text-[13px] transition-colors cursor-pointer',
                active
                  ? 'bg-accent-tint font-semibold text-accent-ink'
                  : 'text-fg-2 hover:bg-surface-3/70 hover:text-fg'
              )}
            >
              <span className="flex items-center gap-4">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {item.badge ? (
                <span className={cn('text-xs font-semibold tabular-nums', active ? 'text-accent-ink' : 'text-fg')}>
                  {item.badge}
                </span>
              ) : null}
            </button>
          )
        })}
        {personalViews.map((item) => renderViewNavItem(item))}
      </nav>

      {adminViews.length > 0 && (
        <div className="mt-5">
          <button
            type="button"
            onClick={() => setAdminGroupOpen((v) => !v)}
            className="mb-1 flex w-full items-center gap-1 pl-6 pr-4 text-[13px] font-semibold text-fg cursor-pointer"
          >
            <span>{lang === 'zh' ? '管理' : 'Admin'}</span>
            <ChevronRight
              className={cn('h-3.5 w-3.5 text-fg-3 transition-transform', adminGroupOpen && 'rotate-90')}
            />
          </button>
          {adminGroupOpen && (
            <div className="space-y-0.5 pr-3">{adminViews.map((item) => renderViewNavItem(item))}</div>
          )}
        </div>
      )}

      <div className="mt-5">
        <div className="mb-1 flex items-center justify-between pl-6 pr-4">
          <span className="text-[13px] font-semibold text-fg">
            {t('mailboxes')}
            <span className="ml-1.5 font-normal tabular-nums text-fg-3">
              {mailboxQuery.trim() ? `${filteredAccounts.length}/${accounts.length}` : accounts.length}
            </span>
          </span>
          <div className="flex items-center">
            {accounts.length > 1 && accounts.length < 8 && (
              <button
                type="button"
                onClick={() => {
                  if (mailboxSearchVisible && !mailboxQuery) {
                    setMailboxSearchOpen(false)
                  } else {
                    setMailboxSearchOpen(true)
                    window.requestAnimationFrame(() => mailboxSearchRef.current?.focus())
                  }
                }}
                title={t('searchMailbox')}
                className={cn(
                  'rounded-full p-1.5 transition-colors hover:bg-surface-3 hover:text-fg cursor-pointer',
                  mailboxSearchVisible ? 'text-accent' : 'text-fg-3'
                )}
              >
                <Search className="h-4 w-4" />
              </button>
            )}
            {canAddAccount && (
              <>
                <button
                  type="button"
                  disabled={generatingRandom}
                  onClick={() => handleQuickRandom(1440)}
                  title={t('randomMailbox')}
                  className="rounded-full p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-accent cursor-pointer disabled:opacity-50"
                >
                  {generatingRandom ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreateOpen(true)
                    setMobileMenuOpen(false)
                  }}
                  title={t('customMailbox')}
                  className="rounded-full p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {mailboxSearchVisible && (
          <div className="relative mx-3 mb-1.5">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-3" />
            <input
              ref={mailboxSearchRef}
              value={mailboxQuery}
              onChange={(e) => setMailboxQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const first = filteredAccounts[0]
                  if (first) selectAccount(first.acc.accountId)
                } else if (e.key === 'Escape') {
                  if (mailboxQuery) {
                    setMailboxQuery('')
                  } else {
                    setMailboxSearchOpen(false)
                    e.currentTarget.blur()
                  }
                }
              }}
              placeholder={t('searchMailbox')}
              className="h-8 w-full rounded-lg border border-transparent bg-surface-3/70 pl-8 pr-7 text-[12.5px] text-fg placeholder:text-fg-3 transition-colors focus:border-line-strong focus:bg-surface focus:outline-none"
            />
            {mailboxQuery && (
              <button
                type="button"
                onClick={() => {
                  setMailboxQuery('')
                  mailboxSearchRef.current?.focus()
                }}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-fg-3 hover:bg-surface-3 hover:text-fg cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="space-y-0.5 px-3">
          {mailboxQuery.trim() && filteredAccounts.length === 0 && (
            <div className="px-3 py-6 text-center text-xs text-fg-3">{t('noMailboxMatch')}</div>
          )}
          {filteredAccounts.map(({ acc, hits }) => {
            const isCurrent = view === 'mail' && acc.accountId === activeAccount.accountId
            const rem = acc.expireTime ? formatRemainingTime(acc.expireTime, lang) : ''
            const exp = isExpired(acc.expireTime)
            const isCopied = copiedAccountId === acc.accountId
            const parts = splitEmailAddress(acc.email)

            return (
              <div
                key={acc.accountId}
                onClick={() => selectAccount(acc.accountId)}
                className={cn(
                  'group relative flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 transition-colors',
                  isCurrent ? 'bg-surface shadow-card' : 'hover:bg-surface-3'
                )}
              >
                <div
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                    getAvatarTone(acc.email)
                  )}
                >
                  {(parts.local[0] || '?').toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className={cn(
                      'truncate text-[13px] leading-5',
                      isCurrent ? 'font-semibold text-fg' : 'font-medium text-fg-2'
                    )}
                  >
                    {renderHighlighted(parts.local, hits, 0)}
                  </div>
                  <div className="flex items-center gap-1 text-[11px] leading-4 text-fg-3">
                    <span className="truncate">{renderHighlighted(parts.domain, hits, parts.local.length)}</span>
                    <span className="shrink-0">·</span>
                    {rem ? (
                      <span className={cn('shrink-0 tabular-nums', exp && 'text-red-500')}>{rem}</span>
                    ) : (
                      <InfinityIcon className="h-3 w-3 shrink-0" />
                    )}
                  </div>
                </div>

                <div
                  className={cn(
                    'absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center rounded-full transition-opacity has-[[data-state=open]]:opacity-100',
                    isCurrent ? 'bg-surface' : 'bg-surface-3',
                    isCopied ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                  )}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => handleCopyAddress(acc.email, acc.accountId)}
                    title={t('copyAddress')}
                    className={cn(
                      'rounded-full p-1.5 transition-colors cursor-pointer',
                      isCopied
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-fg-3 hover:bg-surface-3 hover:text-fg'
                    )}
                  >
                    {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                  <Dropdown>
                    <DropdownTrigger asChild>
                      <button
                        type="button"
                        className="rounded-full p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg cursor-pointer"
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </button>
                    </DropdownTrigger>
                    <DropdownContent align="start">
                      <DropdownItem onSelect={() => handleCopyAddress(acc.email, acc.accountId)}>
                        <Copy className="h-4 w-4 text-fg-3" />
                        <span>{t('copyAddress')}</span>
                      </DropdownItem>
                      <DropdownSeparator />
                      <DropdownLabel>{t('extend')}</DropdownLabel>
                      {renderExtendItems(acc.accountId)}
                      {canDeleteAccount && acc.accountId !== user.account.accountId && (
                        <>
                          <DropdownSeparator />
                          <DropdownItem danger onSelect={() => handleDeleteAccount(acc)}>
                            <Trash2 className="h-4 w-4" />
                            <span>{t('delete')}</span>
                          </DropdownItem>
                        </>
                      )}
                    </DropdownContent>
                  </Dropdown>
                </div>
              </div>
            )
          })}
        </div>
      </div>
      </div>
    </div>
  )

  /* ---------------------------- 收起态侧栏（图标导航条） ---------------------------- */
  const collapsedSidebar = (
    <div className="flex h-full flex-col items-center">
      {primaryAction && (
        <button
          type="button"
          onClick={primaryAction.onClick}
          disabled={primaryAction.loading}
          title={primaryAction.label}
          className="mb-4 mt-1 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-tint text-accent-ink shadow-card transition-all hover:shadow-pop active:scale-95 disabled:opacity-60 cursor-pointer"
        >
          {primaryAction.loading ? <Loader2 className="h-5 w-5 animate-spin" /> : primaryAction.icon}
        </button>
      )}

      <div className="flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto pb-4">
      <nav className="flex flex-col items-center gap-1">
        {navItems.map((item) => {
          const active = view === 'mail' && tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              title={item.label}
              className={cn(
                'relative flex h-8 w-14 items-center justify-center rounded-full transition-colors cursor-pointer',
                active ? 'bg-accent-tint text-accent-ink' : 'text-fg-2 hover:bg-surface-3/70 hover:text-fg'
              )}
            >
              {item.icon}
              {item.badge ? (
                <span className="absolute -top-1 right-1 min-w-4 ring-2 ring-canvas rounded-full bg-accent px-1 text-center text-[9px] font-semibold leading-4 text-white">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              ) : null}
            </button>
          )
        })}
        {[...personalViews, ...adminViews].map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => openView(item.id)}
              title={item.label[lang]}
              className={cn(
                'flex h-8 w-14 items-center justify-center rounded-full transition-colors cursor-pointer',
                view === item.id ? 'bg-accent-tint text-accent-ink' : 'text-fg-2 hover:bg-surface-3/70 hover:text-fg'
              )}
            >
              <Icon className="h-[18px] w-[18px]" />
            </button>
          )
        })}
      </nav>

      <div className="my-4 h-px w-8 shrink-0 bg-line-strong" />

      <div className="flex flex-col items-center gap-2 px-2 pt-1">
        {accounts.map((acc) => {
          const isCurrent = view === 'mail' && acc.accountId === activeAccount.accountId
          const parts = splitEmailAddress(acc.email)
          return (
            <button
              key={acc.accountId}
              type="button"
              onClick={() => selectAccount(acc.accountId)}
              title={acc.email}
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-all cursor-pointer',
                getAvatarTone(acc.email),
                isCurrent
                  ? 'ring-2 ring-accent ring-offset-2 ring-offset-canvas'
                  : 'opacity-75 hover:opacity-100'
              )}
            >
              {(parts.local[0] || '?').toUpperCase()}
            </button>
          )
        })}
        {canAddAccount && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            title={t('customMailbox')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-dashed border-line-strong text-fg-3 transition-colors hover:border-accent hover:text-accent cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
        )}
      </div>
      </div>
    </div>
  )

  const activeRemaining = activeAccount.expireTime
    ? formatRemainingTime(activeAccount.expireTime, lang)
    : ''
  const activeExpired = isExpired(activeAccount.expireTime)

  const tabTitle = navItems.find((n) => n.id === tab)?.label || t('inbox')

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-canvas">
      {/* ============================ 顶部全局栏 ============================ */}
      <header className="flex h-14 shrink-0 items-center gap-2 px-2 sm:px-3">
        <div
          className={cn(
            'flex shrink-0 items-center gap-1 transition-[width] duration-200',
            sidebarCollapsed ? 'md:w-auto md:pr-3' : 'md:w-[226px]'
          )}
        >
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              if (window.matchMedia('(min-width: 768px)').matches) {
                setSidebarCollapsed((v) => !v)
              } else {
                setMobileMenuOpen(true)
              }
            }}
            title={t('toggleSidebar')}
            className="h-10 w-10"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="hidden items-center gap-2.5 pl-1 sm:flex">
            <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-[0_2px_6px_rgba(37,99,235,0.35)]">
              <Mail className="h-4 w-4" />
            </div>
            <span
              className={cn(
                'truncate text-[16px] font-semibold tracking-tight text-fg',
                sidebarCollapsed && 'md:hidden'
              )}
            >
              {config.title || 'K-Mail'}
            </span>
          </div>
        </div>

        {/* 搜索 */}
        <div className="relative min-w-0 max-w-[720px] flex-1">
          <Search
            className={cn(
              'pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 transition-colors',
              searchFocused ? 'text-accent' : 'text-fg-3'
            )}
          />
          <input
            ref={searchInputRef}
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              if (view !== 'mail') setView('mail')
            }}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                if (searchQuery) {
                  setSearchQuery('')
                } else {
                  searchInputRef.current?.blur()
                }
              }
            }}
            placeholder={t('searchPlaceholder')}
            className="h-10 w-full rounded-full border border-transparent bg-search pl-11 pr-12 text-sm text-fg placeholder:text-fg-3 transition-all focus:border-line focus:bg-surface focus:shadow-pop focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-fg-3 hover:bg-surface-2 hover:text-fg cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            !searchFocused && <Kbd className="pointer-events-none absolute right-4 top-1/2 hidden -translate-y-1/2 sm:inline-flex">/</Kbd>
          )}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1 pl-1">
          <span
            className={cn(
              'mr-1 hidden h-8 items-center gap-2 rounded-full px-3 text-xs font-medium lg:inline-flex',
              wsConnected
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                : 'bg-surface-3 text-fg-3'
            )}
          >
            <span className="relative flex h-2 w-2">
              {wsConnected && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
              )}
              <span
                className={cn(
                  'relative inline-flex h-2 w-2 rounded-full',
                  wsConnected ? 'bg-emerald-500' : 'bg-fg-3'
                )}
              />
            </span>
            {wsConnected ? t('liveConnected') : t('liveConnecting')}
          </span>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleQuick}
            title={t('theme')}
            className="hidden h-10 w-10 sm:inline-flex"
          >
            {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => openView('account')}
            title={t('settings')}
            className="hidden h-10 w-10 sm:inline-flex"
          >
            <Settings className="h-5 w-5" />
          </Button>

          <Dropdown>
            <DropdownTrigger asChild>
              <button
                type="button"
                title={user.email}
                className="ml-1 rounded-full p-1 transition-colors hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 cursor-pointer"
              >
                <span
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold',
                    getAvatarTone(user.email)
                  )}
                >
                  {getInitials(user.name, user.email)}
                </span>
              </button>
            </DropdownTrigger>
            <DropdownContent align="end" className="w-[260px]">
              <div className="flex items-center gap-3 px-3 pb-3 pt-2">
                <span
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base font-semibold',
                    getAvatarTone(user.email)
                  )}
                >
                  {getInitials(user.name, user.email)}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-fg">
                    {user.role?.name || t('account')}
                  </div>
                  <div className="truncate text-xs text-fg-3">{user.email}</div>
                </div>
              </div>
              <DropdownSeparator />
              <DropdownItem onSelect={() => openView('account')}>
                <Settings className="h-4 w-4 text-fg-3" />
                <span>{t('settings')}</span>
              </DropdownItem>
              <DropdownItem onSelect={toggleQuick}>
                {isDark ? <Sun className="h-4 w-4 text-fg-3" /> : <Moon className="h-4 w-4 text-fg-3" />}
                <span>{isDark ? t('themeLight') : t('themeDark')}</span>
              </DropdownItem>
              <DropdownSeparator />
              <DropdownItem danger onSelect={onLogout}>
                <LogOut className="h-4 w-4" />
                <span>{t('signOut')}</span>
              </DropdownItem>
            </DropdownContent>
          </Dropdown>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* ============================ 桌面端侧栏 ============================ */}
        <aside
          className={cn(
            'hidden shrink-0 overflow-hidden transition-[width] duration-200 md:block',
            sidebarCollapsed ? 'w-[72px]' : 'w-[236px]'
          )}
        >
          {sidebarCollapsed ? collapsedSidebar : expandedSidebar}
        </aside>

        {/* ============================ 移动端抽屉 ============================ */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => setMobileMenuOpen(false)}
                className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-[2px] md:hidden"
              />
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', stiffness: 380, damping: 36 }}
                className="fixed inset-y-0 left-0 z-50 flex w-[288px] flex-col rounded-r-3xl bg-canvas shadow-pop md:hidden"
              >
                <div className="flex h-14 shrink-0 items-center justify-between px-5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-blue-500 to-blue-600 text-white">
                      <Mail className="h-4 w-4" />
                    </div>
                    <span className="text-[16px] font-semibold tracking-tight">
                      {config.title || 'K-Mail'}
                    </span>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => setMobileMenuOpen(false)}>
                    <X className="h-5 w-5" />
                  </Button>
                </div>
                <div className="min-h-0 flex-1">{expandedSidebar}</div>
                <div className="flex shrink-0 items-center gap-1 border-t border-line px-4 py-3">
                  <Button variant="ghost" size="icon" onClick={toggleQuick} title={t('theme')}>
                    {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => openView('account')}
                    title={t('settings')}
                  >
                    <Settings className="h-[18px] w-[18px]" />
                  </Button>
                  <span
                    className={cn(
                      'ml-auto inline-flex items-center gap-1.5 text-xs font-medium',
                      wsConnected ? 'text-emerald-600 dark:text-emerald-400' : 'text-fg-3'
                    )}
                  >
                    <span className={cn('h-2 w-2 rounded-full', wsConnected ? 'bg-emerald-500' : 'bg-fg-3')} />
                    {wsConnected ? t('liveConnected') : t('liveConnecting')}
                  </span>
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* ============================ 主内容卡片 ============================ */}
        <main className="flex min-w-0 flex-1 md:pb-3 md:pr-3">
          <div className="flex min-w-0 flex-1 overflow-hidden bg-surface md:rounded-3xl md:shadow-card">
            {activeAdminView ? (
              <Suspense fallback={<LoadingBlock className="flex-1" />}>
                <activeAdminView.Component
                  key={activeAdminView.id}
                  lang={lang}
                  user={user}
                  config={config}
                  hasPerm={hasPerm}
                  onRefreshConfig={onRefreshConfig}
                  onLogout={onLogout}
                  onChangeLang={onChangeLang}
                />
              </Suspense>
            ) : (
            <>
            {/* 列表栏 */}
            <section
              className={cn(
                'flex w-full shrink-0 flex-col lg:w-[340px] lg:border-r lg:border-line xl:w-[380px]',
                selectedEmail && 'hidden lg:flex'
              )}
            >
              {/* 邮箱信息头 */}
              <div className="shrink-0 border-b border-line px-4 pb-3 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-fg-3">
                    <span>{tab === 'starred' ? tabTitle : t('currentMailbox')}</span>
                    {tab === 'inbox' && unreadCount > 0 && (
                      <span className="rounded-full bg-accent px-1.5 text-[10px] font-semibold leading-4 text-white">
                        {unreadCount}
                      </span>
                    )}
                    {tab === 'sent' && (
                      <span className="rounded-full bg-surface-3 px-2 text-[10px] font-medium leading-4 text-fg-2">
                        {tabTitle}
                      </span>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => loadEmails()}
                    title={`${t('refresh')} (R)`}
                    className="-mr-2 h-7 w-7"
                  >
                    <RefreshCw className={cn('h-3.5 w-3.5', loadingEmails && 'animate-spin')} />
                  </Button>
                </div>

                {tab === 'starred' ? (
                  <h2 className="mt-0.5 text-[15px] font-semibold tracking-tight text-fg">{tabTitle}</h2>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleCopyAddress(activeAccount.email)}
                      title={t('copyAddress')}
                      className="group mt-0.5 flex max-w-full items-center gap-2 text-left cursor-pointer"
                    >
                      <span className="truncate text-[15px] font-semibold tracking-tight">
                        <span className="text-fg">{activeEmailParts.local}</span>
                        <span className="font-normal text-fg-3">{activeEmailParts.domain}</span>
                      </span>
                      <span
                        className={cn(
                          'flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors',
                          copiedAddr
                            ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'
                            : 'text-fg-3 group-hover:bg-accent-soft group-hover:text-accent'
                        )}
                      >
                        {copiedAddr ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      </span>
                    </button>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {activeRemaining ? (
                        <Dropdown>
                          <DropdownTrigger asChild>
                            <button
                              type="button"
                              className={cn(
                                'inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition-colors cursor-pointer',
                                activeExpired
                                  ? 'bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400'
                                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/15'
                              )}
                            >
                              <Clock className="h-3.5 w-3.5" />
                              <span className="tabular-nums">
                                {activeExpired ? activeRemaining : `${t('remaining')} ${activeRemaining}`}
                              </span>
                              <ChevronDown className="h-3 w-3 opacity-60" />
                            </button>
                          </DropdownTrigger>
                          <DropdownContent align="start">
                            <DropdownLabel>{t('extend')}</DropdownLabel>
                            {renderExtendItems(activeAccount.accountId)}
                          </DropdownContent>
                        </Dropdown>
                      ) : (
                        <span className="inline-flex h-7 items-center gap-1 rounded-full bg-surface-2 px-2.5 text-[11.5px] font-medium text-fg-2">
                          <InfinityIcon className="h-3.5 w-3.5" />
                          {t('permanent')}
                        </span>
                      )}

                      {canAddAccount && (
                        <div className="inline-flex h-7 items-stretch overflow-hidden rounded-full border border-line-strong">
                          <button
                            type="button"
                            disabled={generatingRandom}
                            onClick={() => handleQuickRandom(1440)}
                            className="inline-flex items-center gap-1 pl-2.5 pr-2 text-[11.5px] font-medium text-fg-2 transition-colors hover:bg-surface-2 hover:text-fg cursor-pointer disabled:opacity-50"
                          >
                            {generatingRandom ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5 text-accent" />
                            )}
                            <span>{t('randomMailbox')}</span>
                          </button>
                          <Dropdown>
                            <DropdownTrigger asChild>
                              <button
                                type="button"
                                disabled={generatingRandom}
                                aria-label={t('ttlLabel')}
                                className="inline-flex items-center border-l border-line-strong px-2 text-fg-3 transition-colors hover:bg-surface-2 hover:text-fg cursor-pointer disabled:opacity-50"
                              >
                                <ChevronDown className="h-3.5 w-3.5" />
                              </button>
                            </DropdownTrigger>
                            <DropdownContent align="start">
                              <DropdownLabel>
                                {t('randomMailbox')} · {t('ttlLabel')}
                              </DropdownLabel>
                              {TTL_PRESETS.map((p) => (
                                <DropdownItem key={p.minutes} onSelect={() => handleQuickRandom(p.minutes)}>
                                  <Sparkles className="h-4 w-4 text-accent" />
                                  <span>{lang === 'zh' ? p.zh : p.en}</span>
                                </DropdownItem>
                              ))}
                              <DropdownSeparator />
                              <DropdownItem onSelect={() => setCreateOpen(true)}>
                                <Plus className="h-4 w-4 text-fg-3" />
                                <span>{t('customMailbox')}</span>
                              </DropdownItem>
                            </DropdownContent>
                          </Dropdown>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* 邮件列表 */}
              <div className="flex-1 overflow-y-auto py-2">
                {loadingEmails && emails.length === 0 ? (
                  <div className="space-y-1 px-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div key={n} className="flex gap-3 rounded-2xl px-3 py-3">
                        <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-surface-3" />
                        <div className="flex-1 space-y-2 pt-0.5">
                          <div className="flex justify-between gap-4">
                            <div className="h-3 w-28 animate-pulse rounded-full bg-surface-3" />
                            <div className="h-3 w-10 animate-pulse rounded-full bg-surface-2" />
                          </div>
                          <div className="h-3 w-3/4 animate-pulse rounded-full bg-surface-3" />
                          <div className="h-2.5 w-11/12 animate-pulse rounded-full bg-surface-2" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : emails.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center px-8 py-12 text-center">
                    <div className="relative mb-4 flex h-14 w-14 items-center justify-center">
                      {wsConnected && (
                        <motion.span
                          aria-hidden="true"
                          animate={{ scale: [1, 1.5], opacity: [0.5, 0] }}
                          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeOut' }}
                          className="absolute inset-0 rounded-full bg-accent-tint"
                        />
                      )}
                      <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-accent-soft text-accent">
                        <Inbox className="h-6 w-6" strokeWidth={1.6} />
                      </div>
                    </div>
                    <h3 className="text-[13px] font-semibold text-fg">{t('emptyInboxTitle')}</h3>
                    <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-fg-3">
                      {t('emptyInboxDesc')}
                    </p>
                  </div>
                ) : (
                  <div className="px-2">
                    <AnimatePresence initial={false}>
                      {emails.map((item) => {
                        const selected = item.emailId === selectedEmailId
                        const unread = item.unread === 0 && tab === 'inbox'
                        const summary = stripHtmlSummary(item.content, item.text)
                        const codeCopied = copiedCodeEmailId === item.emailId

                        return (
                          <motion.div
                            key={item.emailId}
                            data-email-id={item.emailId}
                            layout="position"
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.18 }}
                            onClick={() => handleSelectEmail(item)}
                            className={cn(
                              'group relative mb-0.5 flex cursor-pointer select-none gap-2.5 rounded-xl px-3 py-2.5 transition-colors',
                              selected ? 'bg-accent-soft' : 'hover:bg-surface-2'
                            )}
                          >
                            {unread && (
                              <span className="absolute left-1 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-accent" />
                            )}

                            <div
                              className={cn(
                                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                                getAvatarTone(item.sendEmail)
                              )}
                            >
                              {getInitials(item.name, item.sendEmail)}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="relative flex items-center justify-between gap-2">
                                <span
                                  className={cn(
                                    'truncate text-[12.5px] leading-5',
                                    unread ? 'font-semibold text-fg' : 'font-medium text-fg-2'
                                  )}
                                >
                                  {item.name || item.sendEmail}
                                </span>

                                <div className="relative flex shrink-0 items-center gap-1.5">
                                  {Boolean(item.isStar) && (
                                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400 transition-opacity group-hover:opacity-0" />
                                  )}
                                  <span
                                    className={cn(
                                      'text-xs tabular-nums transition-opacity group-hover:opacity-0 group-focus-within:opacity-0',
                                      unread ? 'font-semibold text-accent' : 'text-fg-3'
                                    )}
                                  >
                                    {formatEmailTime(item.createTime, lang)}
                                  </span>

                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className={cn(
                                      'pointer-events-none absolute right-0 top-1/2 flex -translate-y-1/2 items-center gap-0.5 rounded-full pl-2 opacity-0 transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100',
                                      selected ? 'bg-accent-soft' : 'bg-surface-2'
                                    )}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => handleToggleStar(item)}
                                      title={t('starred')}
                                      className="rounded-full p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-amber-500 cursor-pointer"
                                    >
                                      <Star
                                        className={cn(
                                          'h-4 w-4',
                                          item.isStar && 'fill-amber-400 text-amber-400'
                                        )}
                                      />
                                    </button>
                                    {canDeleteEmail && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteEmail(item)}
                                        title={t('delete')}
                                        className="rounded-full p-1.5 text-fg-3 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400 cursor-pointer"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="mt-0.5 flex items-center gap-1.5">
                                <span
                                  className={cn(
                                    'truncate text-[12.5px] leading-5',
                                    unread ? 'font-semibold text-fg' : 'text-fg'
                                  )}
                                >
                                  {item.subject || t('noSubject')}
                                </span>
                              </div>

                              {summary && (
                                <p className="line-clamp-1 text-xs leading-5 text-fg-3">
                                  {summary}
                                </p>
                              )}

                              {item.code && (
                                <button
                                  type="button"
                                  onClick={(e) => handleCopyCodeDirect(e, item)}
                                  title={t('copyCode')}
                                  className={cn(
                                    'mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs font-semibold tracking-wider transition-colors active:scale-95 cursor-pointer',
                                    codeCopied
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                                      : 'border-accent/25 bg-surface text-accent-ink hover:border-accent/50 hover:bg-accent-soft'
                                  )}
                                >
                                  {codeCopied ? (
                                    <Check className="h-3 w-3" />
                                  ) : (
                                    <KeyRound className="h-3 w-3" />
                                  )}
                                  <span>{item.code}</span>
                                </button>
                              )}
                            </div>
                          </motion.div>
                        )
                      })}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            </section>

            {/* 阅读区 */}
            <div className={cn('min-w-0 flex-1 overflow-hidden', selectedEmail ? 'flex' : 'hidden lg:flex')}>
              <EmailDetail
                email={selectedEmail}
                lang={lang}
                canDelete={canDeleteEmail}
                onBack={() => setSelectedEmailId(null)}
                onToggleStar={handleToggleStar}
                onDelete={handleDeleteEmail}
              />
            </div>
            </>
            )}
          </div>
        </main>
      </div>

      <CreateMailboxModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        domains={config.domainList || []}
        lang={lang}
        minEmailPrefix={config.minEmailPrefix}
        verify={addVerify}
        onCreated={(acc) => {
          setAccounts((prev) => [acc, ...prev])
          setActiveAccountId(acc.accountId)
          setTab('inbox')
        }}
      />
      {addVerify.dialog}
      <ComposeModal
        open={composeOpen}
        onOpenChange={setComposeOpen}
        fromAccount={activeAccount}
        lang={lang}
      />
    </div>
  )
}
