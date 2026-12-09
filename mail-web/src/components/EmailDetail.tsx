import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  Check,
  ClipboardCopy,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  KeyRound,
  MailOpen,
  Moon,
  Paperclip,
  Star,
  Sun,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { getAssetUrl, type EmailItem } from '@/lib/api'
import { getText, type Lang } from '@/lib/i18n'
import { useTheme } from '@/lib/theme'
import { useUiPreferences } from '@/lib/preferences'
import {
  cn,
  copyToClipboard,
  extractVerifyLink,
  formatBytes,
  formatFullDate,
  getAvatarTone,
  getInitials,
  stripHtmlSummary,
} from '@/lib/utils'
import { Button, Kbd } from '@/components/ui'
import { ShadowHtml } from '@/components/ShadowHtml'

export interface EmailDetailProps {
  email: EmailItem | null
  lang: Lang
  canDelete: boolean
  onBack?: () => void
  /** 是否始终显示返回/关闭按钮（例如在抽屉模式下） */
  alwaysShowBack?: boolean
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
  alwaysShowBack = false,
  onToggleStar,
  onDelete,
}: EmailDetailProps) {
  const t = (k: Parameters<typeof getText>[1]) => getText(lang, k)
  const { isDark } = useTheme()
  const uiPrefs = useUiPreferences()

  const [viewMode, setViewMode] = useState<'html' | 'text'>('html')
  const [paperOverride, setPaperOverride] = useState<'auto' | 'light' | 'dark' | null>(null)
  const [copiedCode, setCopiedCode] = useState(false)
  const [copiedSender, setCopiedSender] = useState(false)
  const [copiedBody, setCopiedBody] = useState(false)

  useEffect(() => {
    setCopiedCode(false)
    setCopiedSender(false)
    setCopiedBody(false)
    setPaperOverride(null)
  }, [email?.emailId])

  const effectivePaper: 'auto' | 'light' | 'dark' =
    paperOverride ?? (uiPrefs.readerTheme === 'lightPaper' ? 'light' : 'auto')

  const verifyLinkInfo = useMemo(() => {
    if (!email) return null
    const raw = extractVerifyLink(email.content, email.text)
    return parseSafeLink(raw)
  }, [email])

  if (!email) {
    const shortcuts = [
      { keys: ['J', 'K'], label: t('shortcutNavigate') },
      { keys: ['/', '⌘K'], label: t('shortcutSearch') },
      { keys: ['R'], label: t('refresh') },
    ]

    return (
      <div className="hidden flex-1 select-none flex-col items-center justify-center px-8 text-center lg:flex">
        <div className="relative mb-5">
          <div className="absolute -left-3 top-2.5 h-12 w-15 -rotate-6 rounded-2xl bg-accent-tint blur-[1px]" />
          <div className="surface-card relative flex h-14 w-16 items-center justify-center rounded-2xl">
            <MailOpen className="h-6 w-6 text-accent" strokeWidth={1.7} />
          </div>
        </div>

        <h3 className="text-[13.5px] font-semibold text-fg">{t('selectEmailHint')}</h3>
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

  const handleCopyBody = async () => {
    const plain = email.text?.trim() || stripHtmlSummary(email.content, email.text)
    if (!plain) return
    const ok = await copyToClipboard(plain)
    if (ok) {
      setCopiedBody(true)
      toast.success(t('copied'))
      window.setTimeout(() => setCopiedBody(false), 1600)
    }
  }

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-8 pt-3.5 sm:px-5">
        <motion.div
          key={email.emailId}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto flex max-w-4xl flex-col gap-3"
        >
          {/* 1. ModelProbe 风格顶部站点/发件人概览卡片 */}
          <div className="surface-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                {onBack && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={onBack}
                    className={cn('-ml-1.5 h-8 w-8 shrink-0', !alwaysShowBack && 'lg:hidden')}
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </Button>
                )}

                <div
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold shadow-sm',
                    getAvatarTone(email.sendEmail)
                  )}
                >
                  {getInitials(email.name, email.sendEmail)}
                </div>

                <div className="min-w-0 flex-1">
                  <h1 className="text-[15.5px] font-semibold leading-snug tracking-tight text-fg">
                    {email.subject || t('noSubject')}
                  </h1>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className="font-medium text-fg">{email.name || email.sendEmail}</span>
                    <button
                      type="button"
                      onClick={handleCopySender}
                      title={t('copyAddress')}
                      className="group inline-flex max-w-full items-center gap-1 rounded-md bg-surface-2/80 px-1.5 py-0.5 font-mono text-[11px] text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg cursor-pointer"
                    >
                      <span className="truncate">{email.sendEmail}</span>
                      {copiedSender ? (
                        <Check className="h-3 w-3 shrink-0 text-emerald-500" />
                      ) : (
                        <Copy className="h-2.5 w-2.5 shrink-0 opacity-60 group-hover:opacity-100" />
                      )}
                    </button>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-fg-3">
                    <span>
                      {t('to')} <span className="font-mono text-fg-2">{email.toEmail}</span>
                    </span>
                    <span className="opacity-40">·</span>
                    <span className="font-mono tabular-nums">
                      {formatFullDate(email.createTime)}
                    </span>
                  </div>
                </div>
              </div>

              {/* 右上角胶囊操作组 (ModelProbe 对比/导出/星标操作组同款) */}
              <div className="flex shrink-0 items-center gap-1.5">
                {email.code && (
                  <Button variant="primary" size="sm" onClick={handleCopyCode} className="gap-1.5">
                    {copiedCode ? <Check className="h-3.5 w-3.5" /> : <KeyRound className="h-3.5 w-3.5" />}
                    <span className="font-mono font-semibold">{email.code}</span>
                  </Button>
                )}

                <button
                  type="button"
                  onClick={handleCopyBody}
                  title={t('copyBody')}
                  className="rc-pill-btn h-8 px-2.5 text-xs"
                >
                  {copiedBody ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <ClipboardCopy className="h-3.5 w-3.5 opacity-75" />
                  )}
                  <span className="hidden sm:inline">
                    {copiedBody ? t('copied') : t('copyBody')}
                  </span>
                </button>

                {onToggleStar && (
                  <button
                    type="button"
                    onClick={() => onToggleStar(email)}
                    title={t('starred')}
                    className={cn(
                      'rc-pill-btn h-8 w-8 p-0',
                      Boolean(email.isStar) && 'border-amber-400/40 text-amber-400'
                    )}
                  >
                    <Star
                      className={cn(
                        'h-3.5 w-3.5',
                        Boolean(email.isStar) && 'fill-amber-400 text-amber-400'
                      )}
                    />
                  </button>
                )}

                {canDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete(email)}
                    title={t('delete')}
                    className="rc-pill-btn h-8 w-8 p-0 text-fg-2 hover:border-red-500/40 hover:bg-red-500/12 hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 2. 验证码与确认链接高光指标条 (ModelProbe 绿色通过率指标卡同款) */}
          {(email.code || verifyLinkInfo) && (
            <div className="surface-card overflow-hidden border-accent/25 bg-accent-soft/75">
              {email.code && (
                <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <span className="rc-squircle h-8 w-8 rounded-xl bg-gradient-to-b from-emerald-400 to-teal-600">
                      <KeyRound className="h-4 w-4 text-white" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold text-fg">{t('codeLabel')}</span>
                        <span className="rounded-full bg-emerald-500/15 px-2 py-px font-mono text-[10px] font-semibold text-emerald-500">
                          OTP
                        </span>
                      </div>
                      <div className="text-[11.5px] text-fg-3">{t('clickToCopyCode')}</div>
                    </div>
                  </div>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={handleCopyCode}
                    className={cn(
                      'group inline-flex items-center justify-between gap-3.5 rounded-xl border bg-surface py-1.5 pl-4 pr-1.5 transition-all cursor-pointer select-none',
                      copiedCode
                        ? 'border-emerald-400/50'
                        : 'border-line-strong shadow-card hover:border-accent/50'
                    )}
                  >
                    <span className="font-mono text-lg font-bold tracking-[0.22em] tabular-nums text-fg">
                      {email.code}
                    </span>
                    <span
                      className={cn(
                        'inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors',
                        copiedCode
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-accent text-white group-hover:bg-accent-hover'
                      )}
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.span
                          key={copiedCode ? 'copied' : 'copy'}
                          initial={{ opacity: 0, scale: 0.85 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.85 }}
                          transition={{ duration: 0.12 }}
                          className="inline-flex items-center gap-1"
                        >
                          {copiedCode ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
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
                    'flex flex-wrap items-center justify-between gap-3 px-4 py-2.5',
                    email.code && 'border-t border-accent/15'
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2 text-xs">
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-accent" />
                    <span className="shrink-0 font-medium text-fg">{t('verifyLinkLabel')}</span>
                    <span className="shrink-0 rounded-full border border-line bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-accent-ink">
                      {verifyLinkInfo.hostname}
                    </span>
                    <span className="hidden truncate font-mono text-[11px] text-fg-3 sm:inline">
                      {verifyLinkInfo.url}
                    </span>
                  </div>
                  <a
                    href={verifyLinkInfo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0"
                  >
                    <Button variant="primary" size="sm" className="h-7 px-3 text-xs">
                      <span>{t('openVerifyLink')}</span>
                      <ExternalLink className="h-3 w-3" />
                    </Button>
                  </a>
                </div>
              )}
            </div>
          )}

          {/* 3. 邮件正文区控制头 + 内容卡片 */}
          <div className="surface-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
              <div className="flex items-center gap-2 text-xs font-medium text-fg-2">
                <span>{viewMode === 'html' && email.content ? t('htmlView') : t('textView')}</span>
                {email.attList && email.attList.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-fg-3">
                    <Paperclip className="h-3 w-3" />
                    <span>{email.attList.length}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {isDark && email.content && viewMode === 'html' && (
                  <button
                    type="button"
                    onClick={() =>
                      setPaperOverride((prev) => {
                        const curr = prev ?? effectivePaper
                        return curr === 'light' ? 'dark' : 'light'
                      })
                    }
                    className="inline-flex h-[26px] items-center gap-1 rounded-full border border-line bg-surface-2/70 px-2.5 text-[11px] font-medium text-fg-2 transition-colors hover:text-fg cursor-pointer"
                  >
                    {effectivePaper === 'light' ? (
                      <>
                        <Moon className="h-3 w-3" />
                        <span>{t('paperAdaptive')}</span>
                      </>
                    ) : (
                      <>
                        <Sun className="h-3 w-3" />
                        <span>{t('paperLight')}</span>
                      </>
                    )}
                  </button>
                )}

                {email.content && (
                  <div role="tablist" aria-label="Message view mode" className="seg-track">
                    {(
                      [
                        { id: 'html' as const, label: t('htmlView'), Icon: Code2 },
                        { id: 'text' as const, label: t('textView'), Icon: FileText },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={viewMode === id}
                        data-active={viewMode === id}
                        onClick={() => setViewMode(id)}
                        className="seg-item h-[24px] px-2.5 text-[11.5px]"
                      >
                        <Icon className="h-3 w-3" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 sm:p-5">
              {email.content && viewMode === 'html' ? (
                <ShadowHtml html={email.content} forcePaper={effectivePaper} />
              ) : (
                <pre className="whitespace-pre-wrap break-words font-sans text-[13.5px] leading-relaxed text-fg">
                  {email.text || '(Empty)'}
                </pre>
              )}
            </div>
          </div>

          {/* 4. 附件列表卡片 */}
          {email.attList && email.attList.length > 0 && (
            <div className="surface-card p-4">
              <div className="mb-3 flex items-center gap-1.5 text-[12.5px] font-semibold text-fg-2">
                <Paperclip className="h-3.5 w-3.5 text-accent" />
                <span>
                  {t('attachments')} · {email.attList.length}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {email.attList.map((att) => (
                  <a
                    key={att.attId}
                    href={getAssetUrl(att.key)}
                    download={att.filename}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center gap-3 rounded-xl border border-line bg-surface-2/40 px-3 py-2.5 transition-all hover:border-accent/40 hover:bg-accent-soft"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface text-fg-2 shadow-sm transition-colors group-hover:text-accent">
                      <FileText className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-medium text-fg">
                        {att.filename}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-fg-3">
                        {formatBytes(att.size)}
                      </div>
                    </div>
                    <Download className="h-4 w-4 shrink-0 text-fg-3 transition-colors group-hover:text-accent" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  )
}
