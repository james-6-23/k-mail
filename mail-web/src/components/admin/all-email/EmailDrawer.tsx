import * as Dialog from '@radix-ui/react-dialog'
import { AnimatePresence, motion } from 'motion/react'
import { AtSign, CircleUser, Info, Loader2, X } from 'lucide-react'
import { EmailDetail } from '@/components/EmailDetail'
import type { Lang } from '@/lib/i18n'
import type { EmailTranslator } from '@/lib/translate'
import type { AllEmailT } from '../AllEmailPage'
import { recipientAddresses, StatusBadges, type AdminEmail } from './shared'

/** 右侧抽屉：头部展示管理员关心的元信息，正文复用 EmailDetail */
export function EmailDrawer({
  open,
  onOpenChange,
  row,
  email,
  loading,
  lang,
  tt,
  canDelete,
  onDelete,
  onTranslate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 列表中的摘要行，加载完整内容前先用于头部展示 */
  row: AdminEmail | null
  /** 完整邮件（含正文与附件） */
  email: AdminEmail | null
  loading: boolean
  lang: Lang
  tt: AllEmailT
  canDelete: boolean
  onDelete: (email: AdminEmail) => void
  onTranslate?: EmailTranslator
}) {
  const meta = email || row

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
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
            <Dialog.Content forceMount aria-describedby={undefined} className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[920px] focus:outline-none sm:p-2">
              <motion.div
                initial={{ x: 48, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 32, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.9 }}
                className="flex min-w-0 flex-1 flex-col overflow-hidden bg-surface shadow-pop sm:rounded-2xl"
              >

                <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line bg-surface-2/60 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Dialog.Title className="text-[13px] font-semibold text-fg">{tt('detailTitle')}</Dialog.Title>
                      {meta && <StatusBadges email={meta} tt={tt} />}
                      {meta && <span className="text-xs tabular-nums text-fg-3">#{meta.emailId}</span>}
                    </div>
                    {meta && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-3">
                        <span className="inline-flex min-w-0 items-center gap-1">
                          <CircleUser className="h-3.5 w-3.5 shrink-0" />
                          <span className="shrink-0">{tt('colUser')}:</span>
                          <span className="truncate text-fg-2">{meta.userEmail || tt('noUser')}</span>
                        </span>
                        <span className="inline-flex min-w-0 items-center gap-1">
                          <AtSign className="h-3.5 w-3.5 shrink-0" />
                          <span className="shrink-0">{tt('colTo')}:</span>
                          <span className="truncate text-fg-2">{recipientAddresses(meta).join(', ') || '—'}</span>
                        </span>
                      </div>
                    )}
                    {meta?.message && (
                      <div className="flex items-start gap-1 text-xs text-amber-700 dark:text-amber-300">
                        <Info className="mt-px h-3.5 w-3.5 shrink-0" />
                        <span className="break-all">{meta.message}</span>
                      </div>
                    )}
                  </div>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      title={tt('close')}
                      className="-mr-1 shrink-0 rounded-full p-2 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </Dialog.Close>
                </div>

                <div className="flex min-h-0 flex-1 flex-col">
                  {loading || !email ? (
                    <div className="flex flex-1 items-center justify-center">
                      {loading ? (
                        <Loader2 className="h-6 w-6 animate-spin text-accent" />
                      ) : (
                        <span className="text-[13px] text-fg-3">{tt('notFound')}</span>
                      )}
                    </div>
                  ) : (
                    <EmailDetail
                      email={email}
                      lang={lang}
                      canDelete={canDelete}
                      onDelete={() => onDelete(email)}
                      onTranslate={onTranslate}
                    />
                  )}
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  )
}
