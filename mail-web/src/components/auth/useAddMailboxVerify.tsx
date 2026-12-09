import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError, type WebsiteConfig } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { useVerifyDialog } from './useTurnstileGate'
import { isVerifyRequired } from './verify'

export interface AddMailboxVerify {
  /** 当前添加邮箱是否需要人机验证（addEmailVerify = 0，或 = 2 且已达到次数阈值） */
  required: boolean
  siteKey?: string | null
  /** 用添加接口返回的 addVerifyOpen 或 400 错误更新阈值状态 */
  setOpen: (open: boolean) => void
  /**
   * 包装没有表单的添加请求（如一键随机邮箱）：需要验证时先弹窗获取 token；
   * 因缺少验证被拒（400）时补一次验证后重试。用户取消验证时返回 null。
   */
  run: <T extends { addVerifyOpen?: boolean }>(fn: (token?: string) => Promise<T>) => Promise<T | null>
  /** 需要挂载到页面上的验证弹窗 */
  dialog: ReactNode
}

export function useAddMailboxVerify(config: WebsiteConfig, lang: Lang): AddMailboxVerify {
  const [open, setOpenState] = useState(!!config.addVerifyOpen)
  const openRef = useRef(open)
  const setOpen = useCallback((v: boolean) => {
    openRef.current = v
    setOpenState(v)
  }, [])

  useEffect(() => {
    setOpen(!!config.addVerifyOpen)
  }, [config.addVerifyOpen, setOpen])

  const { request, element } = useVerifyDialog({ siteKey: config.siteKey, lang })
  const addEmailVerify = config.addEmailVerify

  const run = useCallback(
    async <T extends { addVerifyOpen?: boolean }>(fn: (token?: string) => Promise<T>): Promise<T | null> => {
      const exec = async (token?: string) => {
        const res = await fn(token)
        setOpen(!!res?.addVerifyOpen)
        return res
      }
      let token: string | undefined
      if (isVerifyRequired(addEmailVerify, openRef.current)) {
        token = (await request()) ?? undefined
        if (!token) return null
      }
      try {
        return await exec(token)
      } catch (err) {
        if (err instanceof ApiError && err.code === 400) {
          setOpen(true)
          if (!token) {
            const retryToken = await request()
            if (!retryToken) return null
            return await exec(retryToken)
          }
        }
        throw err
      }
    },
    [addEmailVerify, request, setOpen]
  )

  return {
    required: isVerifyRequired(addEmailVerify, open),
    siteKey: config.siteKey,
    setOpen,
    run,
    dialog: element,
  }
}
