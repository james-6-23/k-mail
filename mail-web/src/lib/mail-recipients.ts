import type { EmailItem } from '@/lib/api'

export interface MailAddress {
  address: string
  name: string
}

/** 解析 recipient / cc / bcc 字段：JSON 数组（[{ address, name }]）或逗号分隔的地址 */
export function parseAddressList(raw?: string | null): MailAddress[] {
  const value = String(raw ?? '').trim()
  if (!value) return []
  try {
    const list = JSON.parse(value)
    if (Array.isArray(list)) {
      return list
        .map((item) =>
          typeof item === 'string'
            ? { address: item.trim(), name: '' }
            : { address: String(item?.address ?? '').trim(), name: String(item?.name ?? '').trim() }
        )
        .filter((item) => item.address)
    }
  } catch {
    /* 不是 JSON，按逗号分隔处理 */
  }
  return value
    .split(/[,;]/)
    .map((address) => ({ address: address.trim(), name: '' }))
    .filter((item) => item.address)
}

export const isSentEmail = (email: Pick<EmailItem, 'type'>) => Number(email.type) === 1

/** 已发送邮件的收件人、抄送、密送 */
export function sentRecipients(email: EmailItem & { cc?: string | null; bcc?: string | null }) {
  return {
    to: parseAddressList(email.recipient),
    cc: parseAddressList(email.cc),
    bcc: parseAddressList(email.bcc),
  }
}

/** 对应 mail-worker 的 emailConst.status 中与发件相关的状态 */
export type SendStatusTone = 'neutral' | 'success' | 'warning' | 'danger'

export const SEND_STATUS: Record<number, { key: 'sendStatusSent' | 'sendStatusDelivered' | 'sendStatusBounced' | 'sendStatusComplained' | 'sendStatusDelayed' | 'sendStatusFailed'; tone: SendStatusTone }> = {
  1: { key: 'sendStatusSent', tone: 'neutral' },
  2: { key: 'sendStatusDelivered', tone: 'success' },
  3: { key: 'sendStatusBounced', tone: 'danger' },
  4: { key: 'sendStatusComplained', tone: 'warning' },
  5: { key: 'sendStatusDelayed', tone: 'warning' },
  8: { key: 'sendStatusFailed', tone: 'danger' },
}
