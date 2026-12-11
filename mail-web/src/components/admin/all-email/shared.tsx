import React from 'react'
import { AlertTriangle, CheckCheck, Clock, Inbox, Lock, Send, Trash2, UserX, XCircle } from 'lucide-react'
import type { EmailItem } from '@/lib/api'
import { parseAddressList } from '@/lib/mail-recipients'
import { Badge } from '../kit'
import type { AllEmailT } from '../AllEmailPage'

/** /allEmail/list 与 /allEmail/latest 返回的行；摘要查询（full=0）不含 content/text，只有 listText */
export type AdminEmail = EmailItem & {
  userEmail?: string | null
  isDel?: number
  message?: string | null
  listText?: string
  cc?: string | null
}

export interface AllEmailListResp {
  list: AdminEmail[]
  total: number | null
  latestEmail?: { emailId: number; accountId: number; userId: number } | null
}

export function recipientAddresses(email: AdminEmail) {
  if (Number(email.type) === 1) {
    const addresses = parseAddressList(email.recipient).map(item => item.address)
    if (addresses.length) return addresses
  }
  return email.toEmail ? [email.toEmail] : []
}

/** 对应 mail-worker/src/const/entity-const.js 的 emailConst.status */
const STATUS_META: Record<
  number,
  { key: Parameters<AllEmailT>[0]; tone: 'gray' | 'blue' | 'green' | 'amber' | 'red'; Icon: React.ComponentType<{ className?: string }> }
> = {
  0: { key: 'stReceived', tone: 'green', Icon: Inbox },
  1: { key: 'stSent', tone: 'blue', Icon: Send },
  2: { key: 'stDelivered', tone: 'green', Icon: CheckCheck },
  3: { key: 'stBounced', tone: 'red', Icon: XCircle },
  4: { key: 'stComplained', tone: 'amber', Icon: AlertTriangle },
  5: { key: 'stDelayed', tone: 'amber', Icon: Clock },
  6: { key: 'stSaving', tone: 'gray', Icon: Lock },
  7: { key: 'stNoone', tone: 'amber', Icon: UserX },
  8: { key: 'stFailed', tone: 'red', Icon: XCircle },
}

export function StatusBadges({ email, tt }: { email: AdminEmail; tt: AllEmailT }) {
  const meta = STATUS_META[Number(email.status)]
  const deleted = Boolean(email.isDel) && Number(email.status) !== 6
  return (
    <div className="flex flex-wrap items-center gap-1">
      {meta && (
        <Badge tone={meta.tone}>
          <meta.Icon className="h-3 w-3" />
          {tt(meta.key)}
        </Badge>
      )}
      {deleted && (
        <Badge tone="gray">
          <Trash2 className="h-3 w-3" />
          {tt('stDeleted')}
        </Badge>
      )}
    </div>
  )
}

/** 搜索关键字高亮（不区分大小写） */
export function Highlight({ text, keyword }: { text?: string | null; keyword?: string }) {
  const value = text == null ? '' : String(text)
  const kw = keyword?.trim()
  if (!value || !kw) return <>{value}</>
  const pattern = new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
  const parts: React.ReactNode[] = []
  let last = 0
  for (const match of value.matchAll(pattern)) {
    const index = match.index ?? 0
    if (index > last) parts.push(value.slice(last, index))
    parts.push(
      <mark key={index} className="rounded-sm bg-amber-100 px-px text-inherit dark:bg-amber-500/25">
        {match[0]}
      </mark>
    )
    last = index + match[0].length
  }
  if (last < value.length) parts.push(value.slice(last))
  return <>{parts}</>
}

/** 本地日期（YYYY-MM-DD）的 00:00 / 23:59:59 转为 UTC 'YYYY-MM-DD HH:mm:ss' */
export function localDateToUtc(date: string, endOfDay = false, addDays = 0) {
  if (!date) return ''
  const [y, m, d] = date.split('-').map(Number)
  const local = new Date(y, m - 1, d + addDays, endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0)
  return local.toISOString().slice(0, 19).replace('T', ' ')
}
