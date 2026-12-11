import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, Loader2, Pencil, RefreshCw, X } from 'lucide-react'
import { toast } from 'sonner'
import { siTelegram } from 'simple-icons'
import { encode } from 'uqr'
import { http } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button, Input, Modal } from '@/components/ui'
import { pick } from '../kit'
import { TelegramIcon } from './TelegramIcon'

const DICT = {
  zh: {
    title: '绑定 Telegram',
    desc: '绑定后，发到你邮箱的新邮件会推送到 Telegram',
    bot: '机器人',
    step1: '点「打开 Telegram」，或用手机扫码',
    step2: '在和机器人的对话里点「Start / 开始」',
    step3: '这里会自动完成绑定，不用回来点别的',
    open: '打开 Telegram',
    copy: '复制链接',
    copied: '已复制',
    waiting: '等待你在 Telegram 里点 Start…',
    expiresIn: '链接 {time} 后失效',
    expired: '链接已失效',
    regenerate: '重新生成',
    loadFailed: '无法生成绑定链接',
    retry: '重试',
    success: 'Telegram 绑定成功',
    editName: '修改机器人名称',
    editNameHint: '名称全站共用，所有用户在 Telegram 里看到的都会变',
    nameEmpty: '名称不能为空',
    nameSaved: '机器人名称已更新',
    save: '保存',
    cancel: '取消',
  },
  en: {
    title: 'Link Telegram',
    desc: 'New emails to your mailboxes will be pushed to Telegram',
    bot: 'Bot',
    step1: 'Tap "Open Telegram", or scan the code',
    step2: 'Tap "Start" in the chat with the bot',
    step3: 'This window finishes linking automatically',
    open: 'Open Telegram',
    copy: 'Copy link',
    copied: 'Copied',
    waiting: 'Waiting for you to tap Start in Telegram…',
    expiresIn: 'Link expires in {time}',
    expired: 'The link has expired',
    regenerate: 'New link',
    loadFailed: 'Could not create a link',
    retry: 'Retry',
    success: 'Telegram linked',
    editName: 'Rename bot',
    editNameHint: 'The name is shared site-wide; everyone sees the change in Telegram',
    nameEmpty: 'Name cannot be empty',
    nameSaved: 'Bot name updated',
    save: 'Save',
    cancel: 'Cancel',
  },
}

const POLL_MS = 3000

interface BotCard {
  username: string
  name: string
  avatar: string
}

interface BindLink {
  url: string
  until: number
}

/** 二维码：始终黑码白底，保证手机能扫；中间放 Telegram 标志（纠错等级 H 足够覆盖） */
export function QrCode({ value, className }: { value: string; className?: string }) {
  const { path, size } = useMemo(() => {
    const qr = encode(value, { ecc: 'H', border: 0 })
    const parts: string[] = []
    qr.data.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark) parts.push(`M${x} ${y}h1v1h-1z`)
      })
    )
    return { path: parts.join(''), size: qr.size }
  }, [value])
  const logo = size * 0.22
  const offset = (size - logo) / 2
  return (
    <svg viewBox={`-2 -2 ${size + 4} ${size + 4}`} className={className} role="img" aria-label="QR code">
      <rect x={-2} y={-2} width={size + 4} height={size + 4} rx={2} fill="#fff" />
      <path d={path} fill="#0f172a" shapeRendering="crispEdges" />
      <rect x={offset - 0.6} y={offset - 0.6} width={logo + 1.2} height={logo + 1.2} rx={logo / 3} fill="#fff" />
      <svg x={offset} y={offset} width={logo} height={logo} viewBox="0 0 24 24">
        <path d={siTelegram.path} fill="#26A5E4" />
      </svg>
    </svg>
  )
}

function BotAvatar({ card }: { card: BotCard | null }) {
  if (card?.avatar) {
    return <img src={card.avatar} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover shadow-sm" />
  }
  return (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#37BBFE] to-[#007DBB] text-lg font-semibold text-white shadow-sm">
      {card?.name ? Array.from(card.name)[0].toUpperCase() : <TelegramIcon className="h-5 w-5" />}
    </span>
  )
}

const formatLeft = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function TelegramBindDialog({
  open,
  onOpenChange,
  lang,
  checkBound,
  canEditBot = false,
  profileEndpoint = '/setting/tgBotProfile',
  onBotRenamed,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  lang: Lang
  /** 查询一次绑定状态，已绑定时返回 true */
  checkBound: () => Promise<boolean>
  /** 能改系统设置的管理员可以直接在名片上改机器人名称 */
  canEditBot?: boolean
  /** 改名用的接口：站点机器人走系统设置，自建机器人走个人接口 */
  profileEndpoint?: string
  onBotRenamed?: () => void
}) {
  const tt = pick(lang, DICT)
  const [card, setCard] = useState<BotCard | null>(null)
  const [link, setLink] = useState<BindLink | null>(null)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [copied, setCopied] = useState(false)
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const [savingName, setSavingName] = useState(false)
  const openRef = useRef(open)
  openRef.current = open
  const onOpenChangeRef = useRef(onOpenChange)
  onOpenChangeRef.current = onOpenChange

  const createLink = useCallback(async () => {
    setCreating(true)
    setError('')
    try {
      const { url, expiresIn } = await http.post<{ url: string; expiresIn: number }>('/my/telegram/bind')
      if (openRef.current) {
        setNow(Date.now())
        setLink({ url, until: Date.now() + expiresIn * 1000 })
      }
    } catch (err) {
      if (openRef.current) setError((err as Error).message || tt('loadFailed'))
    } finally {
      setCreating(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang])

  // 打开弹窗时生成新的绑定链接，并拉取机器人名片；关闭时清掉，下次重新生成
  useEffect(() => {
    if (!open) {
      setLink(null)
      setError('')
      setCopied(false)
      setNameDraft(null)
      return
    }
    void createLink()
    http
      .get<BotCard>('/my/telegram/bot')
      .then((data) => openRef.current && setCard(data))
      .catch(() => {})
  }, [open, createLink])

  const expired = Boolean(link && now >= link.until)

  useEffect(() => {
    if (!open || !link) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [open, link])

  // 等待用户在 Telegram 里按 Start：轮询绑定状态，成功后关闭弹窗
  useEffect(() => {
    if (!open || !link || expired) return
    const timer = window.setInterval(async () => {
      if (await checkBound().catch(() => false)) {
        if (!openRef.current) return
        toast.success(tt('success'))
        onOpenChangeRef.current(false)
      }
    }, POLL_MS)
    return () => window.clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, link, expired, checkBound])

  const copyLink = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link.url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      /* 浏览器不允许时忽略 */
    }
  }

  const saveName = async () => {
    if (nameDraft === null || savingName) return
    const name = nameDraft.trim()
    if (!name) return void toast.error(tt('nameEmpty'))
    if (name === card?.name) return setNameDraft(null)
    setSavingName(true)
    try {
      await http.put(profileEndpoint, { name })
      setCard((c) => (c ? { ...c, name } : c))
      setNameDraft(null)
      toast.success(tt('nameSaved'))
      onBotRenamed?.()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSavingName(false)
    }
  }

  const steps = [tt('step1'), tt('step2'), tt('step3')]

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={tt('title')}
      description={tt('desc')}
      icon={<TelegramIcon className="h-5 w-5 text-[#26A5E4]" />}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/60 px-3.5 py-3">
          <BotAvatar card={card} />
          {nameDraft !== null ? (
            <form
              className="min-w-0 flex-1"
              onSubmit={(e) => {
                e.preventDefault()
                void saveName()
              }}
            >
              <div className="flex items-center gap-1.5">
                <Input
                  autoFocus
                  value={nameDraft}
                  maxLength={64}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onFocus={(e) => e.currentTarget.select()}
                  className="h-8 min-w-0 flex-1 text-[13px]"
                />
                <Button type="submit" variant="primary" size="icon" className="h-8 w-8 shrink-0" title={tt('save')} disabled={savingName}>
                  {savingName ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" title={tt('cancel')} onClick={() => setNameDraft(null)}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
              <p className="mt-1 text-[11.5px] text-fg-3">{tt('editNameHint')}</p>
            </form>
          ) : (
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[14px] font-semibold text-fg">{card?.name || 'Telegram'}</span>
                <span className="rounded bg-[#26A5E4]/12 px-1.5 py-px text-[10.5px] font-medium text-[#1D8FCC] dark:text-[#5CC1F2]">
                  {tt('bot')}
                </span>
                {canEditBot && card && (
                  <button
                    type="button"
                    title={tt('editName')}
                    aria-label={tt('editName')}
                    onClick={() => setNameDraft(card.name)}
                    className="rounded-md p-1 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="mt-0.5 truncate font-mono text-[12px] text-fg-3">
                {card?.username ? `@${card.username}` : '\u00A0'}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <div className="relative flex h-40 w-40 shrink-0 items-center justify-center rounded-xl border border-line bg-white p-2 shadow-sm">
            {link && !expired ? (
              <QrCode value={link.url} className="h-full w-full" />
            ) : creating ? (
              <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
            ) : (
              <button
                type="button"
                onClick={() => void createLink()}
                className="flex flex-col items-center gap-1.5 text-[12px] text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <RefreshCw className="h-5 w-5" />
                {error ? tt('retry') : tt('regenerate')}
              </button>
            )}
          </div>

          <ol className="min-w-0 flex-1 space-y-2.5 pt-1">
            {steps.map((text, i) => (
              <li key={i} className="flex items-start gap-2.5 text-[13px] leading-snug text-fg-2">
                <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent-ink">
                  {i + 1}
                </span>
                <span>{text}</span>
              </li>
            ))}
          </ol>
        </div>

        <div
          className={cn(
            'flex items-center gap-2 rounded-lg px-3 py-2 text-[12px]',
            error || expired ? 'bg-red-500/8 text-red-600 dark:text-red-400' : 'bg-surface-2/70 text-fg-2'
          )}
        >
          {error ? (
            <span className="min-w-0 truncate">{error}</span>
          ) : expired ? (
            <span>{tt('expired')}</span>
          ) : link ? (
            <>
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-accent" />
              <span className="min-w-0 flex-1 truncate">{tt('waiting')}</span>
              <span className="shrink-0 tabular-nums text-fg-3">
                {tt('expiresIn').replace('{time}', formatLeft(link.until - now))}
              </span>
            </>
          ) : (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          {link && !expired ? (
            <>
              <Button variant="ghost" onClick={() => void copyLink()}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? tt('copied') : tt('copy')}
              </Button>
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#26A5E4] px-4 text-sm font-medium text-white shadow-[0_4px_14px_-3px_rgba(38,165,228,0.55)] transition hover:brightness-105 active:scale-[0.98]"
              >
                <TelegramIcon className="h-4 w-4" />
                {tt('open')}
              </a>
            </>
          ) : (
            <Button variant="primary" disabled={creating} onClick={() => void createLink()}>
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {error ? tt('retry') : tt('regenerate')}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}
