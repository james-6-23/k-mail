import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { api, type WebsiteConfig } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { ThemeProvider } from '@/lib/theme'
import { LoginScreen } from '@/components/LoginScreen'
import { LOGIN_PREVIEW_MESSAGE, type LoginPreviewState } from '@/lib/login-preview'

/*
 * 后台「效果预览」内嵌的真实登录页：只读、不可交互、不写入任何本地设置。
 * 后台通过 postMessage 推送尚未保存的不透明度、背景、明暗模式与语言。
 */

const query = new URLSearchParams(window.location.search)
const initial: LoginPreviewState = {
  theme: query.get('theme') === 'light' ? 'light' : 'dark',
  lang: query.get('lang') === 'en' ? 'en' : 'zh',
}

function Preview() {
  const [config, setConfig] = useState<WebsiteConfig | null>(null)
  const [state, setState] = useState<LoginPreviewState>(initial)

  useEffect(() => {
    api.getWebsiteConfig().then(setConfig).catch(() => setConfig(null))
  }, [])

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== LOGIN_PREVIEW_MESSAGE) return
      setState((prev) => ({ ...prev, ...(e.data.state as Partial<LoginPreviewState>) }))
    }
    window.addEventListener('message', onMessage)
    // 告诉后台已就绪，后台随即推送当前状态
    window.parent?.postMessage({ type: LOGIN_PREVIEW_MESSAGE, ready: true }, window.location.origin)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  if (!config) return null

  const merged: WebsiteConfig = {
    ...config,
    ...(state.opacity !== undefined ? { loginOpacity: state.opacity } : {}),
    ...(state.background !== undefined ? { background: state.background } : {}),
    notice: 1,
  }

  return (
    <ThemeProvider forced={state.theme}>
      <div inert className="pointer-events-none h-full w-full select-none">
        <LoginScreen
          config={merged}
          lang={state.lang as Lang}
          onToggleLang={() => {}}
          onAuthenticated={() => {}}
          preview
        />
      </div>
    </ThemeProvider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Preview />
  </StrictMode>
)
