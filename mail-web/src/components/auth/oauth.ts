import type { WebsiteConfig } from '@/lib/api'

export type OAuthProvider = 'linuxdo' | 'github' | 'google'

const OAUTH_KEYS: OAuthProvider[] = ['linuxdo', 'github', 'google']
const STORAGE_KEY = 'oauthProvider'

function isProvider(v: unknown): v is OAuthProvider {
  return typeof v === 'string' && (OAUTH_KEYS as string[]).includes(v)
}

/** 与 mail-vue 一致：回调地址固定为 `${origin}/login`，OAuth 应用里配置的回调地址无需改动 */
export function getOAuthRedirectUri(): string {
  return `${window.location.origin}/login`
}

/** 展示顺序与 mail-vue 一致；开关值 0 表示开启 */
export function getEnabledProviders(config: WebsiteConfig): OAuthProvider[] {
  const order: OAuthProvider[] = ['google', 'github', 'linuxdo']
  return order.filter((p) => config[`${p}Switch`] === 0)
}

export function startOAuth(provider: OAuthProvider, config: WebsiteConfig) {
  const clientId = config[`${provider}ClientId`] || ''
  const redirectUri = encodeURIComponent(getOAuthRedirectUri())
  sessionStorage.setItem(STORAGE_KEY, provider)
  const urls: Record<OAuthProvider, string> = {
    linuxdo: `https://connect.linux.do/oauth2/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&scope=openid+profile+email&state=${provider}`,
    github: `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&scope=user:email&state=${provider}`,
    google: `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&scope=openid+profile+email&state=${provider}`,
  }
  window.location.href = urls[provider]
}

export interface OAuthCallback {
  provider: OAuthProvider
  code: string
}

let consumed = false

/** 解析 OAuth 回调：URL 带 code，且 state（或 sessionStorage）是已知的提供方 */
export function peekOAuthCallback(): OAuthCallback | null {
  if (consumed) return null
  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')
  if (!code) return null
  const state = params.get('state')
  const stored = sessionStorage.getItem(STORAGE_KEY)
  const provider = isProvider(state) ? state : isProvider(stored) ? stored : null
  return provider ? { provider, code } : null
}

function cleanUrl() {
  // mail-web 没有路由，回到根路径即可
  const path = window.location.pathname === '/login' ? '/' : window.location.pathname
  window.history.replaceState({}, '', window.location.origin + path)
}

/** 取出回调参数并清理地址栏（仅生效一次，避免 StrictMode 下重复用 code 换 token） */
export function consumeOAuthCallback(): OAuthCallback | null {
  const cb = peekOAuthCallback()
  if (!cb) return null
  consumed = true
  sessionStorage.removeItem(STORAGE_KEY)
  cleanUrl()
  return cb
}

/** 已登录时丢弃残留的回调参数 */
export function discardOAuthCallback() {
  if (consumeOAuthCallback()) return
  if (window.location.pathname === '/login') cleanUrl()
}
