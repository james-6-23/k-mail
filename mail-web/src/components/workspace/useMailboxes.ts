import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { api, type AccountItem } from '@/lib/api'

export function useMailboxes(primary: AccountItem, activeId: number, enabled: boolean, needDirectory: boolean) {
  const [accounts, setAccounts] = useState([primary])
  const [accountsLoaded, setAccountsLoaded] = useState(false)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [remaining, setRemaining] = useState({ all: 0, temp: 0 })
  const pendingAccountDeletesRef = useRef(new Map<number, { acc: AccountItem; index: number }>())
  const focus = useRef(activeId)
  focus.current = activeId
  const cursor = useRef<AccountItem | null>(null)
  const request = useRef<AbortController | null>(null)
  const extra = useRef<number | undefined>(undefined)

  const loadAccounts = useCallback(async (append = false) => {
    if (!enabled) {
      setAccountsLoaded(true)
      return
    }
    if (append && (request.current || !cursor.current)) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setFailed(false)
    try {
      const page = await api.getAccounts(append ? cursor.current : null, focus.current, controller.signal)
      if (controller.signal.aborted) return
      const { list, selected, counts } = page
      cursor.current = page.more ? list.at(-1)! : null
      if (!append) extra.current = selected?.accountId
      const added = append ? list.filter(a => a.accountId !== extra.current) : selected ? [...list, selected] : list
      const temp = added.filter(a => a.expireTime).length
      setRemaining(prev => {
        const total = counts ?? prev
        return page.more ? { all: Math.max(0, total.all - added.length), temp: Math.max(0, total.temp - temp) } : { all: 0, temp: 0 }
      })
      const visible = added.filter(a => !pendingAccountDeletesRef.current.has(a.accountId))
      setAccounts(prev => {
        if (!append) return visible.length ? visible : [primary]
        const known = new Set(prev.map(a => a.accountId))
        return [...prev, ...visible.filter(a => !known.has(a.accountId))]
      })
      setMore(page.more)
      setAccountsLoaded(true)
    } catch (err) {
      if (!controller.signal.aborted) {
        setFailed(true)
        toast.error(err instanceof Error ? err.message : String(err))
      }
    } finally {
      if (request.current === controller) {
        request.current = null
        setBusy(false)
      }
    }
  }, [enabled, primary])

  useEffect(() => {
    void loadAccounts()
    return () => request.current?.abort()
  }, [loadAccounts])

  // 默认只拉第一页。跨页模糊检索、批量操作、撰写邮件才需要完整目录。
  useEffect(() => {
    if (needDirectory && more && !busy && !failed) void loadAccounts(true)
  }, [needDirectory, more, busy, failed, loadAccounts])

  return { accounts, setAccounts, accountsLoaded, loadAccounts, pendingAccountDeletesRef,
    remaining, more, busy, failed, retry: () => loadAccounts(Boolean(cursor.current)) }
}
