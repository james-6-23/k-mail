import type { EmailItem } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { formatFullDate, htmlToPlainText } from '@/lib/utils'

export interface ComposePreset {
  accountId: number
  recipients: string[]
  subject: string
  body: string
  /** 回复的原邮件 */
  replyToEmailId?: number
}

const QUOTE_LIMIT = 4000

/** 回复：发件邮箱用收到这封邮件的邮箱，收件人是原发件人，正文引用原文 */
export function buildReplyPreset(email: EmailItem, lang: Lang): ComposePreset {
  const subject = email.subject?.trim() || ''
  const replySubject = /^(?:re|回复|答复)\s*[:：]/i.test(subject) ? subject : `Re: ${subject}`.trim()

  const from = email.name ? `${email.name} <${email.sendEmail}>` : email.sendEmail
  const time = formatFullDate(email.createTime)
  const header = lang === 'zh' ? `在 ${time}，${from} 写道：` : `On ${time}, ${from} wrote:`

  let original = email.text?.trim() || htmlToPlainText(email.content)
  if (original.length > QUOTE_LIMIT) original = `${original.slice(0, QUOTE_LIMIT)}\n…`
  const quoted = original
    .split('\n')
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n')

  return {
    accountId: email.accountId,
    recipients: [email.sendEmail],
    subject: replySubject,
    body: `\n\n${header}\n${quoted}`,
    replyToEmailId: email.emailId,
  }
}
