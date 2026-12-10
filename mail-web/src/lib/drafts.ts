import { useEffect, useState } from 'react'

/** 写邮件草稿：只存在当前浏览器本地，按登录用户分开 */
export interface MailDraft {
  id: string
  accountId: number
  fromEmail: string
  recipients: string[]
  subject: string
  body: string
  updatedAt: number
}

const CHANGE_EVENT = 'kmail-drafts-change'
const MAX_DRAFTS = 200

const storageKey = (userId: number) => `kmail_drafts:${userId}`

export function listDrafts(userId: number): MailDraft[] {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(userId)) || '[]')
    if (!Array.isArray(raw)) return []
    return raw
      .filter((d) => d && typeof d.id === 'string')
      .sort((a: MailDraft, b: MailDraft) => b.updatedAt - a.updatedAt)
  } catch {
    return []
  }
}

function writeDrafts(userId: number, drafts: MailDraft[]) {
  localStorage.setItem(storageKey(userId), JSON.stringify(drafts.slice(0, MAX_DRAFTS)))
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: userId }))
}

export function isDraftEmpty(d: Pick<MailDraft, 'recipients' | 'subject' | 'body'>) {
  return d.recipients.length === 0 && !d.subject.trim() && !d.body.trim()
}

export function newDraftId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** 新建或覆盖同 id 的草稿，并移到最前 */
export function saveDraft(userId: number, draft: MailDraft) {
  const rest = listDrafts(userId).filter((d) => d.id !== draft.id)
  writeDrafts(userId, [draft, ...rest])
}

export function deleteDrafts(userId: number, ids: string[]) {
  if (!ids.length) return
  const set = new Set(ids)
  writeDrafts(
    userId,
    listDrafts(userId).filter((d) => !set.has(d.id))
  )
}

/** 订阅草稿列表：本页面内的修改和其他标签页的修改都会同步过来 */
export function useDrafts(userId: number): MailDraft[] {
  const [drafts, setDrafts] = useState(() => listDrafts(userId))

  useEffect(() => {
    const refresh = () => setDrafts(listDrafts(userId))
    refresh()
    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey(userId)) refresh()
    }
    window.addEventListener(CHANGE_EVENT, refresh)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(CHANGE_EVENT, refresh)
      window.removeEventListener('storage', onStorage)
    }
  }, [userId])

  return drafts
}
