import { useEffect, useMemo, useState } from 'react'
import { Copy, ExternalLink, Inbox, Lock, TriangleAlert, UserRound } from 'lucide-react'
import { Button, Modal } from '@/components/ui'
import { getText, type Lang } from '@/lib/i18n'
import { closeLinkConfirm, openExternalLink, trustHost, useLinkConfirmRequest } from '@/lib/link-guard'
import { toastCopied } from '@/lib/toast'
import { copyToClipboard } from '@/lib/utils'

/** 打开外部链接前的确认小窗，全局只挂一个 */
export function LinkConfirmHost({ lang }: { lang: Lang }) {
  const t = (k: Parameters<typeof getText>[1]) => getText(lang, k)
  const request = useLinkConfirmRequest()
  const url = request?.url ?? null
  const source = request?.source
  const [remember, setRemember] = useState(false)

  useEffect(() => {
    if (url) setRemember(false)
  }, [url])

  const parsed = useMemo(() => {
    if (!url) return null
    try {
      return new URL(url)
    } catch {
      return null
    }
  }, [url])

  const open = () => {
    if (!parsed) return
    if (remember) trustHost(parsed.hostname)
    openExternalLink(parsed.href)
    closeLinkConfirm()
  }

  const copy = async () => {
    if (parsed && (await copyToClipboard(parsed.href))) toastCopied(t('copied'))
  }

  const secure = parsed?.protocol === 'https:'

  return (
    <Modal
      open={Boolean(parsed)}
      onOpenChange={(o) => !o && closeLinkConfirm()}
      title={t('linkConfirmTitle')}
      description={t('linkConfirmDesc')}
      icon={<ExternalLink className="h-5 w-5" />}
      maxWidth="max-w-md"
    >
      {parsed && (
        <>
          {(source?.mailbox || source?.senderEmail) && (
            <div className="mb-2.5 space-y-1.5 rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-[12.5px]">
              {source.mailbox && (
                <div className="flex min-w-0 items-center gap-2">
                  <Inbox className="h-3.5 w-3.5 shrink-0 text-fg-3" />
                  <span className="shrink-0 text-fg-3">{t('linkConfirmMailbox')}</span>
                  <span className="min-w-0 truncate rounded-md bg-accent-soft px-1.5 py-0.5 font-mono text-[12px] font-medium text-accent-ink">
                    {source.mailbox}
                  </span>
                </div>
              )}
              {source.senderEmail && (
                <div className="flex min-w-0 items-center gap-2">
                  <UserRound className="h-3.5 w-3.5 shrink-0 text-fg-3" />
                  <span className="shrink-0 text-fg-3">{t('linkConfirmSender')}</span>
                  <span className="min-w-0 truncate text-fg-2">
                    {source.senderName && <span className="font-medium text-fg">{source.senderName} </span>}
                    <span className="font-mono text-[12px]">{source.senderEmail}</span>
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl border border-line bg-surface-2/50 px-3.5 py-3">
            <div className="flex items-center gap-1.5">
              {secure ? (
                <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              ) : (
                <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              )}
              <span className="truncate text-[15px] font-semibold text-fg">{parsed.hostname}</span>
            </div>
            <div className="mt-1.5 max-h-24 overflow-y-auto break-all font-mono text-[11.5px] leading-relaxed text-fg-3">
              {parsed.href}
            </div>
            {!secure && <div className="mt-2 text-xs text-amber-600 dark:text-amber-400">{t('linkConfirmInsecure')}</div>}
          </div>

          <label className="mt-3 flex cursor-pointer items-center gap-2 text-[12.5px] text-fg-2 select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-3.5 w-3.5 cursor-pointer accent-[var(--c-accent)]"
            />
            <span className="min-w-0 truncate">
              {t('linkConfirmTrust').replace('{host}', parsed.hostname)}
            </span>
          </label>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" size="sm" onClick={() => void copy()}>
              <Copy className="h-3.5 w-3.5" />
              {t('copyLink')}
            </Button>
            <div className="ml-auto flex items-center gap-2">
              <Button variant="secondary" onClick={closeLinkConfirm}>
                {t('cancel')}
              </Button>
              <Button variant="primary" autoFocus onClick={open}>
                {t('linkConfirmOpen')}
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </>
      )}
    </Modal>
  )
}
