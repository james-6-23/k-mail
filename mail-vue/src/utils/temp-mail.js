import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'

dayjs.extend(utc)

export const TTL_PRESETS = [
  { minutes: 10, labelKey: 'ttl10m' },
  { minutes: 60, labelKey: 'ttl1h' },
  { minutes: 1440, labelKey: 'ttl24h' },
  { minutes: 10080, labelKey: 'ttl7d' },
  { minutes: 0, labelKey: 'ttlPermanent' },
]

export function formatRemainingTime(expireTime, t) {
  if (!expireTime) return ''
  const exp = dayjs.utc(expireTime)
  if (!exp.isValid()) return ''
  const diffSec = exp.diff(dayjs.utc(), 'second')
  if (diffSec <= 0) {
    return t ? t('expiredLabel') : 'Expired'
  }
  const days = Math.floor(diffSec / 86400)
  const hours = Math.floor((diffSec % 86400) / 3600)
  const mins = Math.floor((diffSec % 3600) / 60)

  if (days > 0) {
    return `${days}d ${hours}h`
  }
  if (hours > 0) {
    return `${hours}h ${mins}m`
  }
  return `${Math.max(1, mins)}m`
}

export function isTempExpired(expireTime) {
  if (!expireTime) return false
  const exp = dayjs.utc(expireTime)
  if (!exp.isValid()) return false
  return exp.diff(dayjs.utc(), 'second') <= 0
}

const VERIFY_LINK_KEYWORDS = /(verify|confirm|activate|activation|validate|magic|signin|sign-in|login|auth|token|reset|invite|accept)/i
const EXCLUDE_LINK_KEYWORDS = /(unsubscribe|privacy|terms|twitter\.com|x\.com|facebook\.com|instagram\.com|linkedin\.com|youtube\.com|mailto:|javascript:|\.(png|jpg|jpeg|gif|svg|webp|ico|css|js)(\?|$))/i

export function extractVerifyLink(html = '', text = '') {
  const candidates = []

  // 1. 优先从 HTML <a> 标签中找高置信度验证按钮/链接
  if (html) {
    const anchorRegex = /<a\b[^>]*href=["'](https?:\/\/[^"'\s<>]+)["'][^>]*>([\s\S]*?)<\/a>/gi
    let match
    while ((match = anchorRegex.exec(html)) !== null) {
      const url = match[1].replace(/&amp;/g, '&')
      const label = match[2].replace(/<[^>]+>/g, '').trim()
      if (EXCLUDE_LINK_KEYWORDS.test(url)) continue
      let score = 0
      if (VERIFY_LINK_KEYWORDS.test(url)) score += 3
      if (/(验证|确认|激活|登录|点击|verify|confirm|activate|sign in|log in|continue|accept)/i.test(label)) score += 4
      if (url.length > 40) score += 1
      if (score >= 3) {
        candidates.push({ url, score })
      }
    }
  }

  // 2. 纯文本兜底
  if (candidates.length === 0 && text) {
    const urlRegex = /https?:\/\/[^\s<>"')]+/gi
    let match
    while ((match = urlRegex.exec(text)) !== null) {
      const url = match[0].replace(/[.,;!?]+$/, '')
      if (EXCLUDE_LINK_KEYWORDS.test(url)) continue
      if (VERIFY_LINK_KEYWORDS.test(url)) {
        candidates.push({ url, score: 3 })
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score)
  return candidates[0]?.url || ''
}

export async function copyTextSafe(text) {
  if (!text) return false
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const input = document.createElement('textarea')
      input.value = text
      input.style.position = 'fixed'
      input.style.opacity = '0'
      document.body.appendChild(input)
      input.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(input)
      return ok
    } catch {
      return false
    }
  }
}
