import type { EmailItem } from '@/lib/api'
import type { MessageKey } from '@/lib/i18n'
import { stripHtmlSummary } from '@/lib/utils'
import { extractActionLink, type ActionLink, type ActionLinkKind } from '../../../shared/action-link'
export * from '../../../shared/action-link'

export const ACTION_LINK_LABEL_KEY: Record<ActionLinkKind, MessageKey> = {
  verify: 'verifyLinkLabel',
  login: 'loginLinkLabel',
  reset: 'resetLinkLabel',
  invite: 'inviteLinkLabel',
  security: 'securityLinkLabel',
}

export interface MailInsight {
  summary: string
  link: ActionLink | null
}

const insightCache = new WeakMap<EmailItem, MailInsight>()

export function getMailInsight(email: EmailItem): MailInsight {
  const cached = insightCache.get(email)
  if (cached) return cached
  const insight: MailInsight = email.summaryOnly
    ? { summary: email.listText || '', link: email.actionLink ?? null }
    : {
        summary: stripHtmlSummary(email.content, email.text),
        link: email.type === 1 ? null : extractActionLink(email.content, email.text, email.subject),
      }
  insightCache.set(email, insight)
  return insight
}
