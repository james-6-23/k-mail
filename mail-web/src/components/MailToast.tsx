import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Inbox, X } from 'lucide-react'
import { toast } from 'sonner'
import type { EmailItem } from '@/lib/api'
import { getText, type Lang } from '@/lib/i18n'
import { cn, copyToClipboard, getAvatarTone, getInitials } from '@/lib/utils'

interface MailToastProps {
  id: string | number
  email: EmailItem
  lang: Lang
}

function MailToast({ id, email, lang }: MailToastProps) {
  const [copied, setCopied] = useState(false)
  const dismissTimer = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (dismissTimer.current) window.clearTimeout(dismissTimer.current)
    },
    []
  )

  const handleCopy = async () => {
    const ok = await copyToClipboard(email.code)
    if (!ok) return
    setCopied(true)
    if (dismissTimer.current) window.clearTimeout(dismissTimer.current)
    dismissTimer.current = window.setTimeout(() => toast.dismiss(id), 1200)
  }

  const body = (
    <>
      <div className="flex items-center gap-2.5 pr-6">
        <div
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold',
            getAvatarTone(email.sendEmail)
          )}
        >
          {getInitials(email.name, email.sendEmail)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12.5px] font-semibold leading-4.5 text-fg">
            {email.name || email.sendEmail}
          </div>
          <div className="truncate text-[11.5px] leading-4 text-fg-3">
            {email.subject || getText(lang, 'noSubject')}
          </div>
        </div>
      </div>

      {email.toEmail && (
        <div className="flex items-center gap-1.5 text-[11px] leading-4 text-fg-3">
          <Inbox className="h-3 w-3 shrink-0" />
          <span className="shrink-0">{getText(lang, 'deliveredTo')}</span>
          <span className="truncate font-mono text-fg-2">{email.toEmail}</span>
        </div>
      )}

      {email.code && (
        <div
          className={cn(
            'flex items-center justify-between gap-3 rounded-xl border px-3 py-2 transition-colors',
            copied
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-500'
              : 'border-accent/25 bg-accent-soft text-accent-ink group-hover:border-accent/55 group-hover:bg-accent-tint'
          )}
        >
          <span className="truncate font-mono text-[19px] font-semibold leading-6 tracking-[0.16em]">
            {email.code}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium">
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {getText(lang, copied ? 'copied' : 'clickToCopy')}
          </span>
        </div>
      )}
    </>
  )

  return (
    <div className="mail-toast relative w-[var(--width)] max-w-full">
      {email.code ? (
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`${getText(lang, 'clickToCopy')}: ${email.code}`}
          className="group flex w-full cursor-pointer flex-col gap-2 rounded-[inherit] p-3 text-left outline-none transition-transform focus-visible:ring-2 focus-visible:ring-accent/60 active:scale-[0.985]"
        >
          {body}
        </button>
      ) : (
        <div className="flex flex-col gap-2 p-3">{body}</div>
      )}

      <button
        type="button"
        onClick={() => toast.dismiss(id)}
        aria-label={getText(lang, 'close')}
        className="absolute right-2 top-2 cursor-pointer rounded-md p-1 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

export function showMailToast(email: EmailItem, lang: Lang) {
  toast.custom((id) => <MailToast id={id} email={email} lang={lang} />, {
    id: `mail-${email.emailId}`,
    duration: email.code ? 8000 : undefined,
  })
}
