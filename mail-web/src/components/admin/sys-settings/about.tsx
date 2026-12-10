import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, ExternalLink, Loader2, RefreshCw } from 'lucide-react'
import { http } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui'
import { Badge } from '../kit'
import { fmt, type Tt } from './dict'
import { SysRow, type SettingData } from './shared'

export const CURRENT_VERSION = 'v3.6.1'
export const GITHUB_REPO = 'james-6-23/k-mail'
export const GITHUB_URL = `https://github.com/${GITHUB_REPO}`

/* ------------------------------------------------------------------ */
/* 版本检查                                                            */
/* ------------------------------------------------------------------ */

export interface ReleaseInfo {
  tag: string
  name: string
  url: string
  body: string
  publishedAt: string
}

export type ReleaseState =
  | { status: 'checking' }
  | { status: 'latest' | 'update'; release: ReleaseInfo; checkedAt: number }
  | { status: 'none'; checkedAt: number }
  | { status: 'error'; reason: 'rateLimit' | 'network'; resetAt?: number }

const RELEASE_CACHE_KEY = 'kmail:sys-latest-release'
const RELEASE_CACHE_TTL = 30 * 60 * 1000

function parseVersion(v: string) {
  const m = v.trim().replace(/^v/i, '').match(/^\d+(?:\.\d+)*/)
  return m ? m[0].split('.').map(Number) : null
}

/** a > b 返回正数；无法解析时退化为字符串比较（不同即视为有更新） */
export function compareVersion(a: string, b: string) {
  const pa = parseVersion(a)
  const pb = parseVersion(b)
  if (!pa || !pb) return a === b ? 0 : 1
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

type CachedRelease = { at: number; release: ReleaseInfo | null }

function readCache(): CachedRelease | null {
  try {
    const raw = sessionStorage.getItem(RELEASE_CACHE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as CachedRelease
    return Date.now() - data.at < RELEASE_CACHE_TTL ? data : null
  } catch {
    return null
  }
}

function toState(cached: CachedRelease): ReleaseState {
  if (!cached.release) return { status: 'none', checkedAt: cached.at }
  const newer = compareVersion(cached.release.tag, CURRENT_VERSION) > 0
  return { status: newer ? 'update' : 'latest', release: cached.release, checkedAt: cached.at }
}

/** 读取 GitHub 最新 Release；结果在会话内缓存 30 分钟，避免触发匿名接口限流 */
export function useLatestRelease() {
  const [state, setState] = useState<ReleaseState>(() => {
    const cached = readCache()
    return cached ? toState(cached) : { status: 'checking' }
  })
  const reqId = useRef(0)

  const check = useCallback(async (force = false) => {
    if (!force) {
      const cached = readCache()
      if (cached) {
        setState(toState(cached))
        return
      }
    }
    const id = ++reqId.current
    setState({ status: 'checking' })
    try {
      const resp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
      })
      if (id !== reqId.current) return
      if (resp.status === 404) {
        const cached = { at: Date.now(), release: null }
        sessionStorage.setItem(RELEASE_CACHE_KEY, JSON.stringify(cached))
        setState(toState(cached))
        return
      }
      if (resp.status === 403 || resp.status === 429) {
        const reset = Number(resp.headers.get('x-ratelimit-reset'))
        setState({ status: 'error', reason: 'rateLimit', resetAt: reset ? reset * 1000 : undefined })
        return
      }
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      const data = await resp.json()
      if (id !== reqId.current) return
      const release: ReleaseInfo = {
        tag: String(data.tag_name || data.name || ''),
        name: String(data.name || data.tag_name || ''),
        url: String(data.html_url || `${GITHUB_URL}/releases`),
        body: String(data.body || ''),
        publishedAt: String(data.published_at || ''),
      }
      const cached = { at: Date.now(), release }
      sessionStorage.setItem(RELEASE_CACHE_KEY, JSON.stringify(cached))
      setState(toState(cached))
    } catch {
      if (id === reqId.current) setState({ status: 'error', reason: 'network' })
    }
  }, [])

  useEffect(() => {
    void check()
  }, [check])

  return { state, check }
}

function fmtTime(ts: number, lang: Lang) {
  return new Date(ts).toLocaleTimeString(lang === 'zh' ? 'zh-CN' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function fmtDate(iso: string, lang: Lang) {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

/** 极简 Markdown 渲染：标题加粗、列表转圆点、去掉链接 / 强调语法 */
function ReleaseNotes({ body, tt }: { body: string; tt: Tt }) {
  const lines = body.replace(/\r\n/g, '\n').split('\n')
  if (!body.trim()) return <div className="text-xs text-fg-3">{tt('emptyNotes')}</div>
  const clean = (s: string) =>
    s
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/(\*\*|__)(.+?)\1/g, '$2')
      .replace(/`([^`]+)`/g, '$1')
  return (
    <div className="space-y-1 text-[12.5px] leading-relaxed text-fg-2">
      {lines.map((raw, i) => {
        const line = raw.trimEnd()
        if (!line.trim()) return <div key={i} className="h-1.5" />
        const heading = line.match(/^#{1,6}\s+(.*)$/)
        if (heading) {
          return (
            <div key={i} className="pt-1 text-[13px] font-semibold text-fg">
              {clean(heading[1])}
            </div>
          )
        }
        const bullet = line.match(/^(\s*)[-*+]\s+(.*)$/)
        if (bullet) {
          return (
            <div key={i} className="flex gap-2" style={{ paddingLeft: Math.min(bullet[1].length, 8) * 6 }}>
              <span className="mt-[0.6em] h-1 w-1 shrink-0 rounded-full bg-fg-3" />
              <span className="min-w-0 break-words">{clean(bullet[2])}</span>
            </div>
          )
        }
        return (
          <div key={i} className="break-words">
            {clean(line)}
          </div>
        )
      })}
    </div>
  )
}

export function UpdateRows({
  state,
  onCheck,
  tt,
  lang,
}: {
  state: ReleaseState
  onCheck: () => void
  tt: Tt
  lang: Lang
}) {
  const [notesOpen, setNotesOpen] = useState(false)
  const hasUpdate = state.status === 'update'
  const release = state.status === 'latest' || state.status === 'update' ? state.release : null

  let statusNode: ReactNode
  switch (state.status) {
    case 'checking':
      statusNode = tt('checking')
      break
    case 'latest':
      statusNode = (
        <span className="text-emerald-600 dark:text-emerald-400">
          {tt('upToDate')}
          <span className="text-fg-3"> · {fmt(tt('checkedAt'), { time: fmtTime(state.checkedAt, lang) })}</span>
        </span>
      )
      break
    case 'update':
      statusNode = (
        <span className="font-medium text-accent-ink">
          {fmt(tt('newVersion'), { v: state.release.tag })}
          {state.release.publishedAt && (
            <span className="font-normal text-fg-3">
              {' · '}
              {fmt(tt('publishedAt'), { date: fmtDate(state.release.publishedAt, lang) })}
            </span>
          )}
        </span>
      )
      break
    case 'none':
      statusNode = (
        <>
          {tt('noRelease')}
          <span> · {fmt(tt('checkedAt'), { time: fmtTime(state.checkedAt, lang) })}</span>
        </>
      )
      break
    case 'error':
      statusNode = (
        <span className="text-amber-600 dark:text-amber-400">
          {state.reason === 'rateLimit'
            ? state.resetAt
              ? fmt(tt('rateLimitedUntil'), { time: fmtTime(state.resetAt, lang) })
              : tt('rateLimited')
            : tt('checkFailed')}
        </span>
      )
      break
  }

  return (
    <>
      <SysRow id="version" label={tt('currentVersion')} hint={fmt(tt('currentVersionHint'), { repo: GITHUB_REPO })}>
        <a
          href={`${GITHUB_URL}/releases`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 font-mono text-[13px] font-medium text-fg-2 hover:text-accent"
        >
          {CURRENT_VERSION}
          {hasUpdate && <Badge tone="red">{tt('hasUpdate')}</Badge>}
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </SysRow>
      <SysRow
        id="checkUpdate"
        label={tt('checkUpdate')}
        hint={<span aria-live="polite">{statusNode}</span>}
        extra={
          release && (
            <div>
              <button
                type="button"
                onClick={() => setNotesOpen((v) => !v)}
                aria-expanded={notesOpen}
                className="inline-flex items-center gap-1 text-xs font-medium text-fg-2 transition-colors hover:text-fg cursor-pointer"
              >
                <ChevronDown
                  className={cn('h-3.5 w-3.5 transition-transform duration-200', notesOpen && 'rotate-180')}
                />
                {notesOpen ? tt('hideNotes') : tt('showNotes')}
                <span className="font-mono text-fg-3">· {release.name || release.tag}</span>
              </button>
              <AnimatePresence initial={false}>
                {notesOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="mt-2.5 max-h-80 overflow-y-auto rounded-xl border border-line bg-surface-2/60 px-4 py-3">
                      <ReleaseNotes body={release.body} tt={tt} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        }
      >
        {hasUpdate && release && (
          <a href={release.url} target="_blank" rel="noreferrer">
            <Button variant="soft" size="sm" tabIndex={-1}>
              <ExternalLink className="h-3.5 w-3.5" />
              {tt('viewRelease')}
            </Button>
          </a>
        )}
        <Button variant="secondary" size="sm" disabled={state.status === 'checking'} onClick={onCheck}>
          {state.status === 'checking' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          {tt('checkUpdate')}
        </Button>
      </SysRow>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* 运行环境                                                            */
/* ------------------------------------------------------------------ */

export interface RuntimeInfo {
  d1: boolean
  kv: boolean
  r2: boolean
  /** null 表示无法判断（运行环境接口不可用时） */
  ai: boolean | null
  cfEmail: boolean
  resend: boolean
  storageType: string
  domains: string[]
}

/** 优先读取 /setting/runtime；接口不可用时由设置数据推断（设置能加载说明 D1 与 KV 可用） */
export function useRuntimeInfo(enabled: boolean, setting: SettingData | null) {
  const [info, setInfo] = useState<RuntimeInfo | null>(null)
  const [fallback, setFallback] = useState(false)
  const settingRef = useRef(setting)
  settingRef.current = setting
  const started = useRef(false)

  useEffect(() => {
    if (!enabled || started.current) return
    started.current = true
    http
      .get<RuntimeInfo>('/setting/runtime')
      .then((data) => setInfo(data))
      .catch(() => {
        const s = settingRef.current
        if (!s) return
        setFallback(true)
        setInfo({
          d1: true,
          kv: true,
          r2: Boolean(s.hasR2),
          ai: null,
          cfEmail: Boolean(s.hasCfEmail),
          resend: Object.keys(s.resendTokens || {}).length > 0,
          storageType: s.storageType || '',
          domains: (s.domainList || []).map((d) => d.replace(/^@/, '')),
        })
      })
  }, [enabled])

  return { info, fallback }
}

function BindingStatus({ on, tt, onText, offText }: { on: boolean | null | undefined; tt: Tt; onText?: string; offText?: string }) {
  if (on === undefined) return <Loader2 className="h-3.5 w-3.5 animate-spin text-fg-3" />
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-xs',
        on === null ? 'text-fg-3' : on ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          on === null ? 'bg-fg-3/50' : on ? 'bg-emerald-500' : 'bg-amber-500'
        )}
      />
      {on === null ? tt('unknown') : on ? onText || tt('bound') : offText || tt('unbound')}
    </span>
  )
}

export function RuntimeRows({ info, fallback, tt }: { info: RuntimeInfo | null; fallback: boolean; tt: Tt }) {
  const v = <K extends keyof RuntimeInfo>(k: K) => (info ? info[k] : undefined)
  const sendOk = info ? info.cfEmail || info.resend : undefined
  return (
    <>
      {fallback && (
        <div className="border-b border-line bg-amber-500/8 px-5 py-2 text-[11.5px] text-amber-600 dark:text-amber-300">
          {tt('runtimeFallback')}
        </div>
      )}
      <SysRow id="runtime-d1" label={tt('runtimeD1')} hint={tt('runtimeD1Hint')}>
        <BindingStatus on={v('d1')} tt={tt} />
      </SysRow>
      <SysRow id="runtime-kv" label={tt('runtimeKv')} hint={tt('runtimeKvHint')}>
        <BindingStatus on={v('kv')} tt={tt} />
      </SysRow>
      <SysRow id="runtime-r2" label={tt('runtimeR2')} hint={tt('runtimeR2Hint')}>
        {info?.storageType && (
          <Badge tone="blue">{fmt(tt('runtimeStorageInUse'), { type: info.storageType })}</Badge>
        )}
        <BindingStatus on={v('r2')} tt={tt} />
      </SysRow>
      <SysRow id="runtime-ai" label={tt('runtimeAi')} hint={tt('runtimeAiHint')}>
        <BindingStatus on={v('ai')} tt={tt} />
      </SysRow>
      <SysRow id="runtime-send" label={tt('runtimeSend')} hint={tt('runtimeSendHint')}>
        {info?.cfEmail && <Badge tone="violet">Cloudflare Email</Badge>}
        {info?.resend && <Badge tone="blue">Resend</Badge>}
        <BindingStatus on={sendOk} tt={tt} onText={tt('enabled')} offText={tt('notConfigured')} />
      </SysRow>
      <SysRow
        id="runtime-domains"
        label={tt('runtimeDomains')}
        hint={tt('runtimeDomainsHint')}
        extra={
          info && (
            <div className="flex flex-wrap gap-1.5">
              {info.domains.length > 0 ? (
                info.domains.map((d) => (
                  <span
                    key={d}
                    className="inline-flex items-center rounded-full border border-line bg-surface-2/70 px-2.5 py-0.5 font-mono text-[11.5px] text-fg-2"
                  >
                    @{d}
                  </span>
                ))
              ) : (
                <span className="text-xs text-amber-600 dark:text-amber-400">{tt('noDomains')}</span>
              )}
            </div>
          )
        }
      >
        {info ? (
          <Badge tone="gray">{info.domains.length}</Badge>
        ) : (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-fg-3" />
        )}
      </SysRow>
    </>
  )
}
