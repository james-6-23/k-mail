import { useCallback, useEffect, useRef } from 'react'
import { api, ApiError } from '@/lib/api'

/** 合并短时间连续阅读。每批留出 D1 的用户和状态参数，失败只回滚对应批次。 */
export function useReadQueue(done: (ids: number[]) => void, rollback: (ids: number[]) => void) {
  const callbacks = useRef({ done, rollback })
  callbacks.current = { done, rollback }
  const pending = useRef(new Set<number>())
  const queued = useRef(new Set<number>())
  const timer = useRef<number | undefined>(undefined)
  const token = useRef(localStorage.getItem('token'))
  const active = useRef(true)
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current)
    timer.current = undefined
    const ids = [...queued.current]
    queued.current.clear()
    for (let index = 0; index < ids.length; index += 90) {
      const batch = ids.slice(index, index + 90)
      let success = false
      for (let attempt = 0; attempt < 3; attempt++) {
        if (!token.current || token.current !== localStorage.getItem('token')) return
        try {
          await api.markRead(batch)
          success = true
          break
        } catch (error) {
          if (!active.current || (error instanceof ApiError && error.code < 500 && error.code !== 429)) break
          if (attempt < 2) await new Promise(resolve => window.setTimeout(resolve, 350 * 2 ** attempt))
        }
      }
      // 其他标签页可能已确认了其中一部分。
      const outstanding = batch.filter(id => pending.current.delete(id))
      if (!active.current || !outstanding.length) continue
      if (success) callbacks.current.done(outstanding)
      else callbacks.current.rollback(outstanding)
    }
  }, [])
  useEffect(() => {
    active.current = true
    const finish = () => void flush()
    window.addEventListener('pagehide', finish)
    return () => {
      active.current = false
      window.removeEventListener('pagehide', finish)
      finish()
    }
  }, [flush])
  const enqueue = useCallback((ids: number[]) => {
    for (const id of ids) {
      if (pending.current.has(id)) continue
      pending.current.add(id)
      queued.current.add(id)
    }
    if (timer.current === undefined && queued.current.size) {
      timer.current = window.setTimeout(() => void flush(), 180)
    }
  }, [flush])
  return { enqueue, pending }
}
