import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  Inbox,
  KeyRound,
  Languages,
  Link2Off,
  Loader2,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sun,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  ApiError,
  api,
  shareApi,
  type EmailItem,
  type SharedInboxData,
  type SharedMailContent,
  type SharedMailSummary,
} from '@/lib/api'
import { getText, type Lang } from '@/lib/i18n'
import { useTheme } from '@/lib/theme'
import { cn, copyToClipboard, formatEmailTime, getAvatarTone, getInitials } from '@/lib/utils'
import { BrandLogo } from '@/components/BrandLogo'
import { Button } from '@/components/ui'
import { EmailDetail } from '@/components/EmailDetail'

const TOKEN_RE = /^[a-f0-9]{64}$/
const POLL_MS = 10_000

type Status = 'loading' | 'ready' | 'invalid' | 'error'

function readToken() {
  return window.location.hash.replace(/^#/, '')
}

function toEmailItem(mail: SharedMailContent): EmailItem {
  return {
    ...mail,
    content: mail.content || '',
    text: mail.text || '',
    accountId: 0,
    userId: 0,
    recipient: '',
    type: 0,
    status: 0,
    unread: 0,
  }
}

function formatCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const days = Math.floor(total / 86400)
  const hms = [Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
  return days > 0 ? `${days}d ${hms}` : hms
}

export function SharedInboxPage({ lang, onToggleLang }: { lang: Lang; onToggleLang: () => void }) {
  const t = useCallback((k: Parameters<typeof getText>[1]) => getText(lang, k), [lang])
  const { isDark, toggleQuick } = useTheme()

  const [token, setToken] = useState(readToken)
  const [status, setStatus] = useState<Status>('loading')
  const [data, setData] = useState<SharedInboxData | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [copied, setCopied] = useState<string | null>(null)
  const [freshIds, setFreshIds] = useState<Set<number>>(() => new Set())
  const [siteTitle, setSiteTitle] = useState('K-Mail')

  const [readerOpen, setReaderOpen] = useState(false)
  const [reading, setReading] = useState<EmailItem | null>(null)
  const [readerLoading, setReaderLoading] = useState(false)

  const dataRef = useRef<SharedInboxData | null>(null)
  const epochRef = useRef(0)
  const busyRef = useRef(false)
  const contentCache = useRef(new Map<number, EmailItem>())
  dataRef.current = data

  useEffect(() => {
    const onHash = () => setToken(readToken())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    api
      .getWebsiteConfig()
      .then((cfg) => {
        if (cfg?.title) setSiteTitle(cfg.title)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    document.title = `${t('shareInbox')} · ${siteTitle}`
  }, [siteTitle, t])

  const fail = useCallback((err: unknown, initial: boolean) => {
    if (err instanceof ApiError && err.code === 404) {
      setStatus('invalid')
      setData(null)
      setReaderOpen(false)
      return
    }
    if (initial) setStatus('error')
  }, [])

  const loadFirstPage = useCallback(async () => {
    const epoch = ++epochRef.current
    try {
      const next = await shareApi.read(token)
      if (epoch !== epochRef.current) return
      setData(next)
      setStatus('ready')
      setUpdatedAt(Date.now())
    } catch (err) {
      if (epoch === epochRef.current) fail(err, true)
    }
  }, [token, fail])

  // 只拉比当前最新一封更新的邮件；一次到达超过一页时整页重载。
  const poll = useCallback(async () => {
    const current = dataRef.current
    if (busyRef.current) return
    if (!current || current.list.length === 0) {
      busyRef.current = true
      setRefreshing(true)
      try {
        await loadFirstPage()
      } finally {
        busyRef.current = false
        setRefreshing(false)
      }
      return
    }

    busyRef.current = true
    setRefreshing(true)
    const epoch = epochRef.current
    try {
      const newest = current.list[0].emailId
      const next = await shareApi.read(token, { after: newest })
      if (epoch !== epochRef.current) return
      if (next.hasMore) {
        await loadFirstPage()
        return
      }
      setData((prev) => {
        if (!prev) return prev
        const known = new Set(prev.list.map((m) => m.emailId))
        const added = next.list.filter((m) => !known.has(m.emailId))
        return { ...prev, email: next.email, expiresAt: next.expiresAt, list: [...added, ...prev.list] }
      })
      if (next.list.length > 0) {
        setFreshIds((prev) => new Set([...prev, ...next.list.map((m) => m.emailId)]))
        const first = next.list[0]
        toast.success(first.subject || t('noSubject'), {
          description: first.name || first.sendEmail,
        })
      }
      setStatus('ready')
      setUpdatedAt(Date.now())
    } catch (err) {
      if (epoch === epochRef.current) fail(err, false)
    } finally {
      busyRef.current = false
      setRefreshing(false)
    }
  }, [token, loadFirstPage, fail, t])

  useEffect(() => {
    setData(null)
    setFreshIds(new Set())
    contentCache.current.clear()
    if (!TOKEN_RE.test(token)) {
      setStatus('invalid')
      return
    }
    setStatus('loading')
    void loadFirstPage()
  }, [token, loadFirstPage])

  useEffect(() => {
    if (status !== 'ready') return
    const timer = window.setInterval(() => {
      if (!document.hidden) void poll()
    }, POLL_MS)
    const onVisible = () => {
      if (!document.hidden) void poll()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [status, poll])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (data && status === 'ready' && now >= data.expiresAt) {
      setStatus('invalid')
      setData(null)
      setReaderOpen(false)
    }
  }, [now, data, status])

  const loadMore = async () => {
    const current = dataRef.current
    if (!current?.hasMore || current.nextCursor == null || loadingMore) return
    setLoadingMore(true)
    const epoch = epochRef.current
    try {
      const next = await shareApi.read(token, { before: current.nextCursor })
      if (epoch !== epochRef.current) return
      setData((prev) => {
        if (!prev) return prev
        const known = new Set(prev.list.map((m) => m.emailId))
        return {
          ...prev,
          list: [...prev.list, ...next.list.filter((m) => !known.has(m.emailId))],
          hasMore: next.hasMore,
          nextCursor: next.nextCursor,
        }
      })
    } catch (err) {
      fail(err, false)
      if (!(err instanceof ApiError && err.code === 404)) toast.error(t('shareTryAgain'))
    } finally {
      setLoadingMore(false)
    }
  }

  const openMail = async (item: SharedMailSummary) => {
    setFreshIds((prev) => {
      if (!prev.has(item.emailId)) return prev
      const next = new Set(prev)
      next.delete(item.emailId)
      return next
    })
    const cached = contentCache.current.get(item.emailId)
    setReaderOpen(true)
    if (cached) {
      setReading(cached)
      setReaderLoading(false)
      return
    }
    setReading(null)
    setReaderLoading(true)
    try {
      const mail = toEmailItem(await shareApi.content(token, item.emailId))
      contentCache.current.set(item.emailId, mail)
      setReading(mail)
    } catch (err) {
      fail(err, false)
      if (!(err instanceof ApiError && err.code === 404)) toast.error(t('shareTryAgain'))
      setReaderOpen(false)
    } finally {
      setReaderLoading(false)
    }
  }

  const copy = async (value: string, key: string) => {
    if (!(await copyToClipboard(value))) return
    setCopied(key)
    toast.success(`${t('copied')}: ${value}`)
    window.setTimeout(() => setCopied((prev) => (prev === key ? null : prev)), 1800)
  }

  const remaining = data ? data.expiresAt - now : 0
  const pill =
    status === 'ready'
      ? { cls: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', label: t('liveConnected') }
      : status === 'loading'
        ? { cls: 'border-line bg-surface-2 text-fg-3', label: t('liveConnecting') }
        : { cls: 'border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400', label: t('shareUnavailableTitle') }

  return (
    <div className="app-frame flex h-full w-full flex-col overflow-hidden">
      <header className="app-topbar shrink-0">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandLogo className="h-7 w-7 rounded-lg" />
            <span className="truncate text-[15px] font-semibold text-fg">{siteTitle}</span>
            <span className="hidden h-4 w-px bg-line-strong sm:block" />
            <span className="hidden text-[12.5px] text-fg-3 sm:block">{t('shareInbox')}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className={cn('hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium sm:inline-flex', pill.cls)}>
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {pill.label}
            </span>
            <Button variant="ghost" size="icon" onClick={onToggleLang} title={lang === 'zh' ? 'English' : '中文'} className="h-8 w-8">
              <Languages className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={toggleQuick} className="h-8 w-8">
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-5xl px-4 pb-10 pt-6 sm:px-6 sm:pt-10">
          {status === 'loading' && (
            <StateCard icon={<Loader2 className="h-7 w-7 animate-spin" />} title={t('shareLoading')} />
          )}

          {status === 'invalid' && (
            <StateCard
              icon={<Link2Off className="h-7 w-7" />}
              title={t('shareUnavailableTitle')}
              desc={t('shareUnavailableHint')}
            />
          )}

          {status === 'error' && (
            <StateCard icon={<RefreshCw className="h-7 w-7" />} title={t('shareLoadFailed')} desc={t('shareTryAgain')}>
              <Button
                variant="secondary"
                className="mt-5"
                onClick={() => {
                  setStatus('loading')
                  void loadFirstPage()
                }}
              >
                <RefreshCw className="h-4 w-4" />
                <span>{t('refresh')}</span>
              </Button>
            </StateCard>
          )}

          {status === 'ready' && data && (
            <>
              <section className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <div className="text-[11.5px] font-medium uppercase tracking-wider text-fg-3">{t('shareMailboxLabel')}</div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <h1 className="min-w-0 break-all font-mono text-[22px] font-semibold tracking-tight text-fg sm:text-[26px]">
                      {data.email}
                    </h1>
                    <button
                      type="button"
                      onClick={() => copy(data.email, 'address')}
                      title={t('copyAddress')}
                      className="rc-pill-btn h-8 w-8 shrink-0 p-0"
                    >
                      {copied === 'address' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <p className="mt-1.5 max-w-xl text-[12.5px] leading-relaxed text-fg-3">{t('shareMailboxHint')}</p>
                </div>
                <Button variant="secondary" onClick={() => void poll()} disabled={refreshing} className="shrink-0 self-start sm:self-end">
                  <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
                  <span>{t('refresh')}</span>
                </Button>
              </section>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
                <section className="min-w-0">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-[13.5px] font-semibold text-fg">
                      <Inbox className="h-4 w-4 text-accent" />
                      {t('inbox')}
                      <span className="rounded-md bg-surface-2 px-1.5 font-mono text-[11px] font-medium text-fg-3">
                        {data.list.length}
                      </span>
                    </h2>
                    <span className="text-[11.5px] text-fg-3">
                      {t('shareUpdatedAt')} {updatedAt ? new Date(updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'}
                    </span>
                  </div>

                  {data.list.length === 0 ? (
                    <div className="surface-card flex min-h-[280px] flex-col items-center justify-center px-6 py-10 text-center">
                      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                        <Inbox className="h-6 w-6" />
                      </span>
                      <h3 className="text-[15px] font-semibold text-fg">{t('shareWaiting')}</h3>
                      <p className="mt-1 text-[12.5px] text-fg-3">{t('shareWaitingHint')}</p>
                      <span className="mt-5 inline-flex items-center gap-1.5 text-[11.5px] text-fg-3">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                        {t('shareAutoRefresh')}
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {data.list.map((item, index) => (
                        <div key={item.emailId}>
                          {index === 1 && (
                            <div className="mb-2 mt-4 text-[11.5px] font-medium text-fg-3">{t('shareEarlier')}</div>
                          )}
                          <MailCard
                            item={item}
                            latest={index === 0}
                            fresh={freshIds.has(item.emailId)}
                            copied={copied === `code-${item.emailId}`}
                            lang={lang}
                            t={t}
                            onOpen={() => openMail(item)}
                            onCopyCode={() => copy(item.code, `code-${item.emailId}`)}
                          />
                        </div>
                      ))}
                      {data.hasMore && (
                        <Button variant="secondary" onClick={loadMore} disabled={loadingMore} className="mt-2 w-full">
                          {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                          <span>{loadingMore ? t('loadingMore') : t('loadMore')}</span>
                        </Button>
                      )}
                    </div>
                  )}
                </section>

                <aside className="surface-card h-fit overflow-hidden lg:mt-9">
                  <div className="p-4">
                    <div className="flex items-center gap-1.5 text-[12px] font-medium text-fg-3">
                      <Clock className="h-3.5 w-3.5" />
                      {t('shareTimeLeft')}
                    </div>
                    <div className="mt-2 font-mono text-[26px] font-semibold tabular-nums tracking-tight text-fg">
                      {formatCountdown(remaining)}
                    </div>
                    <div className="mt-1 text-[11.5px] text-fg-3">
                      {t('shareExpiresAt')} {new Date(data.expiresAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="space-y-2.5 border-t border-line p-4 text-[12px] leading-relaxed text-fg-3">
                    <div className="flex items-center gap-1.5">
                      <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                      {t('shareAutoRefresh')}
                    </div>
                    <div className="flex items-start gap-1.5">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {t('shareHolderNote')}
                    </div>
                  </div>
                </aside>
              </div>
            </>
          )}
        </div>
      </main>

      <Dialog.Root open={readerOpen} onOpenChange={setReaderOpen}>
        <AnimatePresence>
          {readerOpen && (
            <Dialog.Portal forceMount>
              <Dialog.Overlay asChild forceMount>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="fixed inset-0 z-50 bg-slate-900/25 backdrop-blur-[2px] dark:bg-black/55"
                />
              </Dialog.Overlay>
              <Dialog.Content
                forceMount
                aria-describedby={undefined}
                className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[920px] focus:outline-none sm:p-2"
              >
                <motion.div
                  initial={{ x: 48, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: 32, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.9 }}
                  className="flex min-w-0 flex-1 flex-col overflow-hidden bg-surface shadow-pop sm:rounded-2xl"
                >
                  <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-surface-2/60 px-4 py-2.5 sm:px-5">
                    <Dialog.Title className="text-[13px] font-semibold text-fg">{t('shareReadMail')}</Dialog.Title>
                    <Dialog.Close asChild>
                      <button
                        type="button"
                        title={t('close')}
                        className="-mr-1 shrink-0 rounded-full p-2 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </Dialog.Close>
                  </div>
                  <div className="flex min-h-0 flex-1 flex-col">
                    {readerLoading || !reading ? (
                      <div className="flex flex-1 items-center justify-center">
                        <Loader2 className="h-6 w-6 animate-spin text-accent" />
                      </div>
                    ) : (
                      <EmailDetail email={reading} lang={lang} canDelete={false} onDelete={() => {}} />
                    )}
                  </div>
                </motion.div>
              </Dialog.Content>
            </Dialog.Portal>
          )}
        </AnimatePresence>
      </Dialog.Root>
    </div>
  )
}

function StateCard({
  icon,
  title,
  desc,
  children,
}: {
  icon: ReactNode
  title: string
  desc?: string
  children?: ReactNode
}) {
  return (
    <div className="surface-card mx-auto mt-6 flex max-w-lg flex-col items-center px-8 py-12 text-center sm:mt-12">
      <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-line bg-surface-2 text-fg-3">
        {icon}
      </span>
      <h1 className="text-[18px] font-semibold text-fg">{title}</h1>
      {desc && <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-fg-3">{desc}</p>}
      {children}
    </div>
  )
}

function MailCard({
  item,
  latest,
  fresh,
  copied,
  lang,
  t,
  onOpen,
  onCopyCode,
}: {
  item: SharedMailSummary
  latest: boolean
  fresh: boolean
  copied: boolean
  lang: Lang
  t: (k: Parameters<typeof getText>[1]) => string
  onOpen: () => void
  onCopyCode: () => void
}) {
  return (
    <motion.article
      initial={fresh ? { opacity: 0, y: -6 } : false}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        'surface-card p-4 transition-colors',
        latest && 'border-accent/30',
        fresh && 'ring-2 ring-accent/25'
      )}
    >
      {latest && (
        <div className="mb-3 flex items-center gap-1.5 text-[11.5px] font-medium text-accent">
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {t('shareLatest')}
        </div>
      )}
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold',
            getAvatarTone(item.sendEmail)
          )}
        >
          {getInitials(item.name, item.sendEmail)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[13px] font-semibold text-fg">{item.name || item.sendEmail}</span>
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-fg-3">
              {formatEmailTime(item.createTime, lang)}
            </span>
          </div>
          {item.name && <div className="truncate font-mono text-[11px] text-fg-3">{item.sendEmail}</div>}
          <button
            type="button"
            onClick={onOpen}
            className="mt-1.5 block max-w-full text-left text-[13.5px] font-medium text-fg transition-colors hover:text-accent cursor-pointer"
          >
            {item.subject || t('noSubject')}
          </button>
          {!item.code && item.listText && (
            <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-fg-3">{item.listText}</p>
          )}
        </div>
      </div>

      {item.code && (
        <button
          type="button"
          onClick={onCopyCode}
          className={cn(
            'mt-3 flex w-full items-center justify-between gap-3 rounded-xl border px-4 transition-colors cursor-pointer',
            latest ? 'border-transparent bg-accent-soft py-3.5' : 'border-line bg-surface-2/50 py-2.5',
            copied ? 'border-emerald-400/50' : 'hover:border-accent/40'
          )}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <KeyRound className={cn('shrink-0 text-accent', latest ? 'h-4.5 w-4.5' : 'h-4 w-4')} />
            <span
              className={cn(
                'truncate font-mono font-bold tabular-nums tracking-[0.2em] text-fg',
                latest ? 'text-[26px] sm:text-[30px]' : 'text-[17px]'
              )}
            >
              {item.code}
            </span>
          </span>
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-1 text-[12px] font-medium',
              copied ? 'text-emerald-500' : 'text-fg-3'
            )}
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{copied ? t('copied') : t('copyCode')}</span>
          </span>
        </button>
      )}

      <div className="mt-2 flex justify-end">
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-medium text-fg-2 transition-colors hover:bg-surface-2 hover:text-fg cursor-pointer"
        >
          {t('shareReadMail')}
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </motion.article>
  )
}
