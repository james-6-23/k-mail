import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { FileText, HardDrive, PenSquare, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { MAX_DRAFTS, deleteDrafts, type MailDraft } from '@/lib/drafts'
import { getText, type Lang } from '@/lib/i18n'
import { cn, formatEmailTime, getMailboxMonogram, getMailboxSquircleTone } from '@/lib/utils'
import { Button } from '@/components/ui'

function toUtcString(ms: number) {
  return new Date(ms).toISOString()
}

export function DraftsPanel({
  drafts,
  userId,
  lang,
  searchQuery,
  onOpen,
  onCompose,
}: {
  drafts: MailDraft[]
  userId: number
  lang: Lang
  searchQuery: string
  onOpen: (draft: MailDraft) => void
  onCompose: () => void
}) {
  const t = (k: Parameters<typeof getText>[1]) => getText(lang, k)
  const [confirmClear, setConfirmClear] = useState(false)

  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return drafts
    return drafts.filter((d) =>
      [d.subject, d.body, d.fromEmail, ...d.recipients].some((v) => v.toLowerCase().includes(q))
    )
  }, [drafts, searchQuery])

  // 接近上限时提示：超出后最旧的草稿会被丢弃
  const nearLimit = drafts.length >= MAX_DRAFTS - 20

  const remove = (draft: MailDraft) => {
    deleteDrafts(userId, [draft.id])
    toast(t('draftDeleted'))
  }

  const clearAll = () => {
    if (!confirmClear) {
      setConfirmClear(true)
      return
    }
    deleteDrafts(
      userId,
      drafts.map((d) => d.id)
    )
    setConfirmClear(false)
  }

  if (drafts.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 select-none flex-col items-center justify-center px-8 text-center">
        <div className="relative mb-5">
          <div className="absolute -left-3 top-2.5 h-12 w-15 -rotate-6 rounded-2xl bg-accent-tint blur-[1px]" />
          <div className="surface-card relative flex h-14 w-16 items-center justify-center rounded-2xl">
            <FileText className="h-6 w-6 text-accent" strokeWidth={1.7} />
          </div>
        </div>
        <h3 className="text-[13.5px] font-semibold text-fg">{t('draftsEmptyTitle')}</h3>
        <p className="mt-1 max-w-xs text-xs leading-relaxed text-fg-3">{t('draftsEmptyDesc')}</p>
        <Button variant="primary" size="sm" className="mt-5" onClick={onCompose}>
          <PenSquare className="h-3.5 w-3.5" />
          <span>{t('compose')}</span>
        </Button>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-2 pt-3">
        <span
          className={cn(
            'inline-flex items-center gap-1.5 text-[11.5px]',
            nearLimit ? 'text-amber-600 dark:text-amber-400' : 'text-fg-3'
          )}
          title={t('draftsLocalNote').replace('{n}', String(MAX_DRAFTS))}
        >
          <HardDrive className="h-3.5 w-3.5" />
          {t('draftLocalHint')}
          {nearLimit && <span className="tabular-nums">· {drafts.length} / {MAX_DRAFTS}</span>}
        </span>
        <button
          type="button"
          onClick={clearAll}
          onBlur={() => setConfirmClear(false)}
          className={cn(
            'rc-pill-btn h-7 px-2.5 text-[11.5px]',
            confirmClear && 'border-red-500/30 bg-red-500/10 text-red-500 hover:bg-red-500/18'
          )}
        >
          <Trash2 className="h-3 w-3" />
          <span>{confirmClear ? t('draftsClearConfirm') : t('draftsClear')}</span>
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3">
        <div className="mx-auto max-w-4xl space-y-1.5">
          <AnimatePresence initial={false}>
            {visible.map((d) => {
              const [first, ...rest] = d.recipients
              const from = d.fromEmail.split('@')[0]
              const snippet = d.body.replace(/\s+/g, ' ').trim()
              return (
                <motion.div
                  key={d.id}
                  layout="position"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0, marginTop: 0 }}
                  transition={{ duration: 0.16 }}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpen(d)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onOpen(d)
                  }}
                  title={t('draftContinue')}
                  className="group relative flex cursor-pointer items-start gap-3 overflow-hidden rounded-xl border border-line/60 bg-surface/45 px-3.5 py-3 outline-none transition-all hover:border-line-strong hover:bg-surface-2/75 focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[10.5px] font-bold',
                      getMailboxSquircleTone(d.fromEmail)
                    )}
                    title={d.fromEmail}
                  >
                    {getMailboxMonogram(from)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-1.5 text-[12.5px]">
                        <span className="shrink-0 rounded-md bg-amber-500/12 px-1.5 text-[10.5px] font-semibold leading-4.5 text-amber-600 dark:text-amber-400">
                          {t('draftTag')}
                        </span>
                        <span className={cn('truncate font-mono', first ? 'text-fg' : 'text-fg-3')}>
                          {first || t('draftNoRecipient')}
                        </span>
                        {rest.length > 0 && (
                          <span className="shrink-0 rounded-full bg-surface-2 px-1.5 font-mono text-[10.5px] text-fg-3">
                            +{rest.length}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-fg-3 transition-opacity group-hover:opacity-0">
                        {formatEmailTime(toUtcString(d.updatedAt), lang)}
                      </span>
                    </div>
                    <div className={cn('mt-0.5 truncate text-[13px]', d.subject.trim() ? 'font-medium text-fg' : 'text-fg-3')}>
                      {d.subject.trim() || t('noSubject')}
                    </div>
                    {snippet && <p className="mt-0.5 line-clamp-1 text-[12px] text-fg-3">{snippet}</p>}
                    <div className="mt-1 truncate font-mono text-[10.5px] text-fg-3/80">{d.fromEmail}</div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      remove(d)
                    }}
                    title={t('delete')}
                    aria-label={t('delete')}
                    className="absolute right-2.5 top-2.5 rounded-lg border border-line bg-surface p-1.5 text-fg-3 opacity-0 shadow-sm transition-all hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-500 group-hover:opacity-100 group-focus-within:opacity-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
