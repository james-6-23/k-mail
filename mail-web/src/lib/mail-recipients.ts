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

/** 常见退信原因的说明；未知原因原样显示 */
const FAILURE_REASONS: Array<{ pattern: RegExp; key: 'bounceNoDomainPerm' | 'bounceBlocked' | 'bounceNotFound' }> = [
  { pattern: /not authorized to use this domain/i, key: 'bounceNoDomainPerm' },
  { pattern: /disabled from receiving emails/i, key: 'bounceBlocked' },
  { pattern: /recipient not found/i, key: 'bounceNotFound' },
]

/**
 * 发件失败 / 退信原因：服务端可能存成 {"message": "..."}，先取出文字；
 * 认得的原因给出说明（summaryKey），原文作为 detail 一并展示
 */
export function describeSendFailure(raw?: string | null) {
  let detail = String(raw ?? '').trim()
  if (!detail) return null
  try {
    const parsed = JSON.parse(detail)
    if (parsed && typeof parsed.message === 'string') detail = parsed.message.trim()
  } catch {
    /* 本身就是文字 */
  }
  const known = FAILURE_REASONS.find((item) => item.pattern.test(detail))
  return { summaryKey: known?.key ?? null, detail }
}
