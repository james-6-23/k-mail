import { useCallback, useEffect, useState } from 'react'
import { Bot, Loader2, Settings2 } from 'lucide-react'
import { toast } from 'sonner'
import { http } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { Button, Modal } from '@/components/ui'
import { Switch, pick } from '../kit'
import { DICT as SYS_DICT } from '../sys-settings/dict'
import { TelegramForm, TgBotProfileForm } from '../sys-settings/dialogs'
import { splitList, type SettingData } from '../sys-settings/shared'
import { TelegramIcon } from './TelegramIcon'

const DICT = {
  zh: {
    title: '机器人配置',
    adminOnly: '仅管理员可见',
    bot: '机器人',
    botMissing: '还没有配置机器人 Token，用户暂时无法绑定',
    botToken: '已配置 Token',
    profile: '机器人资料',
    configure: '配置',
    sitePush: '全站推送',
    sitePushDesc: '把全站收到的邮件推送到指定的 Chat ID，受系统设置里「转发规则」限制',
    sitePushNoChat: '还没有填写 Chat ID，点「配置」添加',
    sitePushChats: '推送到 {n} 个 Chat ID',
    loadFailed: '无法读取机器人配置',
    saved: '保存成功',
  },
  en: {
    title: 'Bot settings',
    adminOnly: 'Admins only',
    bot: 'Bot',
    botMissing: 'No bot token yet, so users cannot link Telegram',
    botToken: 'Token configured',
    profile: 'Bot profile',
    configure: 'Configure',
    sitePush: 'Site-wide push',
    sitePushDesc: 'Push every incoming email on the site to the given Chat IDs, subject to the forwarding rules in System settings',
    sitePushNoChat: 'No Chat IDs yet. Use Configure to add them',
    sitePushChats: 'Pushing to {n} Chat ID(s)',
    loadFailed: 'Could not load bot settings',
    saved: 'Saved',
  },
}

type DialogKind = 'config' | 'profile' | 'fresh'

/** 个人设置 → Telegram 推送里的管理员区块：机器人 Token、机器人资料与全站推送 */
export function TelegramBotAdmin({
  lang,
  onChanged,
}: {
  lang: Lang
  /** 机器人配置变化后通知上层刷新（例如个人绑定状态） */
  onChanged: () => void
}) {
  const tt = pick(lang, DICT)
  const st = pick(lang, SYS_DICT)
  const [setting, setSetting] = useState<SettingData | null>(null)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dialog, setDialog] = useState<DialogKind | null>(null)
  const [bot, setBot] = useState<{ username: string; name: string } | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await http.get<SettingData>('/setting/query')
      setSetting(data)
      setFailed(false)
      return data
    } catch {
      setFailed(true)
      return null
    }
  }, [])

  const loadBot = useCallback(async (hasToken: boolean) => {
    if (!hasToken) return setBot(null)
    try {
      const data = await http.get<{ username: string; name: string }>('/setting/tgBotProfile')
      setBot({ username: data.username, name: data.name })
    } catch {
      setBot(null)
    }
  }, [])

  useEffect(() => {
    void load().then((data) => data && loadBot(Boolean(data.tgBotToken)))
  }, [load, loadBot])

  const save = async (form: Record<string, unknown>) => {
    if (saving) return false
    setSaving(true)
    try {
      await http.put('/setting/set', form)
      const data = await load()
      if (data) void loadBot(Boolean(data.tgBotToken))
      onChanged()
      return true
    } catch (err) {
      toast.error((err as Error).message)
      return false
    } finally {
      setSaving(false)
    }
  }

  // 换了新 Token：保存后直接进入机器人资料，方便给机器人起名字
  const saveConfig = async (form: Record<string, unknown>) => {
    const ok = await save(form)
    if (ok) {
      toast.success(tt('saved'))
      setDialog(form.tgBotToken ? 'fresh' : null)
    }
    return ok
  }

  const toggleSitePush = (on: boolean) => {
    if (!setting) return
    const prev = setting.tgBotStatus
    setSetting({ ...setting, tgBotStatus: on ? 0 : 1 })
    void save({ tgBotStatus: on ? 0 : 1 }).then((ok) => {
      if (!ok) setSetting((s) => (s ? { ...s, tgBotStatus: prev } : s))
    })
  }

  const chats = setting ? splitList(setting.tgChatId) : []
  const hasToken = Boolean(setting?.tgBotToken)

  return (
    <div>
      <h3 className="mb-2 flex items-center gap-2 px-0.5 text-[13px] font-semibold tracking-tight text-fg">
        {tt('title')}
        <span className="rounded bg-amber-500/12 px-1.5 py-px text-[10.5px] font-medium text-amber-700 dark:text-amber-300">
          {tt('adminOnly')}
        </span>
      </h3>
      <div className="rc-group">
        {!setting ? (
          <div className="rc-row text-[12.5px] text-fg-3">
            {failed ? tt('loadFailed') : <Loader2 className="h-4 w-4 animate-spin" />}
          </div>
        ) : (
          <>
            <div className="rc-row flex-wrap">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#37BBFE] to-[#007DBB] text-white">
                  <TelegramIcon className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium text-fg">
                    {bot?.name || tt('bot')}
                    {bot?.username && <span className="ml-1.5 font-mono text-[12px] font-normal text-fg-3">@{bot.username}</span>}
                  </div>
                  <p className="mt-0.5 truncate text-[12px] text-fg-3">
                    {hasToken ? `${tt('botToken')} · ${setting.tgBotToken}` : tt('botMissing')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {hasToken && (
                  <Button variant="ghost" size="sm" onClick={() => setDialog('profile')}>
                    <Bot className="h-3.5 w-3.5" />
                    {tt('profile')}
                  </Button>
                )}
                <Button variant={hasToken ? 'secondary' : 'primary'} size="sm" onClick={() => setDialog('config')}>
                  <Settings2 className="h-3.5 w-3.5" />
                  {tt('configure')}
                </Button>
              </div>
            </div>

            <div className="rc-row">
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-fg">{tt('sitePush')}</div>
                <p className="mt-0.5 text-[12px] text-fg-3">
                  {tt('sitePushDesc')}
                  {' · '}
                  {chats.length ? tt('sitePushChats').replace('{n}', String(chats.length)) : tt('sitePushNoChat')}
                </p>
              </div>
              <Switch
                checked={setting.tgBotStatus === 0}
                disabled={saving || !hasToken}
                onChange={toggleSitePush}
              />
            </div>
          </>
        )}
      </div>

      <Modal
        open={dialog !== null && Boolean(setting)}
        onOpenChange={(open) => !open && setDialog(null)}
        title={dialog === 'config' ? st('tgBot') : st('tgBotProfile')}
        description={dialog === 'config' ? st('tgBotDesc') : st('tgBotProfileDesc')}
        maxWidth="max-w-lg"
      >
        {setting && dialog === 'config' && (
          <TelegramForm
            setting={setting}
            saving={saving}
            onSave={saveConfig}
            tt={st}
            canSet
            onEditProfile={() => setDialog('profile')}
          />
        )}
        {setting && (dialog === 'profile' || dialog === 'fresh') && (
          <TgBotProfileForm
            key={dialog}
            tt={st}
            canSet
            fresh={dialog === 'fresh'}
            onDone={() => {
              setDialog(null)
              void loadBot(true)
              onChanged()
            }}
          />
        )}
      </Modal>
    </div>
  )
}
