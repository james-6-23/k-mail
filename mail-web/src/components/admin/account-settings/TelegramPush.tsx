import { useCallback, useEffect, useRef, useState } from 'react'
import { ExternalLink, Loader2, Unlink } from 'lucide-react'
import { toast } from 'sonner'
import { siTelegram } from 'simple-icons'
import { http } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { Button } from '@/components/ui'
import { pick } from '../kit'

const DICT = {
  zh: {
    title: 'Telegram 推送',
    notConfigured: '管理员还没有配置 Telegram 机器人，暂时无法使用',
    unboundTitle: '绑定 Telegram',
    unboundDesc: '绑定后，发到你邮箱的新邮件会推送到你的 Telegram',
    bind: '绑定',
    waiting: '已打开 Telegram，请在与 {bot} 的对话里点击「Start / 开始」',
    openAgain: '没有跳转？点这里打开',
    cancel: '取消',
    linkExpired: '绑定链接已过期，请重新绑定',
    bound: '已绑定',
    boundSince: '{date} 绑定 · 在 Telegram 里发送 /stop 也可以解绑',
    unbind: '解绑',
    unbindConfirm: '解绑 Telegram？',
    unbindDesc: '解绑后不会再收到新邮件推送，可以随时重新绑定。',
    bindSuccess: 'Telegram 绑定成功',
    unbindSuccess: '已解绑 Telegram',
    modeTitle: '推送内容',
    modeDesc: '选择哪些新邮件推送到 Telegram',
    modeAll: '全部新邮件',
    modeCode: '仅验证码',
    modePaused: '暂停推送',
    loadFailed: '无法获取 Telegram 绑定状态',
  },
  en: {
    title: 'Telegram Notifications',
    notConfigured: 'The site admin has not set up a Telegram bot yet',
    unboundTitle: 'Link Telegram',
    unboundDesc: 'New emails to your mailboxes will be pushed to your Telegram',
    bind: 'Link',
    waiting: 'Telegram is open. Tap "Start" in the chat with {bot}',
    openAgain: 'Nothing happened? Open it here',
    cancel: 'Cancel',
    linkExpired: 'The link expired. Please try again',
    bound: 'Linked',
    boundSince: 'Linked on {date} · You can also send /stop in Telegram to unlink',
    unbind: 'Unlink',
    unbindConfirm: 'Unlink Telegram?',
    unbindDesc: 'You will stop receiving new email notifications. You can link again anytime.',
    bindSuccess: 'Telegram linked',
    unbindSuccess: 'Telegram unlinked',
    modeTitle: 'What to push',
    modeDesc: 'Choose which new emails are sent to Telegram',
    modeAll: 'All new mail',
    modeCode: 'Codes only',
    modePaused: 'Paused',
    loadFailed: 'Could not load Telegram status',
  },
}

type Mode = 'all' | 'code' | 'paused'

interface Status {
  available: boolean
  botUsername: string
  binding: { username: string; firstName: string; mode: Mode; createdAt: number } | null
}

const POLL_MS = 3000

function TelegramIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path d={siTelegram.path} fill="currentColor" />
    </svg>
  )
}

export function TelegramPush({
  lang,
  confirm,
}: {
  lang: Lang
  confirm: (opts: { title: string; description?: string; confirmText?: string; danger?: boolean }) => Promise<boolean>
}) {
  const tt = pick(lang, DICT)
  const [status, setStatus] = useState<Status | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  /** 等待用户在 Telegram 里按 Start：记下链接与过期时间 */
  const [waiting, setWaiting] = useState<{ url: string; until: number } | null>(null)
  const mounted = useRef(true)

  const load = useCallback(async () => {
    try {
      const data = await http.get<Status>('/my/telegram')
      if (!mounted.current) return null
      setStatus(data)
      setFailed(false)
      return data
    } catch {
      if (mounted.current) setFailed(true)
      return null
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    void load()
    return () => {
      mounted.current = false
    }
  }, [load])

  // 打开 Telegram 后轮询绑定状态，绑定成功或链接过期时停止
  useEffect(() => {
    if (!waiting) return
    const timer = window.setInterval(async () => {
      if (Date.now() > waiting.until) {
        setWaiting(null)
        toast.error(tt('linkExpired'))
        return
      }
      const data = await load()
      if (data?.binding) {
        setWaiting(null)
        toast.success(tt('bindSuccess'))
      }
    }, POLL_MS)
    return () => window.clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, load])

  const bind = async () => {
    // 先同步打开窗口，避免异步请求后被浏览器当成弹窗拦截
    const win = window.open('', '_blank')
    setBusy(true)
    try {
      const { url, expiresIn } = await http.post<{ url: string; expiresIn: number }>('/my/telegram/bind')
      if (win) win.location.href = url
      setWaiting({ url, until: Date.now() + expiresIn * 1000 })
    } catch (err) {
      win?.close()
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const setMode = async (mode: Mode) => {
    if (!status?.binding || status.binding.mode === mode) return
    const previous = status
    setStatus({ ...status, binding: { ...status.binding, mode } })
    try {
      await http.put('/my/telegram/mode', { mode })
    } catch (err) {
      setStatus(previous)
      toast.error((err as Error).message)
    }
  }

  const unbind = async () => {
    const ok = await confirm({ title: tt('unbindConfirm'), description: tt('unbindDesc'), confirmText: tt('unbind'), danger: true })
    if (!ok) return
    setBusy(true)
    try {
      await http.delete('/my/telegram')
      await load()
      toast.success(tt('unbindSuccess'))
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const binding = status?.binding
  const bot = status?.botUsername ? `@${status.botUsername}` : 'Telegram'

  return (
    <div>
      <h3 className="mb-2 flex items-center gap-1.5 px-0.5 text-[13px] font-semibold tracking-tight text-fg">
        <TelegramIcon className="h-3.5 w-3.5 text-[#26A5E4]" />
        {tt('title')}
      </h3>
      <div className="rc-group">
        {!status ? (
          <div className="rc-row text-[12.5px] text-fg-3">
            {failed ? tt('loadFailed') : <Loader2 className="h-4 w-4 animate-spin" />}
          </div>
        ) : !status.available ? (
          <div className="rc-row text-[12.5px] text-fg-3">{tt('notConfigured')}</div>
        ) : binding ? (
          <>
            <div className="rc-row flex-wrap">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#26A5E4] text-white">
                  <TelegramIcon className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-fg">
                    <span className="rounded bg-emerald-500/12 px-1.5 py-px text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      {tt('bound')}
                    </span>
                    <span className="truncate">
                      {binding.username ? `@${binding.username}` : binding.firstName || 'Telegram'}
                    </span>
                    {binding.username && binding.firstName && (
                      <span className="truncate text-[12px] font-normal text-fg-3">{binding.firstName}</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[12px] text-fg-3">
                    {tt('boundSince').replace('{date}', new Date(binding.createdAt).toLocaleDateString())}
                  </p>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => void unbind()} disabled={busy}>
                <Unlink className="h-3.5 w-3.5" />
                {tt('unbind')}
              </Button>
            </div>
            <div className="rc-row flex-wrap">
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-fg">{tt('modeTitle')}</div>
                <p className="mt-0.5 text-[12px] text-fg-3">{tt('modeDesc')}</p>
              </div>
              <div className="seg-track">
                {(
                  [
                    { id: 'all', label: tt('modeAll') },
                    { id: 'code', label: tt('modeCode') },
                    { id: 'paused', label: tt('modePaused') },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-active={binding.mode === m.id}
                    onClick={() => void setMode(m.id)}
                    className="seg-item"
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="rc-row flex-wrap">
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium text-fg">{tt('unboundTitle')}</div>
              {waiting ? (
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-fg-2">
                  <Loader2 className="h-3 w-3 shrink-0 animate-spin text-accent" />
                  <span>{tt('waiting').replace('{bot}', bot)}</span>
                  <a
                    href={waiting.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 text-accent hover:underline"
                  >
                    {tt('openAgain')}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </p>
              ) : (
                <p className="mt-0.5 text-[12px] text-fg-3">
                  {tt('unboundDesc')}
                  {status.botUsername && <span className="ml-1 font-mono">({bot})</span>}
                </p>
              )}
            </div>
            {waiting ? (
              <Button variant="ghost" size="sm" onClick={() => setWaiting(null)}>
                {tt('cancel')}
              </Button>
            ) : (
              <Button variant="primary" size="sm" onClick={() => void bind()} disabled={busy}>
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <TelegramIcon className="h-3.5 w-3.5" />}
                {tt('bind')}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
