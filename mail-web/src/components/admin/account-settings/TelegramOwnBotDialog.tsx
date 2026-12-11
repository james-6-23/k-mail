import { useCallback, useEffect, useRef, useState } from 'react'
import { Bot, Check, Copy, ExternalLink, Loader2, Play, RefreshCw, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { http } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button, Input, Modal } from '@/components/ui'
import { pick } from '../kit'
import { QrCode } from './TelegramBindDialog'
import { TelegramIcon } from './TelegramIcon'

const DICT = {
  zh: {
    title: '使用自己的机器人',
    desc: '用你自己的机器人接收邮件，名字和介绍由你决定',
    tabAuto: '一键创建',
    tabManual: '自行创建',
    recommended: '推荐',
    autoStep1: '点 {btn}，在站点机器人里点 Start',
    autoStep2: '点 {btn}，确认名字和用户名',
    autoStep3: '点 {btn}，在新机器人里点 Start',
    btnCreate: '创建我的机器人',
    btnStart: '开始接收邮件',
    autoHint: '不用打开 BotFather，也不用复制 Token；机器人归你所有，在 BotFather 里也能管理',
    go: '去 Telegram 创建',
    waitCreate: '等待你在 Telegram 里创建机器人…',
    waitStart: '已创建 @{bot}，在 Telegram 里点「开始接收邮件」完成绑定…',
    expiresIn: '{time} 后失效',
    expired: '链接已失效',
    regenerate: '重新生成',
    copy: '复制链接',
    copied: '已复制',
    open: '打开 Telegram',
    done: '机器人 {name} 已接入，开始接收邮件',
    step1: '在 Telegram 里打开',
    step2: '发送 /newbot，按提示给机器人起名字和用户名（用户名要以 bot 结尾）',
    step3: '把 BotFather 回复里的 Token 粘贴到下面',
    openBotFather: '@BotFather',
    token: '机器人 Token',
    tokenPlaceholder: '123456789:AAH...',
    tokenHint: 'Token 只用来以这个机器人的身份给你发消息，会加密保存',
    replaceHint: '更换后需要在新机器人里重新绑定',
    save: '保存并继续绑定',
    cancel: '取消',
    empty: '请粘贴机器人 Token',
    saved: '已添加机器人 {name}',
  },
  en: {
    title: 'Use your own bot',
    desc: 'Receive mail through your own bot, named however you like',
    tabAuto: 'One-click',
    tabManual: 'Create manually',
    recommended: 'Recommended',
    autoStep1: 'Tap {btn}, then tap Start in the site bot',
    autoStep2: 'Tap {btn} and confirm the name and username',
    autoStep3: 'Tap {btn}, then Start in your new bot',
    btnCreate: 'Create my bot',
    btnStart: 'Start receiving mail',
    autoHint: 'No BotFather, no token copying. The bot is yours and also shows up in BotFather',
    go: 'Create in Telegram',
    waitCreate: 'Waiting for you to create the bot in Telegram…',
    waitStart: 'Created @{bot}. Tap "Start receiving mail" in Telegram to finish…',
    expiresIn: 'expires in {time}',
    expired: 'The link has expired',
    regenerate: 'New link',
    copy: 'Copy link',
    copied: 'Copied',
    open: 'Open Telegram',
    done: '{name} is connected and will push your mail',
    step1: 'In Telegram, open',
    step2: 'Send /newbot and pick a name and a username (the username must end in "bot")',
    step3: 'Paste the token from BotFather’s reply below',
    openBotFather: '@BotFather',
    token: 'Bot token',
    tokenPlaceholder: '123456789:AAH...',
    tokenHint: 'The token is only used to message you as this bot and is stored encrypted',
    replaceHint: 'You will need to link again in the new bot',
    save: 'Save and link',
    cancel: 'Cancel',
    empty: 'Please paste the bot token',
    saved: 'Added bot {name}',
  },
}

const POLL_MS = 3000

export interface OwnBotStatus {
  ownBot: { username: string; name: string } | null
  binding: { ownBot: boolean } | null
}

const formatLeft = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** 步骤里提到的按钮：做成和按钮相似的小标签，比引号更好认 */
function ButtonChip({ icon: Icon, children }: { icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <span className="mx-0.5 inline-flex items-center gap-1 rounded-md border border-line bg-surface px-1.5 py-px align-[-1px] text-[12px] font-medium text-fg">
      <Icon className="h-3 w-3 text-[#26A5E4]" />
      {children}
    </span>
  )
}

/** 把文案里的 {btn} 换成按钮标签 */
const withChip = (text: string, chip: React.ReactNode) => {
  const [before, after = ''] = text.split('{btn}')
  return (
    <>
      {before}
      {chip}
      {after}
    </>
  )
}

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="space-y-2.5 rounded-xl border border-line bg-surface-2/60 px-3.5 py-3">
      {items.map((text, i) => (
        <li key={i} className="flex items-start gap-2.5 text-[13px] leading-snug text-fg-2">
          <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent-ink">
            {i + 1}
          </span>
          <span className="min-w-0 flex-1">{text}</span>
        </li>
      ))}
    </ol>
  )
}

export function TelegramOwnBotDialog({
  open,
  onOpenChange,
  lang,
  replacing,
  canCreate,
  checkStatus,
  onSaved,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  lang: Lang
  /** 已经有自建机器人，这次是更换 */
  replacing: boolean
  /** 站点有公共机器人时才能一键创建 */
  canCreate: boolean
  /** 查询一次绑定状态 */
  checkStatus: () => Promise<OwnBotStatus | null>
  /** 手动填写 Token 保存后（还需要绑定） */
  onSaved: () => void
  /** 一键创建并在新机器人里绑定完成后 */
  onCreated: () => void
}) {
  const tt = pick(lang, DICT)
  const [tab, setTab] = useState<'auto' | 'manual'>(canCreate ? 'auto' : 'manual')
  const [token, setToken] = useState('')
  const [saving, setSaving] = useState(false)
  const [link, setLink] = useState<{ url: string; until: number } | null>(null)
  const [creating, setCreating] = useState(false)
  const [createdBot, setCreatedBot] = useState('')
  const [now, setNow] = useState(Date.now())
  const [copied, setCopied] = useState(false)
  // 打开弹窗时已有的自建机器人：一键创建要等到换成新的才算完成
  const initialBot = useRef('')
  const openRef = useRef(open)
  openRef.current = open
  const doneRef = useRef(onCreated)
  doneRef.current = onCreated
  const closeRef = useRef(onOpenChange)
  closeRef.current = onOpenChange

  useEffect(() => {
    if (open) {
      setTab(canCreate ? 'auto' : 'manual')
      void checkStatus().then((s) => {
        initialBot.current = s?.ownBot?.username || ''
      })
      return
    }
    setToken('')
    setLink(null)
    setCreatedBot('')
    setCopied(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const expired = Boolean(link && now >= link.until)

  useEffect(() => {
    if (!open || !link) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [open, link])

  // 等待用户在 Telegram 里创建并点 Start：新机器人出现后再等绑定完成
  useEffect(() => {
    if (!open || !link || expired) return
    const timer = window.setInterval(async () => {
      const s = await checkStatus().catch(() => null)
      if (!openRef.current || !s?.ownBot || s.ownBot.username === initialBot.current) return
      setCreatedBot(s.ownBot.username)
      if (s.binding?.ownBot) {
        toast.success(tt('done').replace('{name}', s.ownBot.name || `@${s.ownBot.username}`))
        closeRef.current(false)
        doneRef.current()
      }
    }, POLL_MS)
    return () => window.clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, link, expired, checkStatus])

  const startCreate = useCallback(async () => {
    // 先同步打开窗口，避免异步请求后被浏览器当成弹窗拦截
    const win = window.open('', '_blank')
    setCreating(true)
    try {
      const { url, expiresIn } = await http.post<{ url: string; expiresIn: number }>('/my/telegram/create-bot')
      if (win) win.location.href = url
      setNow(Date.now())
      setLink({ url, until: Date.now() + expiresIn * 1000 })
    } catch (err) {
      win?.close()
      toast.error((err as Error).message)
    } finally {
      setCreating(false)
    }
  }, [])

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

  const saveToken = async () => {
    const value = token.trim()
    if (!value) return void toast.error(tt('empty'))
    setSaving(true)
    try {
      const bot = await http.put<{ username: string; name: string }>('/my/telegram/own-bot', { token: value })
      toast.success(tt('saved').replace('{name}', bot.name || `@${bot.username}`))
      onOpenChange(false)
      onSaved()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const autoPanel = (
    <div className="space-y-4">
      <Steps
        items={[
          withChip(tt('autoStep1'), <ButtonChip icon={TelegramIcon}>{tt('go')}</ButtonChip>),
          withChip(tt('autoStep2'), <ButtonChip icon={Bot}>{tt('btnCreate')}</ButtonChip>),
          withChip(tt('autoStep3'), <ButtonChip icon={Play}>{tt('btnStart')}</ButtonChip>),
        ]}
      />
      {!link ? (
        <div className="flex flex-col items-center gap-2.5 py-2">
          <button
            type="button"
            onClick={() => void startCreate()}
            disabled={creating}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[#26A5E4] px-6 text-[15px] font-medium text-white shadow-[0_6px_18px_-4px_rgba(38,165,228,0.6)] transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
          >
            {creating ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <TelegramIcon className="h-4.5 w-4.5" />}
            {tt('go')}
          </button>
          <p className="max-w-sm text-center text-[12px] leading-relaxed text-fg-3">{tt('autoHint')}</p>
        </div>
      ) : (
        <>
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <div className="flex h-36 w-36 shrink-0 items-center justify-center rounded-xl border border-line bg-white p-2 shadow-sm">
              {expired ? (
                <button
                  type="button"
                  onClick={() => void startCreate()}
                  className="flex flex-col items-center gap-1.5 text-[12px] text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <RefreshCw className="h-5 w-5" />
                  {tt('regenerate')}
                </button>
              ) : (
                <QrCode value={link.url} className="h-full w-full" />
              )}
            </div>
            <div
              className={cn(
                'flex min-w-0 flex-1 items-start gap-2 rounded-lg px-3 py-2.5 text-[12.5px] leading-relaxed',
                expired ? 'bg-red-500/8 text-red-600 dark:text-red-400' : 'bg-surface-2/70 text-fg-2'
              )}
            >
              {expired ? (
                <span>{tt('expired')}</span>
              ) : (
                <>
                  <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-accent" />
                  <span className="min-w-0">
                    {createdBot ? tt('waitStart').replace('{bot}', createdBot) : tt('waitCreate')}
                    <span className="mt-0.5 block tabular-nums text-fg-3">
                      {tt('expiresIn').replace('{time}', formatLeft(link.until - now))}
                    </span>
                  </span>
                </>
              )}
            </div>
          </div>
          {!expired && (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => void copyLink()}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? tt('copied') : tt('copy')}
              </Button>
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#26A5E4] px-4 text-sm font-medium text-white transition hover:brightness-105 active:scale-[0.98]"
              >
                <TelegramIcon className="h-4 w-4" />
                {tt('open')}
              </a>
            </div>
          )}
        </>
      )}
    </div>
  )

  const manualPanel = (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        void saveToken()
      }}
    >
      <Steps
        items={[
          <>
            {tt('step1')}
            <a
              href="https://t.me/BotFather"
              target="_blank"
              rel="noopener noreferrer"
              className="ml-1 inline-flex items-center gap-0.5 font-medium text-accent hover:underline"
            >
              {tt('openBotFather')}
              <ExternalLink className="h-3 w-3" />
            </a>
          </>,
          tt('step2'),
          tt('step3'),
        ]}
      />
      <div>
        <label className="mb-1.5 block text-[13px] font-medium text-fg-2">{tt('token')}</label>
        <Input
          autoFocus={!canCreate}
          value={token}
          spellCheck={false}
          autoComplete="off"
          placeholder={tt('tokenPlaceholder')}
          onChange={(e) => setToken(e.target.value)}
          className="font-mono text-[13px]"
        />
        <p className="mt-1.5 text-xs text-fg-3">
          {tt('tokenHint')}
          {replacing && ` · ${tt('replaceHint')}`}
        </p>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          {tt('cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {tt('save')}
        </Button>
      </div>
    </form>
  )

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
        {canCreate && (
          <div className="seg-track w-full">
            <button type="button" data-active={tab === 'auto'} onClick={() => setTab('auto')} className="seg-item flex-1">
              <Sparkles className="h-3.5 w-3.5" />
              {tt('tabAuto')}
              <span className="rounded bg-accent-soft px-1 text-[10px] font-medium text-accent-ink">{tt('recommended')}</span>
            </button>
            <button type="button" data-active={tab === 'manual'} onClick={() => setTab('manual')} className="seg-item flex-1">
              {tt('tabManual')}
            </button>
          </div>
        )}
        {tab === 'auto' && canCreate ? autoPanel : manualPanel}
      </div>
    </Modal>
  )
}
