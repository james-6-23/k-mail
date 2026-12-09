import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import DOMPurify from 'dompurify'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import type { WebsiteConfig } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { authText } from './texts'

export type SiteNoticeData = Pick<
  WebsiteConfig,
  | 'notice'
  | 'noticeTitle'
  | 'noticeContent'
  | 'noticeType'
  | 'noticeDuration'
  | 'noticePosition'
  | 'noticeWidth'
  | 'noticeOffset'
>

type Listener = (data: SiteNoticeData) => void
const listeners = new Set<Listener>()

/**
 * 弹出站点公告（对应 mail-vue uiStore.showNotice / previewNotice）。
 * notice = 1 表示公告关闭；需要页面上挂载 <SiteNoticeHost />。
 */
export function showSiteNotice(data: SiteNoticeData) {
  if (data.notice === 1) return
  listeners.forEach((l) => l(data))
}

const GAP = 16

const TYPE_ICON: Record<string, { Icon: typeof Info; className: string }> = {
  primary: { Icon: Info, className: 'text-accent' },
  success: { Icon: CheckCircle2, className: 'text-emerald-500 dark:text-emerald-400' },
  warning: { Icon: AlertTriangle, className: 'text-amber-500 dark:text-amber-400' },
  info: { Icon: Info, className: 'text-fg-3' },
  error: { Icon: XCircle, className: 'text-red-500 dark:text-red-400' },
}

/** 公告弹窗，行为对齐 Element Plus ElNotification：位置 / 偏移 / 宽度 / 停留时长（0 不自动关闭，悬停暂停） */
export function SiteNoticeHost({ lang }: { lang: Lang }) {
  const [current, setCurrent] = useState<(SiteNoticeData & { key: number }) | null>(null)
  const [hovered, setHovered] = useState(false)
  const seq = useRef(0)

  useEffect(() => {
    const listener: Listener = (data) => {
      seq.current += 1
      setHovered(false)
      setCurrent({ ...data, key: seq.current })
    }
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])

  const duration = Number(current?.noticeDuration) || 0
  useEffect(() => {
    if (!current || duration <= 0 || hovered) return
    const timer = window.setTimeout(() => setCurrent(null), duration)
    return () => window.clearTimeout(timer)
  }, [current, duration, hovered])

  const html = useMemo(
    () => (current?.noticeContent ? DOMPurify.sanitize(current.noticeContent) : ''),
    [current?.noticeContent]
  )

  const position = current?.noticePosition || 'top-right'
  const isTop = !position.startsWith('bottom')
  const isLeft = position.endsWith('left')
  const offset = (Number(current?.noticeOffset) || 0) + GAP
  const width = Number(current?.noticeWidth) || 330
  const typeIcon = current?.noticeType ? TYPE_ICON[current.noticeType] : undefined

  return (
    <AnimatePresence>
      {current && (
        <motion.div
          key={current.key}
          role="alert"
          initial={{ opacity: 0, x: isLeft ? -40 : 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: isLeft ? -24 : 24 }}
          transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          style={{
            width: `min(${width}px, calc(100% - 30px))`,
            [isTop ? 'top' : 'bottom']: offset,
            [isLeft ? 'left' : 'right']: GAP,
          }}
          className="fixed z-[70] flex gap-3 rounded-2xl border border-line bg-surface p-4 shadow-pop"
        >
          {typeIcon && <typeIcon.Icon className={cn('mt-0.5 h-5 w-5 shrink-0', typeIcon.className)} />}
          <div className="min-w-0 flex-1">
            {current.noticeTitle && (
              <div className="pr-6 text-[14px] font-semibold leading-snug text-fg">{current.noticeTitle}</div>
            )}
            {html && (
              <div
                className={cn(
                  'max-h-[70vh] overflow-y-auto break-words text-[13px] leading-relaxed text-fg-2 [&_a]:text-accent [&_a]:underline [&_img]:max-w-full',
                  current.noticeTitle && 'mt-1.5'
                )}
                dangerouslySetInnerHTML={{ __html: html }}
              />
            )}
          </div>
          <button
            type="button"
            onClick={() => setCurrent(null)}
            aria-label={authText(lang, 'close')}
            className="absolute right-2.5 top-2.5 rounded-full p-1.5 text-fg-3 transition-colors hover:bg-surface-2 hover:text-fg cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
