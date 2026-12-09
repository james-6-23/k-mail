import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  KeyRound,
  MailOpen,
  Paperclip,
  Star,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { getAssetUrl, type EmailItem } from '@/lib/api'
import { getText, type Lang } from '@/lib/i18n'
import {
  cn,
  copyToClipboard,
  extractVerifyLink,
  formatBytes,
  formatFullDate,
  getAvatarTone,
  getInitials,
} from '@/lib/utils'
import { Button, Kbd } from '@/components/ui'
import { ShadowHtml } from '@/components/ShadowHtml'

export interface EmailDetailProps {
  email: EmailItem | null
  lang: Lang
  canDelete: boolean
  onBack?: () => void
  /** 不传则不显示星标按钮 */
  onToggleStar?: (email: EmailItem) => void
  onDelete: (email: EmailItem) => void
}

function parseSafeLink(raw: string): { url: string; hostname: string } | null {
  if (!raw) return null
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return {
      url: parsed.toString(),
      hostname: parsed.hostname.replace(/^www\./, ''),
    }
  } catch {
    return null
  }
}

export function EmailDetail({
  email,
  lang,
  canDelete,
  onBack,
  onToggleStar,
  onDelete,
}: EmailDetailProps) {
  const t = (k: Parameters<typeof getText>[1]) => getText(lang, k)
  const [viewMode, setViewMode] = useState<'html' | 'text'>('html')
  const [copiedCode, setCopiedCode] = useState(false)
  const [copiedSender, setCopiedSender] = useState(false)

  useEffect(() => {
    setCopiedCode(false)
    setCopiedSender(false)
  }, [email?.emailId])

  const verifyLinkInfo = useMemo(() => {
    if (!email) return null
    const raw = extractVerifyLink(email.content, email.text)
    return parseSafeLink(raw)
  }, [email])

  if (!email) {
    const shortcuts = [
      { keys: ['J', 'K'], label: t('shortcutNavigate') },
      { keys: ['/'], label: t('shortcutSearch') },
      { keys: ['R'], label: t('refresh') },
    ]

    return (
      <div className="hidden flex-1 select-none flex-col items-center justify-center px-8 text-center lg:flex">
        <div className="relative mb-5">
          <div className="absolute -left-2.5 top-2.5 h-11 w-14 -rotate-6 rounded-xl bg-accent-soft" />
          <div className="relative flex h-14 w-16 items-center justify-center rounded-xl border border-line bg-surface shadow-card">
            <MailOpen className="h-6 w-6 text-accent" strokeWidth={1.6} />
          </div>
        </div>

        <h3 className="text-[13px] font-semibold text-fg">{t('selectEmailHint')}</h3>
        <p className="mt-1 max-w-xs text-xs leading-relaxed text-fg-3">{t('selectEmailSub')}</p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
          {shortcuts.map((item) => (
            <div key={item.label} className="flex items-center gap-2 text-xs text-fg-3">
              <span className="inline-flex items-center gap-1">
                {item.keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </span>
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  const handleCopyCode = async () => {
    if (!email.code) return
    const ok = await copyToClipboard(email.code)
    if (ok) {
      setCopiedCode(true)
      toast.success(`${t('copied')}: ${email.code}`)
      window.setTimeout(() => setCopiedCode(false), 1800)
    }
  }

  const handleCopySender = async () => {
    if (!email.sendEmail) return
    const ok = await copyToClipboard(email.sendEmail)
    if (ok) {
      setCopiedSender(true)
      toast.success(`${t('copied')}: ${email.sendEmail}`)
      window.setTimeout(() => setCopiedSender(false), 1800)
    }
  }

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      {/* 工具栏 */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line px-3">
        <div className="flex items-center gap-0.5">
          {onBack && (
            <Button variant="ghost" size="icon" onClick={onBack} className="lg:hidden">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          )}
          {onToggleStar && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onToggleStar(email)}
              title={t('starred')}
              className={cn(email.isStar && 'text-amber-500 hover:text-amber-500')}
            >
              <Star className={cn('h-[18px] w-[18px]', email.isStar && 'fill-amber-400 text-amber-400')} />
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onDelete(email)}
              title={t('delete')}
              className="hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
            >
              <Trash2 className="h-[18px] w-[18px]" />
            </Button>
          )}
        </div>

        {email.content && (
          <div
            role="tablist"
            aria-label="Message view mode"
            className="inline-flex items-center rounded-full bg-surface-2 p-1"
          >
            {(
              [
                { id: 'html' as const, label: t('htmlView'), Icon: Code2 },
                { id: 'text' as const, label: t('textView'), Icon: FileText },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = viewMode === id
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(id)}
                  className={cn(
                    'relative z-10 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer select-none',
                    active ? 'text-fg' : 'text-fg-3 hover:text-fg'
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="email-detail-view-mode"
                      transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                      className="absolute inset-0 -z-10 rounded-full bg-surface shadow-card"
                    />
                  )}
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              )
            })}
          </div>
        )}
      </header>

      <div className="flex-1 overflow-y-auto">
        <motion.div
          key={email.emailId}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="px-5 pb-10 pt-5 sm:px-7"
        >
          <div className="mx-auto max-w-3xl">
            <h1 className="text-[17px] font-semibold leading-snug tracking-tight text-fg">
              {email.subject || t('noSubject')}
            </h1>

            {/* 发件人 */}
            <div className="mt-4 flex items-start gap-3">
              <div
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                  getAvatarTone(email.sendEmail)
                )}
              >
                {getInitials(email.name, email.sendEmail)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                    <span className="truncate text-sm font-semibold text-fg">
                      {email.name || email.sendEmail}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySender}
                      title={t('copyAddress')}
                      className="group inline-flex max-w-full items-center gap-1 truncate text-xs text-fg-3 transition-colors hover:text-fg cursor-pointer"
                    >
                      <span className="truncate">&lt;{email.sendEmail}&gt;</span>
                      {copiedSender ? (
                        <Check className="h-3 w-3 shrink-0 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
                      )}
                    </button>
                  </div>
                  <span className="shrink-0 text-xs tabular-nums text-fg-3">
                    {formatFullDate(email.createTime)}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-xs text-fg-3">
                  {t('to')} <span className="text-fg-2">{email.toEmail}</span>
                </div>
              </div>
            </div>

            {/* 验证码 / 验证链接 */}
            {(email.code || verifyLinkInfo) && (
              <div className="mt-6 overflow-hidden rounded-2xl border border-accent/15 bg-accent-soft">
                {email.code && (
                  <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface text-accent shadow-card">
                        <KeyRound className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-fg">{t('codeLabel')}</div>
                        <div className="text-xs text-fg-3">{t('clickToCopyCode')}</div>
                      </div>
                    </div>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={handleCopyCode}
                      className={cn(
                        'group inline-flex items-center justify-between gap-4 rounded-xl border bg-surface py-2 pl-5 pr-2 transition-all cursor-pointer select-none',
                        copiedCode
                          ? 'border-emerald-300 dark:border-emerald-500/40'
                          : 'border-transparent shadow-card hover:border-accent/40'
                      )}
                    >
                      <span className="font-mono text-xl font-bold tracking-[0.22em] tabular-nums text-fg">
                        {email.code}
                      </span>
                      <span
                        className={cn(
                          'inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-medium transition-colors',
                          copiedCode
                            ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'
                            : 'bg-accent text-white group-hover:bg-accent-hover'
                        )}
                      >
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.span
                            key={copiedCode ? 'copied' : 'copy'}
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.8 }}
                            transition={{ duration: 0.12 }}
                            className="inline-flex items-center gap-1"
                          >
                            {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                            <span>{copiedCode ? t('copied') : t('copyCode')}</span>
                          </motion.span>
                        </AnimatePresence>
                      </span>
                    </motion.button>
                  </div>
                )}

                {verifyLinkInfo && (
                  <div
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5',
                      email.code && 'border-t border-accent/10'
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2 text-xs">
                      <ExternalLink className="h-4 w-4 shrink-0 text-accent" />
                      <span className="shrink-0 font-medium text-fg">{t('verifyLinkLabel')}</span>
                      <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 font-medium text-accent-ink">
                        {verifyLinkInfo.hostname}
                      </span>
                      <span className="hidden truncate text-fg-3 sm:inline">{verifyLinkInfo.url}</span>
                    </div>
                    <a href={verifyLinkInfo.url} target="_blank" rel="noopener noreferrer" className="shrink-0">
                      <Button variant="primary" size="sm">
                        <span>{t('openVerifyLink')}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* 正文 */}
            <div className="mt-6">
              {email.content && viewMode === 'html' ? (
                <ShadowHtml html={email.content} />
              ) : (
                <pre className="whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed text-fg">
                  {email.text || '(Empty)'}
                </pre>
              )}
            </div>

            {/* 附件 */}
            {email.attList && email.attList.length > 0 && (
              <div className="mt-8 border-t border-line pt-5">
                <div className="mb-3 flex items-center gap-1.5 text-[13px] font-medium text-fg-2">
                  <Paperclip className="h-4 w-4" />
                  <span>
                    {t('attachments')} · {email.attList.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {email.attList.map((att) => (
                    <a
                      key={att.attId}
                      href={getAssetUrl(att.key)}
                      download={att.filename}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center gap-3 rounded-2xl border border-line px-3 py-2.5 transition-all hover:border-accent/40 hover:bg-accent-soft"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-fg-3 transition-colors group-hover:bg-surface group-hover:text-accent">
                        <FileText className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-medium text-fg">{att.filename}</div>
                        <div className="text-[11px] tabular-nums text-fg-3">{formatBytes(att.size)}</div>
                      </div>
                      <Download className="h-4 w-4 shrink-0 text-fg-3 transition-colors group-hover:text-accent" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  )
}
