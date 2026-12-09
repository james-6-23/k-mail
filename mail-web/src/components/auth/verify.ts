import { getAssetUrl, type WebsiteConfig } from '@/lib/api'

/** 与 mail-vue verify-utils.isEmail 一致 */
export function isEmail(email: string): boolean {
  return /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~.-]+@([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/.test(email)
}

export function getEmailName(email: string): string {
  return email.split('@')[0]
}

/**
 * 人机验证开关：0 开启，1 关闭，2 达到次数后开启（此时由 *VerifyOpen 表示是否已达到阈值）。
 * 对应后端 settingConst.registerVerify / loginVerify / addEmailVerify。
 */
export function isVerifyRequired(mode: number | undefined, open: boolean | undefined): boolean {
  return mode === 0 || (mode === 2 && !!open)
}

/** 对应 mail-vue utils/convert.js 的 cvtR2Url */
export function cvtR2Url(key: string | null | undefined, config?: Pick<WebsiteConfig, 'r2Domain'>): string {
  if (!key) return ''
  if (key.startsWith('https://') || key.startsWith('http://')) return key
  let domain = config?.r2Domain
  if (!domain) return getAssetUrl(key)
  if (!domain.startsWith('http')) return `https://${domain}/${key}`
  if (domain.endsWith('/')) domain = domain.slice(0, -1)
  return `${domain}/${key}`
}
