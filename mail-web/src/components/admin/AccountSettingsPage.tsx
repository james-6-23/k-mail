import { useMemo, useState } from 'react'
import DOMPurify from 'dompurify'
import { Check, Loader2, Lock, Megaphone, Monitor, Moon, Pencil, Sun, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { http } from '@/lib/api'
import { useTheme, type ThemeMode } from '@/lib/theme'
import { cn, getAvatarTone, getInitials } from '@/lib/utils'
import { Button, Input, Modal } from '@/components/ui'
import { ThemePreviewMini } from '@/components/Modals'
import { Badge, Field, PageShell, Section, SettingRow, pick, useConfirm, type AdminPageProps } from './kit'

const DICT = {
  zh: {
    title: '个人设置',
    desc: '管理你的资料、外观偏好与账户安全',
    profile: '个人资料',
    username: '用户名',
    email: '邮箱账号',
    role: '角色',
    sendCount: '今日已发送',
    change: '修改',
    save: '保存',
    cancel: '取消',
    emptyName: '用户名不能为空',
    saved: '保存成功',
    password: '登录密码',
    passwordHint: '修改后其他设备上的登录会失效',
    changePwd: '修改密码',
    newPwd: '新密码',
    confirmPwd: '确认新密码',
    emptyPwd: '请输入新密码',
    pwdLength: '密码至少 6 位',
    pwdMismatch: '两次输入的密码不一致',
    appearance: '外观',
    theme: '主题',
    light: '浅色',
    dark: '深色',
    system: '跟随系统',
    language: '界面语言',
    notice: '站点公告',
    noticeHint: '查看管理员发布的公告',
    viewNotice: '查看公告',
    danger: '危险操作',
    deleteAccount: '注销账户',
    deleteHint: '注销后账户及其所有邮箱、邮件将被删除，且无法恢复',
    deleteConfirmTitle: '确定要注销账户吗？',
    deleteConfirmDesc: '此操作不可撤销，账户下的所有邮箱与邮件都会被删除。',
    deleteBtn: '确认注销',
    deleted: '账户已注销',
  },
  en: {
    title: 'Account',
    desc: 'Manage your profile, appearance and account security',
    profile: 'Profile',
    username: 'Username',
    email: 'Email',
    role: 'Role',
    sendCount: 'Sent today',
    change: 'Edit',
    save: 'Save',
    cancel: 'Cancel',
    emptyName: 'Username cannot be empty',
    saved: 'Saved',
    password: 'Password',
    passwordHint: 'Other devices will be signed out after changing it',
    changePwd: 'Change password',
    newPwd: 'New password',
    confirmPwd: 'Confirm new password',
    emptyPwd: 'Please enter a new password',
    pwdLength: 'Password must be at least 6 characters',
    pwdMismatch: 'Passwords do not match',
    appearance: 'Appearance',
    theme: 'Theme',
    light: 'Light',
    dark: 'Dark',
    system: 'System',
    language: 'Language',
    notice: 'Announcement',
    noticeHint: 'View the announcement published by the administrator',
    viewNotice: 'View',
    danger: 'Danger zone',
    deleteAccount: 'Delete account',
    deleteHint: 'Your account, mailboxes and emails will be permanently deleted',
    deleteConfirmTitle: 'Delete your account?',
    deleteConfirmDesc: 'This cannot be undone. All mailboxes and emails under this account will be deleted.',
    deleteBtn: 'Delete',
    deleted: 'Account deleted',
  },
}

export default function AccountSettingsPage({ lang, user, config, hasPerm, onLogout, onChangeLang }: AdminPageProps) {
  const tt = pick(lang, DICT)
  const { mode, setMode } = useTheme()
  const { confirm, confirmElement } = useConfirm(lang)

  const [name, setName] = useState(user.name)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState(user.name)
  const [savingName, setSavingName] = useState(false)

  const [pwdOpen, setPwdOpen] = useState(false)
  const [pwd, setPwd] = useState('')
  const [pwd2, setPwd2] = useState('')
  const [savingPwd, setSavingPwd] = useState(false)

  const [noticeOpen, setNoticeOpen] = useState(false)

  const noticeHtml = useMemo(
    () => (config.noticeContent ? DOMPurify.sanitize(config.noticeContent) : ''),
    [config.noticeContent]
  )

  const sendCount = (user as unknown as { sendCount?: number }).sendCount

  async function saveName() {
    const next = nameDraft.trim()
    if (!next) {
      toast.error(tt('emptyName'))
      return
    }
    if (next === name) {
      setEditingName(false)
      return
    }
    setSavingName(true)
    try {
      await http.put('/account/setName', { name: next, accountId: user.account.accountId })
      setName(next)
      setEditingName(false)
      toast.success(tt('saved'))
    } catch (err: any) {
      toast.error(err?.message || 'Failed')
    } finally {
      setSavingName(false)
    }
  }

  async function savePassword() {
    if (savingPwd) return
    if (!pwd) return void toast.error(tt('emptyPwd'))
    if (pwd.length < 6) return void toast.error(tt('pwdLength'))
    if (pwd !== pwd2) return void toast.error(tt('pwdMismatch'))
    setSavingPwd(true)
    try {
      await http.put('/my/resetPassword', { password: pwd })
      toast.success(tt('saved'))
      setPwdOpen(false)
      setPwd('')
      setPwd2('')
    } catch (err: any) {
      toast.error(err?.message || 'Failed')
    } finally {
      setSavingPwd(false)
    }
  }

  async function deleteAccount() {
    const ok = await confirm({
      title: tt('deleteConfirmTitle'),
      description: tt('deleteConfirmDesc'),
      confirmText: tt('deleteBtn'),
      danger: true,
    })
    if (!ok) return
    try {
      await http.delete('/my/delete')
      toast.success(tt('deleted'))
      localStorage.removeItem('token')
      onLogout()
    } catch (err: any) {
      toast.error(err?.message || 'Failed')
    }
  }

  const themes: Array<{ id: ThemeMode; label: string; icon: React.ReactNode }> = [
    { id: 'light', label: tt('light'), icon: <Sun className="h-3.5 w-3.5" /> },
    { id: 'dark', label: tt('dark'), icon: <Moon className="h-3.5 w-3.5" /> },
    { id: 'system', label: tt('system'), icon: <Monitor className="h-3.5 w-3.5" /> },
  ]

  return (
    <PageShell title={tt('title')} description={tt('desc')}>
      <div className="mx-auto max-w-3xl space-y-5">
        {/* 资料卡 */}
        <Section>
          <div className="flex items-center gap-4 border-b border-line px-5 py-5">
            <span
              className={cn(
                'flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-xl font-semibold',
                getAvatarTone(user.email)
              )}
            >
              {getInitials(name, user.email)}
            </span>
            <div className="min-w-0">
              <div className="truncate text-lg font-semibold text-fg">{name || user.email}</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-fg-3">
                <span className="truncate">{user.email}</span>
                {user.role?.name && <Badge tone="blue">{user.role.name}</Badge>}
              </div>
            </div>
          </div>

          <SettingRow label={tt('username')}>
            {editingName ? (
              <div className="flex items-center gap-2">
                <Input
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void saveName()
                    if (e.key === 'Escape') setEditingName(false)
                  }}
                  autoFocus
                  className="h-9 w-48"
                />
                <Button variant="ghost" size="sm" onClick={() => setEditingName(false)}>
                  {tt('cancel')}
                </Button>
                <Button variant="primary" size="sm" onClick={saveName} disabled={savingName}>
                  {savingName ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  {tt('save')}
                </Button>
              </div>
            ) : (
              <>
                <span className="text-[13px] text-fg-2">{name}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setNameDraft(name)
                    setEditingName(true)
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {tt('change')}
                </Button>
              </>
            )}
          </SettingRow>
          <SettingRow label={tt('email')}>
            <span className="text-[13px] text-fg-2">{user.email}</span>
          </SettingRow>
          {typeof sendCount === 'number' && (
            <SettingRow label={tt('sendCount')}>
              <span className="text-[13px] tabular-nums text-fg-2">{sendCount}</span>
            </SettingRow>
          )}
          <SettingRow label={tt('password')} hint={tt('passwordHint')}>
            <Button variant="secondary" size="sm" onClick={() => setPwdOpen(true)}>
              <Lock className="h-3.5 w-3.5" />
              {tt('changePwd')}
            </Button>
          </SettingRow>
        </Section>

        {/* 外观 */}
        <Section title={tt('appearance')}>
          <SettingRow label={tt('theme')} stacked>
            <div className="grid max-w-md grid-cols-3 gap-3">
              {themes.map((item) => {
                const active = mode === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    className={cn(
                      'flex flex-col gap-2 rounded-2xl border-2 p-1.5 text-left transition-all cursor-pointer active:scale-[0.98]',
                      active ? 'border-accent' : 'border-transparent hover:border-line-strong'
                    )}
                  >
                    <ThemePreviewMini variant={item.id} />
                    <span
                      className={cn(
                        'flex items-center gap-1.5 px-1 pb-0.5 text-[13px] font-medium',
                        active ? 'text-accent-ink' : 'text-fg-2'
                      )}
                    >
                      {item.icon}
                      {item.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </SettingRow>
          <SettingRow label={tt('language')}>
            <div className="inline-flex rounded-full bg-surface-2 p-1">
              {(
                [
                  { id: 'zh', label: '简体中文' },
                  { id: 'en', label: 'English' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeLang(item.id)}
                  className={cn(
                    'rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors cursor-pointer',
                    lang === item.id ? 'bg-surface text-fg shadow-card' : 'text-fg-3 hover:text-fg'
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </SettingRow>
        </Section>

        {/* 公告 */}
        {noticeHtml && (
          <Section title={tt('notice')}>
            <SettingRow label={config.noticeTitle || tt('notice')} hint={tt('noticeHint')}>
              <Button variant="secondary" size="sm" onClick={() => setNoticeOpen(true)}>
                <Megaphone className="h-3.5 w-3.5" />
                {tt('viewNotice')}
              </Button>
            </SettingRow>
          </Section>
        )}

        {/* 危险操作 */}
        {hasPerm('my:delete') && (
          <Section title={tt('danger')} className="border-red-200 dark:border-red-500/25">
            <SettingRow label={tt('deleteAccount')} hint={tt('deleteHint')}>
              <Button variant="danger" size="sm" onClick={deleteAccount}>
                <Trash2 className="h-3.5 w-3.5" />
                {tt('deleteAccount')}
              </Button>
            </SettingRow>
          </Section>
        )}
      </div>

      <Modal
        open={pwdOpen}
        onOpenChange={setPwdOpen}
        title={tt('changePwd')}
        description={tt('passwordHint')}
        icon={<Lock className="h-5 w-5" />}
        maxWidth="max-w-sm"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void savePassword()
          }}
        >
          <Field label={tt('newPwd')}>
            <Input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} autoComplete="new-password" autoFocus />
          </Field>
          <Field label={tt('confirmPwd')}>
            <Input type="password" value={pwd2} onChange={(e) => setPwd2(e.target.value)} autoComplete="new-password" />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setPwdOpen(false)}>
              {tt('cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={savingPwd}>
              {savingPwd && <Loader2 className="h-4 w-4 animate-spin" />}
              {tt('save')}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={noticeOpen}
        onOpenChange={setNoticeOpen}
        title={config.noticeTitle || tt('notice')}
        icon={<Megaphone className="h-5 w-5" />}
        maxWidth="max-w-lg"
      >
        <div
          className="max-h-[60vh] overflow-y-auto text-sm leading-relaxed text-fg-2 [&_a]:text-accent [&_a]:underline"
          dangerouslySetInnerHTML={{ __html: noticeHtml }}
        />
      </Modal>

      {confirmElement}
    </PageShell>
  )
}
