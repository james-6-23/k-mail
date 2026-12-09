import React, { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError, type WebsiteConfig } from '@/lib/api'
import { useTheme } from '@/lib/theme'
import { getText, type Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui'
import { AppearancePopover } from '@/components/AppearancePopover'
import { authText } from '@/components/auth/texts'
import {
  EmailField,
  fieldClass,
  fieldIconClass,
  fieldInputClass,
  toFullEmail,
} from '@/components/auth/fields'
import { cvtR2Url, getEmailName, isEmail, isVerifyRequired } from '@/components/auth/verify'
import { useTurnstileGate } from '@/components/auth/useTurnstileGate'
import {
  consumeOAuthCallback,
  getEnabledProviders,
  getOAuthRedirectUri,
  startOAuth,
} from '@/components/auth/oauth'
import { GithubIcon, OAuthButtons } from '@/components/auth/OAuthButtons'
import { OAuthBindDialog } from '@/components/auth/OAuthBindDialog'

export interface LoginScreenProps {
  config: WebsiteConfig
  lang: Lang
  onToggleLang: () => void
  onAuthenticated: (token: string) => void
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]
const PROJECT_URL = 'https://github.com/maillab/cloud-mail'

function errMessage(err: unknown): string {
  return err instanceof Error && err.message ? err.message : 'Auth failed'
}

export function LoginScreen({
  config,
  lang,
  onToggleLang,
  onAuthenticated,
}: LoginScreenProps) {
  const { isDark, toggleQuick } = useTheme()
  const t = (k: Parameters<typeof getText>[1]) => getText(lang, k)
  const at = (k: Parameters<typeof authText>[1], v?: Record<string, string | number>) =>
    authText(lang, k, v)

  const hideDomain = config.loginDomain === 1
  const domains = config.domainList?.length
    ? config.domainList
    : hideDomain
      ? []
      : ['@example.com']
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [prefix, setPrefix] = useState('')
  const [domain, setDomain] = useState(domains[0] || '')
  const [password, setPassword] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [regCode, setRegCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [verifyOpen, setVerifyOpen] = useState({
    login: !!config.loginVerifyOpen,
    register: !!config.regVerifyOpen,
  })
  const [oauthLoading, setOAuthLoading] = useState(false)
  const [bindUserId, setBindUserId] = useState<string | null>(null)

  const allowRegister = config.register === 0
  const title = config.title || 'K-Mail'
  const providers = getEnabledProviders(config)
  const backgroundUrl = cvtR2Url(config.background, config)
  const opacity = Math.min(1, Math.max(0, Number(config.loginOpacity ?? 0.88)))
  const cardBg = isDark
    ? `rgba(22, 24, 38, ${opacity})`
    : `rgba(255, 255, 255, ${opacity})`

  const submitRef = useRef<() => void>(() => {})
  const gate = useTurnstileGate({
    siteKey: config.siteKey,
    lang,
    onVerified: () => submitRef.current(),
  })
  const { clear: clearGate } = gate

  useEffect(() => {
    setVerifyOpen({
      login: !!config.loginVerifyOpen,
      register: !!config.regVerifyOpen,
    })
  }, [config.loginVerifyOpen, config.regVerifyOpen])

  useEffect(() => {
    clearGate()
  }, [mode, clearGate])

  useEffect(() => {
    const cb = consumeOAuthCallback()
    if (!cb) return
    setOAuthLoading(true)
    api
      .oauthLogin(cb.provider, cb.code, getOAuthRedirectUri())
      .then((data) => {
        if (!data.token) {
          setBindUserId(data.userInfo.oauthUserId)
          setOAuthLoading(false)
          toast.warning(at('oauthBindHint'), { duration: 4000 })
          return
        }
        onAuthenticated(data.token)
      })
      .catch((err) => {
        setOAuthLoading(false)
        toast.error(errMessage(err))
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function submitLogin() {
    const input = prefix.trim()
    if (!input) {
      toast.error(at('emptyEmail'))
      return
    }
    const email = toFullEmail(input, domain, hideDomain)
    if (!isEmail(email)) {
      toast.error(at('notEmail'))
      return
    }
    if (!password) {
      toast.error(at('emptyPwd'))
      return
    }
    if (gate.block(isVerifyRequired(config.loginVerify, verifyOpen.login))) return

    const token = gate.token()
    setLoading(true)
    try {
      const res = await api.login(email, password, token)
      onAuthenticated(res.token)
    } catch (err) {
      toast.error(errMessage(err))
      const code = err instanceof ApiError ? err.code : undefined
      if (code === 400) setVerifyOpen((v) => ({ ...v, login: true }))
      gate.fail(code, !!token)
    } finally {
      setLoading(false)
    }
  }

  async function submitRegister() {
    const input = prefix.trim()
    if (!input) {
      toast.error(at('emptyEmail'))
      return
    }
    const minPrefix = config.minEmailPrefix ?? 0
    if (getEmailName(input).length < minPrefix) {
      toast.error(at('minEmailPrefix', { n: minPrefix }))
      return
    }
    const email = toFullEmail(input, domain, hideDomain)
    if (!isEmail(email)) {
      toast.error(at('notEmail'))
      return
    }
    if (!password) {
      toast.error(at('emptyPwd'))
      return
    }
    if (password.length < 6) {
      toast.error(at('pwdLength'))
      return
    }
    if (password !== confirmPwd) {
      toast.error(at('confirmPwdFail'))
      return
    }
    if (config.regKey === 0 && !regCode.trim()) {
      toast.error(at('emptyRegKey'))
      return
    }
    if (gate.block(isVerifyRequired(config.registerVerify, verifyOpen.register))) return

    const token = gate.token()
    setLoading(true)
    try {
      const res = await api.register({
        email,
        password,
        token,
        code: regCode.trim() || undefined,
      })
      setVerifyOpen((v) => ({ ...v, register: !!res?.regVerifyOpen }))
      toast.success(at('regSuccess'))
      setConfirmPwd('')
      setRegCode('')
      setMode('login')
    } catch (err) {
      toast.error(errMessage(err))
      const code = err instanceof ApiError ? err.code : undefined
      if (code === 400) setVerifyOpen((v) => ({ ...v, register: true }))
      gate.fail(code, !!token)
      setLoading(false)
      return
    }

    if (isVerifyRequired(config.loginVerify, verifyOpen.login)) {
      setLoading(false)
      return
    }
    try {
      const res = await api.login(email, password)
      onAuthenticated(res.token)
    } catch (err) {
      toast.error(errMessage(err))
      if (err instanceof ApiError && err.code === 400) {
        setVerifyOpen((v) => ({ ...v, login: true }))
      }
    } finally {
      setLoading(false)
    }
  }

  function submit() {
    if (loading || oauthLoading) return
    void (mode === 'login' ? submitLogin() : submitRegister())
  }
  submitRef.current = submit

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    submit()
  }

  const features = [
    {
      icon: Zap,
      title: t('feature1Title'),
      desc: t('feature1Desc'),
      squircle: 'bg-gradient-to-b from-[#34D399] to-[#059669]',
    },
    {
      icon: ShieldCheck,
      title: t('feature2Title'),
      desc: t('feature2Desc'),
      squircle: 'bg-gradient-to-b from-[#7C7AFF] to-[#4F46E5]',
    },
    {
      icon: Clock,
      title: t('feature3Title'),
      desc: t('feature3Desc'),
      squircle: 'bg-gradient-to-b from-[#FBBF24] to-[#D97706]',
    },
  ]

  const formBody = (
    <>
      {allowRegister && (
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="seg-track mb-4 grid w-full grid-cols-2"
        >
          {(['login', 'register'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={mode === tab}
              data-active={mode === tab}
              onClick={() => setMode(tab)}
              className="seg-item h-8 w-full text-[13px]"
            >
              {tab === 'login' ? t('signIn') : t('signUp')}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <EmailField
          value={prefix}
          onChange={setPrefix}
          domain={domain}
          onDomainChange={setDomain}
          domains={domains}
          hideDomain={hideDomain}
          placeholder={hideDomain ? at('emailAccount') : t('emailPrefix')}
          selectDomainLabel={t('selectDomain')}
        />

        <div className={fieldClass}>
          <div className={fieldIconClass}>
            <Lock className="h-4 w-4" />
          </div>
          <input
            type={showPwd ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('password')}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            className={fieldInputClass}
          />
          <button
            type="button"
            onClick={() => setShowPwd((v) => !v)}
            tabIndex={-1}
            aria-label={showPwd ? 'Hide password' : 'Show password'}
            className="flex h-full items-center px-3.5 text-fg-3 transition-colors hover:text-fg cursor-pointer"
          >
            {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        <AnimatePresence initial={false}>
          {mode === 'register' && (
            <motion.div
              key="register-fields"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
              className="overflow-hidden"
            >
              <div className="space-y-3">
                <div className={fieldClass}>
                  <div className={fieldIconClass}>
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    placeholder={t('confirmPassword')}
                    autoComplete="new-password"
                    className={fieldInputClass}
                  />
                </div>

                {(config.regKey === 0 || config.regKey === 2) && (
                  <div className={fieldClass}>
                    <div className={fieldIconClass}>
                      <KeyRound className="h-4 w-4" />
                    </div>
                    <input
                      value={regCode}
                      onChange={(e) => setRegCode(e.target.value)}
                      placeholder={
                        config.regKey === 0 ? at('regKey') : at('regKeyOptional')
                      }
                      className={fieldInputClass}
                    />
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {gate.widget && <div className="pt-1">{gate.widget}</div>}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="mt-2 w-full rounded-xl"
          disabled={loading || oauthLoading}
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{mode === 'login' ? t('signIn') : t('signUp')}</span>
        </Button>
      </form>

      <OAuthButtons
        providers={providers}
        onSelect={(p) => startOAuth(p, config)}
        label={at('orContinueWith')}
        disabled={oauthLoading}
      />
    </>
  )

  const toolbar = (
    <div className="glass-capsule inline-flex h-8.5 items-center gap-0.5 rounded-full px-1.5">
      <AppearancePopover lang={lang} showNavOption={false} />
      <button
        type="button"
        onClick={onToggleLang}
        className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-fg-2 transition-colors hover:bg-surface-3/80 hover:text-fg cursor-pointer"
      >
        <Languages className="h-3.5 w-3.5" />
        <span>{lang === 'zh' ? 'English' : '中文'}</span>
      </button>
      <button
        type="button"
        onClick={toggleQuick}
        aria-label="Toggle theme"
        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-fg-2 transition-colors hover:bg-surface-3/80 hover:text-fg cursor-pointer"
      >
        {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
      </button>
    </div>
  )

  const overlays = (
    <>
      <AnimatePresence>
        {oauthLoading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-canvas/80 backdrop-blur-sm"
          >
            <Loader2 className="h-6 w-6 animate-spin text-accent" />
            <span className="text-[13px] text-fg-2">{at('oauthSigningIn')}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {bindUserId && (
        <OAuthBindDialog
          open={!!bindUserId}
          onOpenChange={(open) => !open && setBindUserId(null)}
          oauthUserId={bindUserId}
          config={config}
          lang={lang}
          onAuthenticated={onAuthenticated}
        />
      )}

      {config.projectLink && (
        <a
          href={PROJECT_URL}
          target="_blank"
          rel="noreferrer"
          aria-label={at('projectLink')}
          title={at('projectLink')}
          className="glass-capsule fixed bottom-3.5 right-3.5 z-30 flex h-9 w-9 items-center justify-center rounded-full text-accent transition-transform hover:scale-105"
        >
          <GithubIcon className="h-[18px] w-[18px]" />
        </a>
      )}
    </>
  )

  if (backgroundUrl) {
    return (
      <div className="app-frame relative flex h-full w-full overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: `url("${backgroundUrl}")` }}
        />
        <main className="relative z-10 flex min-w-0 flex-1 flex-col overflow-y-auto">
          <div className="flex shrink-0 items-center justify-end px-5 py-4 sm:px-8">
            {toolbar}
          </div>
          <div className="flex flex-1 items-center justify-center px-5 pb-12 pt-4 sm:px-8 lg:justify-end lg:pr-[8vw]">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
              style={{ backgroundColor: cardBg }}
              className="w-full max-w-[420px] rounded-3xl border border-white/25 p-6 shadow-pop backdrop-blur-xl sm:p-7 dark:border-white/12"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_4px_12px_var(--c-accent-glow)]">
                  <Mail className="h-[18px] w-[18px]" />
                </div>
                <span className="truncate text-lg font-semibold tracking-tight text-fg">
                  {title}
                </span>
              </div>
              <p className="mb-5 mt-2 text-sm text-fg-2">{t('welcomeDesc')}</p>
              {formBody}
            </motion.div>
          </div>
        </main>
        {overlays}
      </div>
    )
  }

  return (
    <div className="app-frame flex h-full w-full overflow-hidden">
      {/* 左侧主题联动毛玻璃品牌展示栏 */}
      <aside className="rc-vibrancy-sidebar relative hidden w-[46%] max-w-[640px] shrink-0 flex-col justify-between overflow-hidden p-12 lg:flex">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full blur-3xl"
          style={{ background: 'var(--c-accent-tint)' }}
        />

        <div className="relative flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_4px_14px_-2px_var(--c-accent-glow)]">
            <Mail className="h-[18px] w-[18px]" />
          </div>
          <span className="text-lg font-semibold tracking-tight text-fg">{title}</span>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
          className="relative"
        >
          <h2 className="text-[38px] font-bold leading-[1.16] tracking-tight text-fg">
            {t('heroTitle')}
          </h2>
          <p className="mt-3.5 max-w-md text-[14px] leading-relaxed text-fg-2">
            {t('heroDesc')}
          </p>

          {/* ModelProbe 风格液态玻璃示意验证码卡片 */}
          <div className="relative mt-9 max-w-md">
            <div className="rc-frosted-popover relative rounded-2xl p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9.5 w-9.5 items-center justify-center rounded-xl bg-zinc-900 text-sm font-bold text-white dark:bg-white dark:text-zinc-900">
                  G
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-fg">
                      {t('mailPreviewSender')}
                    </span>
                    <span className="font-mono text-xs font-semibold text-accent">
                      09:41
                    </span>
                  </div>
                  <div className="truncate text-[12.5px] text-fg-2">
                    {t('mailPreviewSubject')}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between rounded-xl border border-accent/25 bg-accent-soft px-4 py-2.5">
                <span className="flex items-center gap-2 text-xs font-medium text-accent-ink">
                  <KeyRound className="h-3.5 w-3.5" />
                  {t('codeLabel')}
                </span>
                <span className="font-mono text-xl font-bold tracking-[0.22em] text-fg">
                  482913
                </span>
              </div>
            </div>
          </div>
        </motion.div>

        <div className="relative grid grid-cols-3 gap-4">
          {features.map(({ icon: Icon, title: ft, desc, squircle }) => (
            <div key={ft}>
              <span className={cn('rc-squircle h-8 w-8 rounded-[9px]', squircle)}>
                <Icon className="h-4 w-4 text-white" />
              </span>
              <div className="mt-2.5 text-[13px] font-semibold text-fg">{ft}</div>
              <div className="mt-0.5 text-xs leading-relaxed text-fg-3">{desc}</div>
            </div>
          ))}
        </div>
      </aside>

      {/* 右侧表单画布 */}
      <main className="relative flex min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="flex shrink-0 items-center justify-between px-5 py-4 sm:px-8">
          <div className="flex items-center gap-2.5 lg:invisible">
            <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-accent text-white shadow-[0_3px_10px_var(--c-accent-glow)]">
              <Mail className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight text-fg">
              {title}
            </span>
          </div>
          {toolbar}
        </div>

        <div className="flex flex-1 items-center justify-center px-5 pb-12 pt-4 sm:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="w-full max-w-[408px]"
          >
            <h1 className="text-[25px] font-semibold tracking-tight text-fg">
              {t('welcomeTitle')} {title}
            </h1>
            <p className="mt-1 text-sm text-fg-3">{t('welcomeDesc')}</p>

            <div className="surface-card mt-6 p-6">{formBody}</div>

            <p className="mt-7 text-center text-xs text-fg-3">{t('loginFooter')}</p>
          </motion.div>
        </div>
      </main>
      {overlays}
    </div>
  )
}
