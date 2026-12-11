import { useCallback, useEffect, useRef, useState } from 'react'
import { Bot, Loader2, Repeat, Trash2, Unlink } from 'lucide-react'
import { toast } from 'sonner'
import { http } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { Button, Modal } from '@/components/ui'
import { pick } from '../kit'
import { DICT as SYS_DICT } from '../sys-settings/dict'
import { TgBotProfileForm } from '../sys-settings/dialogs'
import { TelegramBindDialog } from './TelegramBindDialog'
import { TelegramIcon } from './TelegramIcon'
import { TelegramOwnBotDialog } from './TelegramOwnBotDialog'

const DICT = {
  zh: {
    title: '推送设置',
    notConfigured: '站点还没有公共机器人，可以使用你自己的机器人',
    botLabel: '推送机器人',
    siteBot: '站点公共机器人',
    siteBotHint: '也可以换成你自己的机器人，名字和介绍随你改',
    ownBot: '我的机器人',
    ownBotHint: '邮件由你自己的机器人推送',
    useOwn: '使用自己的机器人',
    replace: '更换',
    remove: '移除',
    profile: '机器人资料',
    removeConfirm: '移除自己的机器人？',
    removeDesc: '移除后会解除绑定，之后改用站点的公共机器人重新绑定。',
    removeDescNoSite: '移除后会解除绑定，站点没有公共机器人时将无法接收推送。',
    removed: '已移除自己的机器人',
    unboundTitle: '绑定 Telegram',
    unboundDesc: '绑定后，发到你邮箱的新邮件会推送到你的 Telegram',
    bind: '绑定',
    bound: '已绑定',
    boundSince: '{date} 绑定 · 在 Telegram 里发送 /status 可以管理推送，/latest 查看最近邮件',
    unbind: '解绑',
    unbindConfirm: '解绑 Telegram？',
    unbindDesc: '解绑后不会再收到新邮件推送，可以随时重新绑定。',
    unbindSuccess: '已解绑 Telegram',
    modeTitle: '推送内容',
    modeDesc: '选择哪些新邮件推送到 Telegram',
    modeAll: '全部新邮件',
    modeCode: '仅验证码',
    modePaused: '暂停推送',
    loadFailed: '无法获取 Telegram 绑定状态',
  },
  en: {
    title: 'Notification settings',
    notConfigured: 'The site has no shared bot yet. You can use your own bot',
    botLabel: 'Bot',
    siteBot: 'Site’s shared bot',
    siteBotHint: 'You can switch to your own bot and name it however you like',
    ownBot: 'My bot',
    ownBotHint: 'Your mail is pushed by your own bot',
    useOwn: 'Use my own bot',
    replace: 'Replace',
    remove: 'Remove',
    profile: 'Bot profile',
    removeConfirm: 'Remove your own bot?',
    removeDesc: 'This unlinks Telegram. You can then link again with the site’s shared bot.',
    removeDescNoSite: 'This unlinks Telegram. Without a shared site bot you will not receive pushes.',
    removed: 'Your own bot was removed',
    unboundTitle: 'Link Telegram',
    unboundDesc: 'New emails to your mailboxes will be pushed to your Telegram',
    bind: 'Link',
    bound: 'Linked',
    boundSince: 'Linked on {date} · Send /status in Telegram to manage pushes, /latest for recent mail',
    unbind: 'Unlink',
    unbindConfirm: 'Unlink Telegram?',
    unbindDesc: 'You will stop receiving new email notifications. You can link again anytime.',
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
  siteBot: boolean
  ownBot: { username: string; name: string } | null
  binding: { username: string; firstName: string; mode: Mode; createdAt: number; ownBot: boolean } | null
}

const OWN_PROFILE_ENDPOINT = '/my/telegram/bot-profile'

export function TelegramPush({
  lang,
  confirm,
  canEditBot = false,
  onBotRenamed,
}: {
  lang: Lang
  confirm: (opts: { title: string; description?: string; confirmText?: string; danger?: boolean }) => Promise<boolean>
  /** 能改系统设置的管理员可以改站点机器人的名称 */
  canEditBot?: boolean
  onBotRenamed?: () => void
}) {
  const tt = pick(lang, DICT)
  const st = pick(lang, SYS_DICT)
  const [status, setStatus] = useState<Status | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [bindOpen, setBindOpen] = useState(false)
  const [ownOpen, setOwnOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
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

  const checkBound = useCallback(async () => Boolean((await load())?.binding), [load])

  // 关掉弹窗时再查一次：用户可能已经在 Telegram 里点了 Start
  const changeBindOpen = (open: boolean) => {
    setBindOpen(open)
    if (!open) void load()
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

  const removeOwnBot = async () => {
    const ok = await confirm({
      title: tt('removeConfirm'),
      description: status?.siteBot ? tt('removeDesc') : tt('removeDescNoSite'),
      confirmText: tt('remove'),
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await http.delete('/my/telegram/own-bot')
      await load()
      toast.success(tt('removed'))
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  // 添加或更换自己的机器人后，旧绑定已失效，直接进入绑定
  const afterOwnBotSaved = async () => {
    await load()
    setBindOpen(true)
  }

  const binding = status?.binding
  const own = status?.ownBot

  const botRow = status && (
    <div className="rc-row flex-wrap">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#37BBFE] to-[#007DBB] text-white">
          <TelegramIcon className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-fg">
            <span className="text-fg-3">{tt('botLabel')}</span>
            {own ? (
              <>
                <span className="truncate">{own.name || `@${own.username}`}</span>
                <span className="truncate font-mono text-[12px] font-normal text-fg-3">@{own.username}</span>
                <span className="rounded bg-violet-500/12 px-1.5 py-px text-[10.5px] font-medium text-violet-700 dark:text-violet-300">
                  {tt('ownBot')}
                </span>
              </>
            ) : status.siteBot ? (
              <>
                <span className="truncate font-mono text-[12.5px]">@{status.botUsername}</span>
                <span className="rounded bg-surface-3 px-1.5 py-px text-[10.5px] font-medium text-fg-2">{tt('siteBot')}</span>
              </>
            ) : null}
          </div>
          <p className="mt-0.5 text-[12px] text-fg-3">
            {own ? tt('ownBotHint') : status.siteBot ? tt('siteBotHint') : tt('notConfigured')}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {own ? (
          <>
            <Button variant="ghost" size="sm" onClick={() => setProfileOpen(true)} disabled={busy}>
              <Bot className="h-3.5 w-3.5" />
              {tt('profile')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setOwnOpen(true)} disabled={busy}>
              <Repeat className="h-3.5 w-3.5" />
              {tt('replace')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void removeOwnBot()} disabled={busy}>
              <Trash2 className="h-3.5 w-3.5" />
              {tt('remove')}
            </Button>
          </>
        ) : (
          <Button variant={status.siteBot ? 'secondary' : 'primary'} size="sm" onClick={() => setOwnOpen(true)} disabled={busy}>
            <Bot className="h-3.5 w-3.5" />
            {tt('useOwn')}
          </Button>
        )}
      </div>
    </div>
  )

  return (
    <div>
      <h3 className="mb-2 px-0.5 text-[13px] font-semibold tracking-tight text-fg">{tt('title')}</h3>
      <div className="rc-group">
        {!status ? (
          <div className="rc-row text-[12.5px] text-fg-3">
            {failed ? tt('loadFailed') : <Loader2 className="h-4 w-4 animate-spin" />}
          </div>
        ) : (
          <>
            {botRow}
            {!status.available ? null : binding ? (
              <>
                <div className="rc-row flex-wrap">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-300">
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
                  <p className="mt-0.5 text-[12px] text-fg-3">{tt('unboundDesc')}</p>
                </div>
                <Button variant="primary" size="sm" onClick={() => setBindOpen(true)}>
                  <TelegramIcon className="h-3.5 w-3.5" />
                  {tt('bind')}
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      <TelegramBindDialog
        open={bindOpen}
        onOpenChange={changeBindOpen}
        lang={lang}
        checkBound={checkBound}
        canEditBot={own ? true : canEditBot}
        profileEndpoint={own ? OWN_PROFILE_ENDPOINT : undefined}
        onBotRenamed={() => {
          void load()
          if (!own) onBotRenamed?.()
        }}
      />
      <TelegramOwnBotDialog
        open={ownOpen}
        onOpenChange={setOwnOpen}
        lang={lang}
        replacing={Boolean(own)}
        canCreate={Boolean(status?.siteBot)}
        checkStatus={load}
        onSaved={() => void afterOwnBotSaved()}
        onCreated={() => void load()}
      />
      <Modal
        open={profileOpen}
        onOpenChange={setProfileOpen}
        title={st('tgBotProfile')}
        description={st('tgBotProfileDesc')}
        maxWidth="max-w-lg"
      >
        {profileOpen && (
          <TgBotProfileForm
            tt={st}
            canSet
            endpoint={OWN_PROFILE_ENDPOINT}
            onDone={() => {
              setProfileOpen(false)
              void load()
            }}
          />
        )}
      </Modal>
    </div>
  )
}
