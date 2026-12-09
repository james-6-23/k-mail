import { useCallback, useRef, useState, type ReactNode } from 'react'
import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import type { Lang } from '@/lib/i18n'
import { Modal } from '@/components/ui'
import { authText } from './texts'
import { Turnstile, type TurnstileHandle } from './Turnstile'

export interface TurnstileGate {
  /**
   * 提交前调用：需要验证但还没有 token 时展示验证组件并返回 true（调用方应中止提交）。
   * 用户完成验证后会自动调用 onVerified 继续提交。对应 mail-vue 的 needsTurnstile。
   */
  block: (required: boolean) => boolean
  /** 当前 token（可能为空字符串） */
  token: () => string
  /** 请求失败后调用：验证失败（code 400）或已消耗 token 时重置组件，对应 mail-vue 的 showTurnstile */
  fail: (code: number | undefined, hadToken: boolean) => void
  /** 隐藏组件并清空 token，对应 mail-vue 的 clearTurnstile */
  clear: () => void
  /** 内联渲染的验证组件（未激活时为 null） */
  widget: ReactNode
}

export function useTurnstileGate({
  siteKey,
  lang,
  onVerified,
}: {
  siteKey?: string | null
  lang: Lang
  onVerified?: () => void
}): TurnstileGate {
  const [visible, setVisibleState] = useState(false)
  const visibleRef = useRef(false)
  const failedRef = useRef(false)
  const tokenRef = useRef('')
  const pendingRef = useRef(false)
  const widgetRef = useRef<TurnstileHandle>(null)
  const onVerifiedRef = useRef(onVerified)
  onVerifiedRef.current = onVerified
  const langRef = useRef(lang)
  langRef.current = lang

  const setVisible = useCallback((v: boolean) => {
    visibleRef.current = v
    setVisibleState(v)
  }, [])

  const show = useCallback(
    (pending: boolean) => {
      tokenRef.current = ''
      pendingRef.current = pending
      failedRef.current = false
      if (visibleRef.current) widgetRef.current?.reset()
      else setVisible(true)
    },
    [setVisible]
  )

  const block = useCallback(
    (required: boolean) => {
      if (!required || tokenRef.current) return false
      if (!visibleRef.current || failedRef.current) {
        show(true)
      } else {
        pendingRef.current = true
        toast.error(authText(langRef.current, 'botVerify'))
      }
      return true
    },
    [show]
  )

  const fail = useCallback(
    (code: number | undefined, hadToken: boolean) => {
      // 只有「因缺少验证被拒」时才在验证通过后自动重试，避免密码错误等情况下无限重试
      if (code === 400 || hadToken) show(code === 400 && !hadToken)
    },
    [show]
  )

  const clear = useCallback(() => {
    tokenRef.current = ''
    pendingRef.current = false
    failedRef.current = false
    setVisible(false)
  }, [setVisible])

  const token = useCallback(() => tokenRef.current, [])

  const widget = visible ? (
    <Turnstile
      ref={widgetRef}
      siteKey={siteKey}
      lang={lang}
      onToken={(t) => {
        tokenRef.current = t
        failedRef.current = false
        if (pendingRef.current) {
          pendingRef.current = false
          onVerifiedRef.current?.()
        }
      }}
      onExpire={() => {
        tokenRef.current = ''
      }}
      onError={() => {
        failedRef.current = true
      }}
    />
  ) : null

  return { block, token, fail, clear, widget }
}

/**
 * 弹窗式人机验证：用于「一键随机邮箱」这类没有表单的操作。
 * request() 打开弹窗，验证通过时 resolve token，关闭弹窗时 resolve null。
 */
export function useVerifyDialog({ siteKey, lang }: { siteKey?: string | null; lang: Lang }) {
  const [open, setOpen] = useState(false)
  const resolverRef = useRef<((token: string | null) => void) | null>(null)

  const settle = useCallback((token: string | null) => {
    const resolve = resolverRef.current
    resolverRef.current = null
    resolve?.(token)
  }, [])

  const request = useCallback(
    () =>
      new Promise<string | null>((resolve) => {
        settle(null)
        resolverRef.current = resolve
        setOpen(true)
      }),
    [settle]
  )

  const element = (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (next) return
        setOpen(false)
        settle(null)
      }}
      title={authText(lang, 'verifyTitle')}
      description={authText(lang, 'verifyDesc')}
      icon={<ShieldCheck className="h-5 w-5" />}
      maxWidth="max-w-sm"
    >
      <Turnstile
        siteKey={siteKey}
        lang={lang}
        onToken={(token) => {
          setOpen(false)
          settle(token)
        }}
      />
    </Modal>
  )

  return { request, element }
}
