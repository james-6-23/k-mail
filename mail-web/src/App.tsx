import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Toaster } from 'sonner'
import { api, setUnauthorizedHandler, type UserInfo, type WebsiteConfig } from '@/lib/api'
import { type Lang } from '@/lib/i18n'
import { ThemeProvider, useTheme } from '@/lib/theme'
import { LoginScreen } from '@/components/LoginScreen'
import { Workspace } from '@/components/Workspace'
import { SiteNoticeHost, showSiteNotice } from '@/components/auth/SiteNotice'
import { discardOAuthCallback } from '@/components/auth/oauth'

function AppShell() {
  const { isDark } = useTheme()
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem('kmail_lang')
    if (saved === 'zh' || saved === 'en') return saved
    return navigator.language.startsWith('zh') ? 'zh' : 'en'
  })

  const [booting, setBooting] = useState(true)
  const [config, setConfig] = useState<WebsiteConfig | null>(null)
  const [user, setUser] = useState<UserInfo | null>(null)

  const handleChangeLang = useCallback((next: Lang) => {
    setLangState(next)
    localStorage.setItem('kmail_lang', next)
  }, [])

  const bootstrap = useCallback(async () => {
    setBooting(true)
    try {
      const cfg = await api.getWebsiteConfig()
      setConfig(cfg)
      document.title = cfg.title || 'K-Mail'

      const token = localStorage.getItem('token')
      if (token) {
        try {
          const info = await api.getUserInfo()
          setUser(info)
        } catch {
          localStorage.removeItem('token')
          setUser(null)
        }
      } else {
        setUser(null)
      }
    } catch (err) {
      console.error('Bootstrap failed:', err)
    } finally {
      setBooting(false)
    }
  }, [])

  const refreshConfig = useCallback(async () => {
    try {
      const cfg = await api.getWebsiteConfig()
      setConfig(cfg)
      document.title = cfg.title || 'K-Mail'
    } catch (err) {
      console.error('Refresh config failed:', err)
    }
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null))
    void bootstrap()
  }, [bootstrap])

  // 登录成功后弹出站点公告（与 mail-vue 一致：仅在登录时弹出，刷新页面不弹）
  const noticePendingRef = useRef(false)
  useEffect(() => {
    if (!noticePendingRef.current || !user || !config) return
    noticePendingRef.current = false
    showSiteNotice(config)
  }, [user, config])

  // 已登录状态下打开了 OAuth 回调地址：丢弃回调参数
  useEffect(() => {
    if (!booting && user) discardOAuthCallback()
  }, [booting, user])

  const handleAuthenticated = async (token: string) => {
    localStorage.setItem('token', token)
    noticePendingRef.current = true
    await bootstrap()
  }

  const handleLogout = async () => {
    try {
      await api.logout()
    } catch {
      // ignore
    }
    localStorage.removeItem('token')
    setUser(null)
  }

  return (
    <>
      <Toaster
        position="top-right"
        offset={{ top: 64, right: 16 }}
        mobileOffset={{ top: 60, right: 12, left: 12 }}
        theme={isDark ? 'dark' : 'light'}
        richColors
        toastOptions={{
          style: {
            borderRadius: '14px',
            fontSize: '13px',
          },
        }}
      />
      <SiteNoticeHost lang={lang} />

      {booting || !config ? (
        <div className="flex h-full w-full items-center justify-center bg-canvas">
          <Loader2 className="h-6 w-6 animate-spin text-accent" />
        </div>
      ) : user ? (
        <Workspace
          config={config}
          user={user}
          lang={lang}
          onChangeLang={handleChangeLang}
          onLogout={handleLogout}
          onRefreshConfig={refreshConfig}
        />
      ) : (
        <LoginScreen
          config={config}
          lang={lang}
          onToggleLang={() => handleChangeLang(lang === 'zh' ? 'en' : 'zh')}
          onAuthenticated={handleAuthenticated}
        />
      )}
    </>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  )
}
