import { useEffect, useState } from 'react'
import { ExternalLink, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { http } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { Button, Input, Modal } from '@/components/ui'
import { pick } from '../kit'
import { TelegramIcon } from './TelegramIcon'

const DICT = {
  zh: {
    title: '使用自己的机器人',
    desc: '自己建一个机器人接收邮件，名字和介绍由你决定',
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
    desc: 'Create your own bot to receive mail, named however you like',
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

export function TelegramOwnBotDialog({
  open,
  onOpenChange,
  lang,
  replacing,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  lang: Lang
  /** 已经有自建机器人，这次是更换 */
  replacing: boolean
  onSaved: () => void
}) {
  const tt = pick(lang, DICT)
  const [token, setToken] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) setToken('')
  }, [open])

  const save = async () => {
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
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <ol className="space-y-2.5 rounded-xl border border-line bg-surface-2/60 px-3.5 py-3">
          {steps.map((text, i) => (
            <li key={i} className="flex items-start gap-2.5 text-[13px] leading-snug text-fg-2">
              <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent-ink">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                {text}
                {i === 0 && (
                  <a
                    href="https://t.me/BotFather"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-1 inline-flex items-center gap-0.5 font-medium text-accent hover:underline"
                  >
                    {tt('openBotFather')}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </span>
            </li>
          ))}
        </ol>

        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-fg-2">{tt('token')}</label>
          <Input
            autoFocus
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
    </Modal>
  )
}
