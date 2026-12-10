import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import {
  BookOpen,
  Check,
  Coffee,
  ExternalLink,
  Github,
  ImageIcon,
  List,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  Send,
  Settings2,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import { http, ApiError, getAssetUrl } from '@/lib/api'
import { Button, Input, Modal } from '@/components/ui'
import { cn } from '@/lib/utils'
import {
  Badge,
  LoadingBlock,
  Select,
  SettingRow,
  Switch,
  pick,
  useConfirm,
  type AdminPageProps,
} from './kit'
import { DICT, fmt, type DictKey } from './sys-settings/dict'
import {
  SYS_SETTING_SECTIONS,
  readSysSectionFromHash,
  type SysSettingSectionId,
} from './sys-settings/sections'
import {
  NoticeToast,
  NumberField,
  StatusText,
  splitList,
  type NoticeData,
  type SettingData,
} from './sys-settings/shared'
import {
  AiFilterForm,
  AutoCleanForm,
  BackgroundForm,
  BlacklistForm,
  EmailPrefixForm,
  ForwardEmailForm,
  ForwardRulesForm,
  NoticeForm,
  OAuthForm,
  ResendForm,
  ResendList,
  S3Form,
  TelegramForm,
  TitleForm,
  TurnstileForm,
  VerifyCountForm,
  WebhookForm,
  type OAuthKey,
  type VerifyCountField,
} from './sys-settings/dialogs'

const CURRENT_VERSION = 'v3.6.1'

type DialogState =
  | {
      type:
        | 'title'
        | 'emailPrefix'
        | 'background'
        | 'resendList'
        | 'blacklist'
        | 'autoClean'
        | 'telegram'
        | 'forwardEmail'
        | 'webhook'
        | 'forwardRules'
        | 's3'
        | 'turnstile'
        | 'notice'
        | 'aiFilter'
    }
  | { type: 'resend'; domain?: string }
  | { type: 'verify'; field: VerifyCountField }
  | { type: 'oauth'; platform: OAuthKey }

type NumberKey = {
  [K in keyof SettingData]-?: SettingData[K] extends number ? K : never
}[keyof SettingData]

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.96 10.96 0 0 0 12 1 11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
      />
    </svg>
  )
}

function LinuxDoIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5">
      <clipPath id="sys-linuxdo-clip">
        <circle cx="12" cy="12" r="11" />
      </clipPath>
      <g clipPath="url(#sys-linuxdo-clip)">
        <rect width="24" height="8" fill="#1c1c1e" />
        <rect y="8" width="24" height="8" fill="#f0f0f0" />
        <rect y="16" width="24" height="8" fill="#ffb003" />
      </g>
      <circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" strokeOpacity="0.12" />
    </svg>
  )
}

const OAUTH_PLATFORMS: Array<{ key: OAuthKey; label: string; icon: ReactNode }> = [
  { key: 'google', label: 'Google', icon: <GoogleIcon /> },
  { key: 'github', label: 'GitHub', icon: <Github className="h-5 w-5 text-fg" /> },
  { key: 'linuxdo', label: 'LinuxDo', icon: <LinuxDoIcon /> },
]

const SUBGROUP_LABELS = {
  zh: {
    access: '注册与登录准入',
    mailboxPolicy: '邮箱创建与数据生命周期',
    brand: '站点品牌标识',
    loginCard: '登录页卡片与背景壁纸',
    mailCore: '收发信核心服务',
    delivery: '发件服务商凭据',
    governance: '垃圾拦截与自动清理',
    pushChannels: '外部实时推送渠道',
    pushScope: '转发范围与过滤规则',
    storageEngine: '存储引擎与 S3 连接',
    turnstilePolicy: '各环节验证触发策略',
    turnstileKeys: 'Cloudflare Turnstile 密钥',
    noticeConfig: '登录后公告弹窗',
    aiExtraction: 'Workers AI 验证码提取',
    oauthProviders: '第三方单点登录提供商',
    aboutInfo: '系统版本与开源社区',
  },
  en: {
    access: 'Registration & Sign-in Access',
    mailboxPolicy: 'Mailbox Rules & Data Lifecycle',
    brand: 'Brand Identity',
    loginCard: 'Sign-in Card & Backdrop',
    mailCore: 'Core Receiving & Sending',
    delivery: 'Delivery Provider Credentials',
    governance: 'Blocklist & Auto Cleanup',
    pushChannels: 'External Push Channels',
    pushScope: 'Forwarding Scope & Rules',
    storageEngine: 'Storage Engine & S3 Connection',
    turnstilePolicy: 'Verification Trigger Policies',
    turnstileKeys: 'Cloudflare Turnstile Keys',
    noticeConfig: 'Sign-in Announcement Popup',
    aiExtraction: 'Workers AI OTP Extraction',
    oauthProviders: 'OAuth2 Identity Providers',
    aboutInfo: 'System Version & Community',
  },
} as const

function maskSiteKey(value: string | null | undefined) {
  return value ? `${String(value).slice(0, 6)}******` : ''
}

function errMsg(err: unknown) {
  return err instanceof ApiError || err instanceof Error ? err.message : String(err)
}

function GroupHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="mb-2 px-0.5 text-[13px] font-semibold tracking-tight text-fg">
      {children}
    </h3>
  )
}

export default function SystemSettingsPage({
  lang,
  hasPerm,
  onRefreshConfig,
}: AdminPageProps) {
  const tt = pick(lang, DICT)
  const sg = SUBGROUP_LABELS[lang]
  const canSet = hasPerm('setting:set')
  const { confirm, confirmElement } = useConfirm(lang)

  const [activeSection, setActiveSection] = useState<SysSettingSectionId>(readSysSectionFromHash)
  const scrollRef = useRef<HTMLDivElement>(null)

  const [setting, setSetting] = useState<SettingData | null>(null)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [pendingKey, setPendingKey] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [notice, setNotice] = useState<(NoticeData & { id: number }) | null>(null)
  const [opacity, setOpacity] = useState(0)
  const [titleDraft, setTitleDraft] = useState('K-Mail')
  const opacityTimer = useRef<number | undefined>(undefined)
  const [hasUpdate, setHasUpdate] = useState(false)
  const [bgBroken, setBgBroken] = useState(false)

  useEffect(() => {
    const syncFromUrl = () => {
      const next = readSysSectionFromHash()
      setActiveSection((prev) => {
        if (prev !== next) {
          scrollRef.current?.scrollTo({ top: 0 })
        }
        return next
      })
    }
    window.addEventListener('hashchange', syncFromUrl)
    window.addEventListener('kmail:sys-sec', syncFromUrl)
    return () => {
      window.removeEventListener('hashchange', syncFromUrl)
      window.removeEventListener('kmail:sys-sec', syncFromUrl)
    }
  }, [])

  const selectMobileSection = (sec: SysSettingSectionId) => {
    setActiveSection(sec)
    history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}#/sys-settings?sec=${sec}`
    )
    window.dispatchEvent(new Event('kmail:sys-sec'))
    scrollRef.current?.scrollTo({ top: 0 })
  }

  const refreshConfigRef = useRef(onRefreshConfig)
  refreshConfigRef.current = onRefreshConfig
  const refreshConfig = useCallback(() => {
    refreshConfigRef.current().catch(() => {})
  }, [])

  const load = useCallback(async (silent = false) => {
    try {
      const data = await http.get<SettingData>('/setting/query')
      setSetting(data)
      setTitleDraft(data.title || 'K-Mail')
      setOpacity(Number(data.loginOpacity) || 0)
      setLoadError('')
    } catch (err) {
      if (silent) toast.error(errMsg(err))
      else setLoadError(errMsg(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    let cancelled = false
    fetch('https://api.github.com/repos/james-6-23/k-mail/releases/latest')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.name) setHasUpdate(data.name !== CURRENT_VERSION)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => () => window.clearTimeout(opacityTimer.current), [])

  useEffect(() => {
    setBgBroken(false)
  }, [setting?.background])

  const openDialog = (d: DialogState) => {
    setDialog(d)
    setDialogOpen(true)
  }

  const save = useCallback(
    async (
      form: Record<string, unknown>,
      opts: { refresh?: boolean; close?: boolean; silentSuccess?: boolean } = {}
    ) => {
      const { refresh = true, close = true } = opts
      if (savingRef.current) return false
      savingRef.current = true
      setSaving(true)
      try {
        await http.put('/setting/set', form)
        toast.success(tt('saveSuccess'))
        if (close) setDialogOpen(false)
        if (refresh) await load(true)
        refreshConfig()
        return true
      } catch (err) {
        toast.error(errMsg(err))
        return false
      } finally {
        savingRef.current = false
        setSaving(false)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [load, refreshConfig, lang]
  )

  const dialogSave = useCallback((form: Record<string, unknown>) => save(form), [save])

  const changeField = async (key: NumberKey, value: number) => {
    if (!setting || savingRef.current) return
    const prev = setting[key]
    setSetting((s) => (s ? { ...s, [key]: value } : s))
    setPendingKey(key)
    const ok = await save({ [key]: value }, { refresh: false, close: false })
    if (!ok) setSetting((s) => (s ? { ...s, [key]: prev } : s))
    setPendingKey(null)
  }

  const changeOpacity = (value: number) => {
    const v = Math.min(1, Math.max(0, Math.round(value * 100) / 100))
    setOpacity(v)
    window.clearTimeout(opacityTimer.current)
    opacityTimer.current = window.setTimeout(async () => {
      const ok = await save({ loginOpacity: v }, { refresh: false, close: false })
      if (ok) setSetting((s) => (s ? { ...s, loginOpacity: v } : s))
      else setOpacity((cur) => (cur === v ? Number(setting?.loginOpacity) || 0 : cur))
    }, 1000)
  }

  const saveBackground = async (image: string) => {
    if (savingRef.current) return false
    savingRef.current = true
    setSaving(true)
    try {
      const key = await http.put<string>('/setting/setBackground', { background: image })
      setSetting((s) => (s ? { ...s, background: key } : s))
      setDialogOpen(false)
      toast.success(tt('saveSuccess'))
      refreshConfig()
      return true
    } catch (err) {
      toast.error(errMsg(err))
      return false
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const removeBackground = async () => {
    const ok = await confirm({
      title: tt('delBackgroundConfirm'),
      danger: true,
      confirmText: tt('delete'),
    })
    if (!ok) return
    try {
      await http.delete('/setting/deleteBackground')
      setSetting((s) => (s ? { ...s, background: null } : s))
      toast.success(tt('delSuccess'))
      refreshConfig()
    } catch (err) {
      toast.error(errMsg(err))
    }
  }

  const saveBlacklist = async (form: {
    blackFrom: string
    blackSubject: string
    blackContent: string
  }) => {
    if (savingRef.current) return false
    savingRef.current = true
    setSaving(true)
    try {
      await http.put('/setting/setBlacklist', form)
      toast.success(tt('setSuccess'))
      setDialogOpen(false)
      await load(true)
      return true
    } catch (err) {
      toast.error(errMsg(err))
      return false
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const clearS3 = () =>
    save({
      bucket: '',
      endpoint: '',
      region: '',
      s3AccessKey: '',
      s3SecretKey: '',
      forcePathStyle: 1,
    })

  const showSavedNotice = () => {
    if (!setting) return
    if (setting.notice === 1) {
      toast.info(tt('noticeDisabledTip'))
      return
    }
    setNotice({
      id: Date.now(),
      notice: setting.notice,
      noticeWidth: setting.noticeWidth,
      noticeTitle: setting.noticeTitle,
      noticeContent: setting.noticeContent,
      noticeType: setting.noticeType,
      noticeDuration: setting.noticeDuration,
      noticePosition: setting.noticePosition,
      noticeOffset: setting.noticeOffset,
    })
  }

  const closeNotice = useCallback(() => setNotice(null), [])

  const sw = (field: NumberKey, on = 0, off = 1) =>
    setting && (
      <Switch
        checked={setting[field] === on}
        loading={pendingKey === field}
        disabled={!canSet || (saving && pendingKey !== field)}
        onChange={(checked) => changeField(field, checked ? on : off)}
      />
    )

  const configBtn = (
    onClick: () => void,
    label: string = tt('configure'),
    icon: ReactNode = <Settings2 className="h-3.5 w-3.5" />
  ) => (
    <Button variant="secondary" size="sm" onClick={onClick}>
      {icon}
      {label}
    </Button>
  )

  const verifyOptions = [
    { value: 0, label: tt('enable') },
    { value: 1, label: tt('disable') },
    { value: 2, label: tt('rulesVerify') },
  ]

  const verifyRow = (label: DictKey, field: NumberKey, countField: VerifyCountField) =>
    setting && (
      <SettingRow
        label={tt(label)}
        hint={fmt(tt('verifyHint'), { count: setting[countField] ?? 1 })}
      >
        <Button
          variant="soft"
          size="sm"
          title={fmt(tt('rulesVerifyTitle'), { count: setting[countField] ?? 1 })}
          disabled={!canSet}
          onClick={() => openDialog({ type: 'verify', field: countField })}
        >
          {fmt(tt('verifyCountBtn'), { count: setting[countField] ?? 1 })}
        </Button>
        <Select
          value={setting[field]}
          onChange={(v) => changeField(field, v)}
          options={verifyOptions}
          disabled={!canSet || saving}
          className="w-28"
        />
      </SettingRow>
    )

  const renderDialog = () => {
    if (!dialog || !setting) return null
    const base = { setting, saving, onSave: dialogSave, tt, canSet }
    switch (dialog.type) {
      case 'title':
        return { title: tt('changeTitle'), body: <TitleForm {...base} /> }
      case 'emailPrefix':
        return {
          title: tt('emailPrefix'),
          desc: tt('emailPrefixHint'),
          body: <EmailPrefixForm {...base} />,
        }
      case 'background':
        return {
          title: tt('backgroundTitle'),
          desc: tt('backgroundWarning'),
          body: (
            <BackgroundForm
              setting={setting}
              saving={saving}
              tt={tt}
              canSet={canSet}
              onSaveBackground={saveBackground}
            />
          ),
        }
      case 'resend':
        return {
          title: tt('addResendToken'),
          desc: tt('resendHint'),
          body: <ResendForm key={dialog.domain || ''} {...base} initialDomain={dialog.domain} />,
        }
      case 'resendList':
        return {
          title: tt('resendTokenList'),
          width: 'max-w-xl',
          body: (
            <ResendList
              setting={setting}
              tt={tt}
              canSet={canSet}
              onEdit={(domain) => setDialog({ type: 'resend', domain })}
            />
          ),
        }
      case 'blacklist':
        return {
          title: tt('blackList'),
          desc: tt('blackListDesc'),
          width: 'max-w-lg',
          body: (
            <BlacklistForm
              setting={setting}
              saving={saving}
              tt={tt}
              canSet={canSet}
              onSaveBlacklist={saveBlacklist}
            />
          ),
        }
      case 'autoClean':
        return {
          title: tt('autoClean'),
          desc: tt('autoCleanDesc'),
          width: 'max-w-lg',
          body: <AutoCleanForm {...base} />,
        }
      case 'telegram':
        return {
          title: tt('tgBot'),
          desc: tt('tgBotDesc'),
          width: 'max-w-lg',
          body: <TelegramForm {...base} />,
        }
      case 'forwardEmail':
        return {
          title: tt('otherEmail'),
          desc: tt('otherEmailDesc'),
          width: 'max-w-lg',
          body: <ForwardEmailForm {...base} />,
        }
      case 'webhook':
        return {
          title: tt('webhook'),
          desc: tt('webhookDesc'),
          width: 'max-w-lg',
          body: <WebhookForm {...base} />,
        }
      case 'forwardRules':
        return {
          title: tt('forwardingRules'),
          desc: tt('forwardingRulesDesc'),
          width: 'max-w-lg',
          body: <ForwardRulesForm {...base} />,
        }
      case 's3':
        return {
          title: tt('s3Configuration'),
          desc: tt('s3Hint'),
          width: 'max-w-lg',
          body: <S3Form {...base} onClear={clearS3} />,
        }
      case 'verify':
        return {
          title: fmt(tt('rulesVerifyTitle'), { count: setting[dialog.field] ?? 1 }),
          body: <VerifyCountForm key={dialog.field} {...base} field={dialog.field} />,
        }
      case 'turnstile':
        return { title: tt('addTurnstileSecret'), body: <TurnstileForm {...base} /> }
      case 'notice':
        return {
          title: tt('noticePopup'),
          desc: tt('noticePopupHint'),
          width: 'max-w-2xl',
          body: (
            <NoticeForm
              {...base}
              onPreview={(data) => setNotice({ ...data, id: Date.now() })}
            />
          ),
        }
      case 'aiFilter':
        return {
          title: tt('codeRecognitionRules'),
          desc: tt('codeRecognitionRulesDesc'),
          width: 'max-w-lg',
          body: <AiFilterForm {...base} />,
        }
      case 'oauth': {
        const p = OAUTH_PLATFORMS.find((x) => x.key === dialog.platform)
        return {
          title: `${tt('oauthSetting')} · ${p?.label ?? ''}`,
          icon: p?.icon,
          body: <OAuthForm key={dialog.platform} {...base} platform={dialog.platform} />,
        }
      }
    }
  }

  const activeMeta =
    SYS_SETTING_SECTIONS.find((sec) => sec.id === activeSection) ?? SYS_SETTING_SECTIONS[0]
  const ActiveIcon = activeMeta.icon

  if (!setting) {
    return (
      <div className="rc-canvas flex h-full min-w-0 flex-1 flex-col items-center justify-center p-6">
        {loadError ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/12 text-red-500">
              <TriangleAlert className="h-5 w-5" />
            </div>
            <div className="text-[14px] font-medium text-fg">{tt('loadFailed')}</div>
            <div className="max-w-sm text-xs text-fg-3">{loadError}</div>
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              {tt('retry')}
            </Button>
          </div>
        ) : (
          <LoadingBlock />
        )}
      </div>
    )
  }

  const dlg = renderDialog()
  const s = setting
  const resendCount = Object.keys(s.resendTokens || {}).length
  const blackCount =
    splitList(s.blackFrom).length +
    splitList(s.blackSubject).length +
    splitList(s.blackContent).length
  const aiFilterCount = splitList(s.aiCodeFilter).length
  const s3Configured = Boolean(s.bucket && s.endpoint)
  const bgUrl = s.background ? getAssetUrl(s.background) : ''

  return (
    <div className="rc-canvas flex h-full min-w-0 flex-1 flex-col overflow-hidden">
      {/* 仅在移动端（侧边栏收起时）展示紧凑型二级子页切换条；桌面端完全通过左侧边栏二级列表切换 */}
      <div className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-line bg-surface/35 px-3.5 py-2 md:hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {SYS_SETTING_SECTIONS.map((sec) => {
          const SecIcon = sec.icon
          const active = activeSection === sec.id
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => selectMobileSection(sec.id)}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                active
                  ? 'bg-accent text-white shadow-xs'
                  : 'bg-surface/80 text-fg-2 hover:text-fg'
              )}
            >
              <SecIcon className="h-3.5 w-3.5" />
              <span>{sec.shortLabel[lang]}</span>
            </button>
          )
        })}
      </div>

      {/* 右侧独立单模块设置画布 */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-6 lg:px-10">
        <motion.div
          key={activeSection}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto flex w-full max-w-[680px] flex-col gap-6 pb-12"
        >
          {/* Raycast 风格当前配置模块专属横幅头 */}
          <div className="rc-group flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-3.5">
              <div
                className={cn(
                  'relative flex h-11 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_4px_12px_rgba(0,0,0,0.22)]',
                  activeMeta.squircleClass
                )}
              >
                <div className="absolute inset-0 bg-gradient-to-tr from-black/30 via-transparent to-white/20" />
                <ActiveIcon className="relative h-5 w-5 text-white drop-shadow" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-fg-3">
                  <span>{tt('pageTitle')}</span>
                  <span>/</span>
                  <span className="text-accent-ink">{activeMeta.shortLabel[lang]}</span>
                </div>
                <h1 className="truncate text-[15px] font-semibold tracking-tight text-fg">
                  {activeMeta.label[lang]}
                </h1>
                <p className="mt-0.5 line-clamp-1 text-[12px] text-fg-3">
                  {activeMeta.desc[lang]}
                </p>
              </div>
            </div>

            {activeSection === 'storage' && (
              <Badge tone="blue" className="px-2.5 py-1 text-xs">
                {s.storageType || 'R2 / KV'}
              </Badge>
            )}
            {activeSection === 'notice' && (
              <Button variant="soft" size="sm" onClick={showSavedNotice}>
                <Megaphone className="h-3.5 w-3.5" />
                {tt('popUpBtn')}
              </Button>
            )}
            {activeSection === 'about' && (
              <Badge tone={hasUpdate ? 'red' : 'green'} className="px-2.5 py-1 font-mono text-xs">
                {CURRENT_VERSION}
              </Badge>
            )}
          </div>

          {!canSet && (
            <div className="flex items-center gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-[13px] text-amber-600 dark:text-amber-300">
              <TriangleAlert className="h-4 w-4 shrink-0" />
              {tt('readOnly')}
            </div>
          )}

          {/* ==================== 1. 基本设置 ==================== */}
          {activeSection === 'general' && (
            <>
              <div>
                <GroupHeading>{sg.access}</GroupHeading>
                <div className="rc-group">
                  <SettingRow label={tt('websiteReg')} hint={tt('websiteRegHint')}>
                    {sw('register')}
                  </SettingRow>
                  <SettingRow label={tt('loginDomain')} hint={tt('loginDomainHint')}>
                    {sw('loginDomain', 1, 0)}
                  </SettingRow>
                  <SettingRow label={tt('regKey')} hint={tt('regKeyHint')}>
                    <Select
                      value={s.regKey}
                      onChange={(v) => changeField('regKey', v)}
                      disabled={!canSet || saving}
                      className="w-28"
                      options={[
                        { value: 0, label: tt('enable') },
                        { value: 1, label: tt('disable') },
                        { value: 2, label: tt('optional') },
                      ]}
                    />
                  </SettingRow>
                </div>
              </div>

              <div>
                <GroupHeading>{sg.mailboxPolicy}</GroupHeading>
                <div className="rc-group">
                  <SettingRow label={tt('addAccount')} hint={tt('addAccountHint')}>
                    {sw('addEmail')}
                  </SettingRow>
                  <SettingRow label={tt('multipleEmail')} hint={tt('multipleEmailDesc')}>
                    {sw('manyEmail')}
                  </SettingRow>
                  <SettingRow label={tt('syncDelete')} hint={tt('syncDeleteDesc')}>
                    {sw('syncDelete')}
                  </SettingRow>
                  <SettingRow label={tt('emailPrefix')} hint={tt('emailPrefixHint')}>
                    <span className="text-xs text-fg-3">
                      {fmt(tt('prefixSummary'), { n: Math.max(1, s.minEmailPrefix || 1) })}
                      {s.emailPrefixFilter?.length ? ` · ${s.emailPrefixFilter.length}` : ''}
                    </span>
                    {configBtn(() => openDialog({ type: 'emailPrefix' }))}
                  </SettingRow>
                </div>
              </div>
            </>
          )}

          {/* ==================== 2. 个性化 ==================== */}
          {activeSection === 'custom' && (
            <>
              <div>
                <GroupHeading>{sg.brand}</GroupHeading>
                <div className="rc-group">
                  <SettingRow label={tt('websiteTitle')} hint={tt('websiteTitleHint')}>
                    <div className="flex items-center gap-2">
                      <Input
                        value={titleDraft}
                        disabled={!canSet}
                        placeholder="K-Mail"
                        onChange={(e) => setTitleDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            const next = titleDraft.trim() || 'K-Mail'
                            setTitleDraft(next)
                            void save({ title: next }, { close: false })
                          }
                        }}
                        className="h-9 w-44 text-[13px] sm:w-56"
                      />
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={!canSet || saving || (titleDraft.trim() || 'K-Mail') === (s.title || 'K-Mail')}
                        onClick={() => {
                          const next = titleDraft.trim() || 'K-Mail'
                          setTitleDraft(next)
                          void save({ title: next }, { close: false })
                        }}
                      >
                        {saving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        {tt('save')}
                      </Button>
                    </div>
                  </SettingRow>
                </div>
              </div>

              <div>
                <GroupHeading>{sg.loginCard}</GroupHeading>
                <div className="rc-group">
                  <SettingRow label={tt('loginBoxOpacity')} hint={tt('loginBoxOpacityHint')}>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={opacity}
                      disabled={!canSet}
                      onChange={(e) => changeOpacity(Number(e.target.value))}
                      className="w-32 cursor-pointer accent-[var(--c-accent)] disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <NumberField
                      value={opacity}
                      onChange={changeOpacity}
                      min={0}
                      max={1}
                      step={0.01}
                      integer={false}
                      disabled={!canSet}
                      className="h-9 w-20"
                    />
                  </SettingRow>
                  <SettingRow label={tt('loginBackground')} hint={tt('loginBackgroundHint')}>
                    <div className="flex items-center gap-3">
                      {bgUrl && !bgBroken ? (
                        <a
                          href={bgUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block overflow-hidden rounded-xl border border-line"
                        >
                          <img
                            src={bgUrl}
                            alt=""
                            onError={() => setBgBroken(true)}
                            className="h-[92px] w-40 object-cover transition-transform hover:scale-105"
                          />
                        </a>
                      ) : (
                        <div className="flex h-[92px] w-40 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong bg-surface-2 text-fg-3">
                          <ImageIcon className="h-5 w-5" strokeWidth={1.6} />
                          <span className="text-[11px]">{tt('noBackground')}</span>
                        </div>
                      )}
                      <div className="flex flex-col gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!canSet}
                          onClick={() => openDialog({ type: 'background' })}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          {tt('edit')}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={!canSet || !s.background}
                          onClick={removeBackground}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {tt('delete')}
                        </Button>
                      </div>
                    </div>
                  </SettingRow>
                </div>
              </div>
            </>
          )}

          {/* ==================== 3. 邮件设置 ==================== */}
          {activeSection === 'email' && (
            <>
              <div>
                <GroupHeading>{sg.mailCore}</GroupHeading>
                <div className="rc-group">
                  <SettingRow label={tt('receiveEmail')}>{sw('receive')}</SettingRow>
                  <SettingRow label={tt('autoRefresh')} hint={tt('autoRefreshDesc')}>
                    {sw('autoRefresh', 2, 1)}
                  </SettingRow>
                  <SettingRow label={tt('sendEmail')}>{sw('send')}</SettingRow>
                  <SettingRow label={tt('noRecipientTitle')} hint={tt('noRecipientDesc')}>
                    {sw('noRecipient')}
                  </SettingRow>
                </div>
              </div>

              <div>
                <GroupHeading>{sg.delivery}</GroupHeading>
                <div className="rc-group">
                  {s.hasCfEmail ? (
                    <SettingRow label={tt('cloudflareEmailSending')} hint={tt('cfEmailHint')}>
                      <Badge tone="green">{tt('enabled')}</Badge>
                    </SettingRow>
                  ) : (
                    <SettingRow label={tt('resendToken')} hint={tt('resendHint')}>
                      {configBtn(
                        () => openDialog({ type: 'resendList' }),
                        `${tt('view')} · ${fmt(tt('tokenCount'), { n: resendCount })}`,
                        <List className="h-3.5 w-3.5" />
                      )}
                      <Button
                        variant="soft"
                        size="sm"
                        disabled={!canSet}
                        onClick={() => openDialog({ type: 'resend' })}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {tt('add')}
                      </Button>
                    </SettingRow>
                  )}
                </div>
              </div>

              <div>
                <GroupHeading>{sg.governance}</GroupHeading>
                <div className="rc-group">
                  <SettingRow label={tt('blackList')} hint={tt('blackListDesc')}>
                    {blackCount > 0 && (
                      <span className="text-xs text-fg-3">
                        {fmt(tt('blackSummary'), { n: blackCount })}
                      </span>
                    )}
                    {configBtn(() => openDialog({ type: 'blacklist' }))}
                  </SettingRow>
                  <SettingRow label={tt('autoClean')} hint={tt('autoCleanDesc')}>
                    {s.autoCleanDays > 0 ? (
                      <Badge tone="blue">
                        {fmt(tt('autoCleanRetain'), { days: s.autoCleanDays })}
                      </Badge>
                    ) : (
                      <StatusText on={false} tt={tt} />
                    )}
                    {configBtn(() => openDialog({ type: 'autoClean' }))}
                  </SettingRow>
                </div>
              </div>
            </>
          )}

          {/* ==================== 4. 邮件推送 ==================== */}
          {activeSection === 'push' && (
            <>
              <div>
                <GroupHeading>{sg.pushChannels}</GroupHeading>
                <div className="rc-group">
                  <SettingRow label={tt('tgBot')} hint={tt('tgBotDesc')}>
                    <StatusText on={s.tgBotStatus === 0} tt={tt} />
                    {configBtn(() => openDialog({ type: 'telegram' }))}
                  </SettingRow>
                  <SettingRow label={tt('otherEmail')} hint={tt('otherEmailDesc')}>
                    <StatusText on={s.forwardStatus === 0} tt={tt} />
                    {configBtn(() => openDialog({ type: 'forwardEmail' }))}
                  </SettingRow>
                  <SettingRow label={tt('webhook')} hint={tt('webhookDesc')}>
                    <StatusText on={s.webhookStatus === 0} tt={tt} />
                    {configBtn(() => openDialog({ type: 'webhook' }))}
                  </SettingRow>
                </div>
              </div>

              <div>
                <GroupHeading>{sg.pushScope}</GroupHeading>
                <div className="rc-group">
                  <SettingRow label={tt('forwardingRules')} hint={tt('forwardingRulesDesc')}>
                    <Badge tone={s.ruleType === 0 ? 'gray' : 'violet'}>
                      {s.ruleType === 0 ? tt('forwardAll') : tt('rules')}
                    </Badge>
                    {configBtn(() => openDialog({ type: 'forwardRules' }))}
                  </SettingRow>
                </div>
              </div>
            </>
          )}

          {/* ==================== 5. 对象存储 ==================== */}
          {activeSection === 'storage' && (
            <div>
              <GroupHeading>{sg.storageEngine}</GroupHeading>
              <div className="rc-group">
                <SettingRow label={tt('storageType')} hint={tt('storageTypeHint')}>
                  <Badge tone="blue" className="px-2.5 text-xs">
                    {s.storageType || '—'}
                  </Badge>
                </SettingRow>
                <SettingRow label={tt('s3Configuration')} hint={tt('s3Hint')}>
                  {s3Configured && <Badge tone="green">{tt('s3Configured')}</Badge>}
                  {configBtn(() => openDialog({ type: 's3' }))}
                </SettingRow>
              </div>
            </div>
          )}

          {/* ==================== 6. Turnstile 人机验证 ==================== */}
          {activeSection === 'turnstile' && (
            <>
              <div>
                <GroupHeading>{sg.turnstilePolicy}</GroupHeading>
                <div className="rc-group">
                  {verifyRow('signUpVerification', 'registerVerify', 'regVerifyCount')}
                  {verifyRow('loginVerification', 'loginVerify', 'loginVerifyCount')}
                  {verifyRow('addEmailVerification', 'addEmailVerify', 'addVerifyCount')}
                </div>
              </div>

              <div>
                <GroupHeading>{sg.turnstileKeys}</GroupHeading>
                <div className="rc-group">
                  <SettingRow label={tt('siteKey')}>
                    <span className="font-mono text-xs text-fg-2">
                      {maskSiteKey(s.siteKey) || (
                        <span className="font-sans text-fg-3">{tt('notSet')}</span>
                      )}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!canSet}
                      onClick={() => openDialog({ type: 'turnstile' })}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      {tt('edit')}
                    </Button>
                  </SettingRow>
                  <SettingRow label={tt('secretKey')}>
                    <span className="font-mono text-xs text-fg-2">
                      {s.secretKey || (
                        <span className="font-sans text-fg-3">{tt('notSet')}</span>
                      )}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!canSet}
                      onClick={() => openDialog({ type: 'turnstile' })}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      {tt('edit')}
                    </Button>
                  </SettingRow>
                </div>
              </div>
            </>
          )}

          {/* ==================== 7. 系统公告 ==================== */}
          {activeSection === 'notice' && (
            <div>
              <GroupHeading>{sg.noticeConfig}</GroupHeading>
              <div className="rc-group">
                <SettingRow label={tt('noticePopup')} hint={tt('noticePopupHint')}>
                  <StatusText on={s.notice === 0} tt={tt} />
                  {configBtn(() => openDialog({ type: 'notice' }))}
                </SettingRow>
                <SettingRow label={tt('popUp')} hint={tt('popUpHint')}>
                  <Button variant="soft" size="sm" onClick={showSavedNotice}>
                    <Megaphone className="h-3.5 w-3.5" />
                    {tt('popUpBtn')}
                  </Button>
                </SettingRow>
              </div>
            </div>
          )}

          {/* ==================== 8. Workers AI ==================== */}
          {activeSection === 'ai' && (
            <div>
              <GroupHeading>{sg.aiExtraction}</GroupHeading>
              <div className="rc-group">
                <SettingRow label={tt('codeRecognition')} hint={tt('codeRecognitionHint')}>
                  {sw('aiCode')}
                </SettingRow>
                <SettingRow
                  label={tt('codeRecognitionRules')}
                  hint={tt('codeRecognitionRulesDesc')}
                >
                  <span className="text-xs text-fg-3">
                    {aiFilterCount > 0
                      ? fmt(tt('blackSummary'), { n: aiFilterCount })
                      : tt('allSenders')}
                  </span>
                  {configBtn(() => openDialog({ type: 'aiFilter' }))}
                </SettingRow>
              </div>
            </div>
          )}

          {/* ==================== 9. OAuth2 登录 ==================== */}
          {activeSection === 'oauth' && (
            <div>
              <GroupHeading>{sg.oauthProviders}</GroupHeading>
              <div className="rc-group">
                {OAUTH_PLATFORMS.map((p) => (
                  <SettingRow
                    key={p.key}
                    label={
                      <span className="inline-flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-2">
                          {p.icon}
                        </span>
                        {p.label}
                      </span>
                    }
                  >
                    <StatusText on={s[`${p.key}Switch`] === 0} tt={tt} />
                    {configBtn(() => openDialog({ type: 'oauth', platform: p.key }))}
                  </SettingRow>
                ))}
              </div>
            </div>
          )}

          {/* ==================== 10. 关于系统 ==================== */}
          {activeSection === 'about' && (
            <div>
              <GroupHeading>{sg.aboutInfo}</GroupHeading>
              <div className="rc-group">
                <SettingRow label={tt('version')}>
                  <a
                    href="https://github.com/james-6-23/k-mail/releases"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 font-mono text-[13px] font-medium text-fg-2 hover:text-accent"
                  >
                    {CURRENT_VERSION}
                    {hasUpdate && <Badge tone="red">{tt('hasUpdate')}</Badge>}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </SettingRow>
                <SettingRow label={tt('community')}>
                  <a
                    href="https://github.com/james-6-23/k-mail"
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Button variant="secondary" size="sm" tabIndex={-1}>
                      <Github className="h-3.5 w-3.5" />
                      GitHub
                    </Button>
                  </a>
                  <a href="https://t.me/cloud_mail_tg" target="_blank" rel="noreferrer">
                    <Button variant="secondary" size="sm" tabIndex={-1}>
                      <Send className="h-3.5 w-3.5" />
                      Telegram
                    </Button>
                  </a>
                </SettingRow>
                <SettingRow label={tt('support')}>
                  <a
                    href="https://docs.skymail.ink/support.html"
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Button variant="secondary" size="sm" tabIndex={-1}>
                      <Coffee className="h-3.5 w-3.5" />
                      {tt('supportDesc')}
                    </Button>
                  </a>
                </SettingRow>
                <SettingRow label={tt('help')}>
                  <a href="https://docs.skymail.ink" target="_blank" rel="noreferrer">
                    <Button variant="secondary" size="sm" tabIndex={-1}>
                      <BookOpen className="h-3.5 w-3.5" />
                      {tt('document')}
                    </Button>
                  </a>
                </SettingRow>
              </div>
            </div>
          )}
        </motion.div>
      </div>

      <Modal
        open={dialogOpen && Boolean(dlg)}
        onOpenChange={setDialogOpen}
        title={dlg?.title || ''}
        description={dlg && 'desc' in dlg ? dlg.desc : undefined}
        icon={dlg && 'icon' in dlg ? dlg.icon : undefined}
        maxWidth={(dlg && 'width' in dlg && dlg.width) || 'max-w-md'}
      >
        {dlg?.body}
      </Modal>

      {confirmElement}
      <NoticeToast data={notice} onClose={closeNotice} />
    </div>
  )
}
