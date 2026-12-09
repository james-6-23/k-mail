import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { AlertCircle, Loader2, RotateCw } from 'lucide-react'
import type { Lang } from '@/lib/i18n'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { authText } from './texts'
import { loadTurnstile, reloadTurnstile, type TurnstileApi } from './turnstile-script'

export interface TurnstileHandle {
  /** 重置组件并清空当前 token；组件异常时会重新加载脚本 */
  reset: () => void
}

export interface TurnstileProps {
  siteKey?: string | null
  lang: Lang
  onToken: (token: string) => void
  /** token 过期 / 失效（含重置、重新渲染）时调用 */
  onExpire?: () => void
  onError?: () => void
  className?: string
  ref?: Ref<TurnstileHandle>
}

type Status = 'loading' | 'ready' | 'error'

/**
 * Cloudflare Turnstile 人机验证组件：按需加载脚本、跟随明暗主题与界面语言，
 * 脚本或组件异常时提供「重新加载」（对应 mail-vue 的 reloadTurnstileScript 兜底）。
 */
export function Turnstile({ siteKey, lang, onToken, onExpire, onError, className, ref }: TurnstileProps) {
  const { isDark } = useTheme()
  const hostRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<TurnstileApi | null>(null)
  const widgetIdRef = useRef<string | null>(null)
  const forceReloadRef = useRef(false)
  const statusRef = useRef<Status>('loading')
  const [status, setStatusState] = useState<Status>('loading')
  const [attempt, setAttempt] = useState(0)

  const callbacks = useRef({ onToken, onExpire, onError })
  callbacks.current = { onToken, onExpire, onError }

  const setStatus = (next: Status) => {
    statusRef.current = next
    setStatusState(next)
  }

  const retry = () => {
    forceReloadRef.current = true
    setAttempt((n) => n + 1)
  }

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let disposed = false
    let widgetId: string | null = null

    setStatus('loading')
    callbacks.current.onExpire?.()

    const fail = (err?: unknown) => {
      if (disposed) return
      if (err) console.warn('Turnstile failed', err)
      setStatus('error')
      callbacks.current.onExpire?.()
      callbacks.current.onError?.()
    }

    const forceReload = forceReloadRef.current
    forceReloadRef.current = false

    ;(forceReload ? reloadTurnstile() : loadTurnstile())
      .then((api) => {
        if (disposed) return
        if (!siteKey) throw new Error('Turnstile siteKey is empty')
        apiRef.current = api
        const el = document.createElement('div')
        host.replaceChildren(el)
        widgetId =
          api.render(el, {
            sitekey: siteKey,
            theme: isDark ? 'dark' : 'light',
            language: lang === 'zh' ? 'zh-cn' : 'en',
            // flexible 最小宽度 300px，窄容器退回 compact
            size: host.clientWidth > 0 && host.clientWidth < 300 ? 'compact' : 'flexible',
            callback: (token) => {
              if (disposed) return
              setStatus('ready')
              callbacks.current.onToken(token)
            },
            'expired-callback': () => {
              if (!disposed) callbacks.current.onExpire?.()
            },
            'timeout-callback': () => {
              if (!disposed) callbacks.current.onExpire?.()
            },
            'error-callback': () => {
              fail()
              return true
            },
          }) ?? null
        widgetIdRef.current = widgetId
        if (statusRef.current === 'loading') setStatus('ready')
      })
      .catch(fail)

    return () => {
      disposed = true
      if (widgetId && apiRef.current) {
        try {
          apiRef.current.remove(widgetId)
        } catch {
          // ignore
        }
      }
      widgetIdRef.current = null
      host.replaceChildren()
    }
  }, [siteKey, isDark, lang, attempt])

  useImperativeHandle(
    ref,
    () => ({
      reset() {
        callbacks.current.onExpire?.()
        if (statusRef.current === 'loading') return
        const api = apiRef.current
        const id = widgetIdRef.current
        if (statusRef.current === 'error' || !api || !id) {
          retry()
          return
        }
        try {
          api.reset(id)
        } catch {
          retry()
        }
      },
    }),
    []
  )

  return (
    <div className={cn('w-full', className)}>
      <div ref={hostRef} className="w-full [&_iframe]:max-w-full" />
      {status === 'loading' && (
        <div className="flex h-[65px] items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong text-xs text-fg-3">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {authText(lang, 'verifyLoading')}
        </div>
      )}
      {status === 'error' && (
        <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-red-600 dark:text-red-400">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {authText(lang, 'verifyFailed')}
          </span>
          <button
            type="button"
            onClick={retry}
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-medium text-accent transition-colors hover:bg-accent-soft cursor-pointer"
          >
            <RotateCw className="h-3 w-3" />
            {authText(lang, 'verifyRetry')}
          </button>
        </div>
      )}
    </div>
  )
}
