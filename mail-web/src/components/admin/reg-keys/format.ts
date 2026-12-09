import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import type { Lang } from '@/lib/i18n'

dayjs.extend(utc)

/** 有效期按天存储（所选日期次日 00:00），展示时减 1 秒得到最后有效日 */
export function formatExpireDate(expireTime: string, lang: Lang) {
  const d = dayjs.utc(expireTime).local().subtract(1, 'second')
  const sameYear = d.year() === dayjs().year()
  if (lang === 'en') return d.format(sameYear ? 'MMM D' : 'MMM D, YYYY')
  return d.format(sameYear ? 'M月D日' : 'YYYY年M月D日')
}

export function formatDateTime(time: string, lang: Lang) {
  const d = dayjs.utc(time).local()
  if (!d.isValid()) return ''
  const sameYear = d.year() === dayjs().year()
  if (lang === 'en') return d.format(sameYear ? 'MMM D, HH:mm' : 'MMM D, YYYY HH:mm')
  return d.format(sameYear ? 'M月D日 HH:mm' : 'YYYY年M月D日 HH:mm')
}

export function daysLeft(expireTime: string) {
  const ms = dayjs.utc(expireTime).valueOf() - Date.now()
  return Math.max(0, Math.ceil(ms / 86400000))
}

/** 本地日期（YYYY-MM-DD）→ 次日 00:00 的 UTC 时间，与 mail-vue 的 toExpireUtc 一致 */
export function toExpireUtc(date: string) {
  return dayjs(date).add(1, 'day').startOf('day').utc().format('YYYY-MM-DD HH:mm:ss')
}

export function localDateAfter(days: number, unit: 'day' | 'year' = 'day') {
  return dayjs().add(days, unit).format('YYYY-MM-DD')
}

export function generateRandomCode(length = 8) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let result = ''
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return result
}
