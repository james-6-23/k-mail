import { useSyncExternalStore, type MouseEvent } from 'react'

/*
 * 打开邮件里的外部链接前先弹窗确认。各处只需调用 requestOpenLink(url)，
 * 弹窗由 LinkConfirmHost 统一渲染。勾选「不再询问」的域名记在本机浏览器里。
 */

const TRUST_KEY = 'kmail_trusted_link_hosts'
const MAX_TRUSTED = 50

let pending: string | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((fn) => fn())

function readTrusted(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(TRUST_KEY) || '[]')
    return Array.isArray(list) ? list.filter((h): h is string => typeof h === 'string') : []
  } catch {
    return []
  }
}

export function trustHost(host: string) {
  const list = readTrusted().filter((h) => h !== host)
  list.unshift(host)
  try {
    localStorage.setItem(TRUST_KEY, JSON.stringify(list.slice(0, MAX_TRUSTED)))
  } catch {
    /* private mode */
  }
}

export function openExternalLink(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}

/** 只处理 http(s) 链接；本站链接和已信任的域名直接打开，其余弹窗确认 */
export function requestOpenLink(url: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url, window.location.href)
  } catch {
    return false
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
  if (parsed.origin === window.location.origin || readTrusted().includes(parsed.hostname)) {
    openExternalLink(parsed.href)
    return true
  }
  pending = parsed.href
  notify()
  return true
}

export function closeLinkConfirm() {
  pending = null
  notify()
}

export function useLinkConfirmRequest() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => pending
  )
}

/** 给 <a> 用的 onClick：拦下默认跳转，改为先确认 */
export function guardLinkClick(e: MouseEvent<HTMLElement>, url: string) {
  e.stopPropagation()
  if (requestOpenLink(url)) e.preventDefault()
}
