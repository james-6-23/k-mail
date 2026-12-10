import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CornerDownLeft, Search, X } from 'lucide-react'
import type { Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { Tt } from './dict'
import { SYS_SETTING_SECTIONS } from './sections'
import { searchSettings, type SearchEntry } from './search'

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
export const SEARCH_SHORTCUT = IS_MAC ? '⌘K' : 'Ctrl K'

function Highlight({ text, query }: { text: string; query: string }) {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
  const lower = text.toLowerCase()
  let start = -1
  let len = 0
  for (const tok of tokens) {
    const idx = lower.indexOf(tok)
    if (idx !== -1 && (start === -1 || tok.length > len)) {
      start = idx
      len = tok.length
    }
  }
  if (start === -1) return <>{text}</>
  return (
    <>
      {text.slice(0, start)}
      <mark className="rounded-[3px] bg-accent/18 px-px text-inherit">{text.slice(start, start + len)}</mark>
      {text.slice(start + len)}
    </>
  )
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-line bg-surface/70 px-1 font-mono text-[10px] leading-4 text-fg-3">
      {children}
    </kbd>
  )
}

export function SettingsSearch({
  lang,
  tt,
  onSelect,
  className,
}: {
  lang: Lang
  tt: Tt
  onSelect: (entry: SearchEntry) => void
  className?: string
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const results = useMemo(() => searchSettings(query, lang), [query, lang])
  const showPanel = open && query.trim().length > 0

  useEffect(() => setActive(0), [query])

  // Cmd/Ctrl + K 聚焦搜索
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-idx="${active}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const choose = (entry: SearchEntry) => {
    onSelect(entry)
    setOpen(false)
    setQuery('')
    inputRef.current?.blur()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      if (results.length) setActive((i) => (i + 1) % results.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (results.length) setActive((i) => (i - 1 + results.length) % results.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const hit = results[active]
      if (hit) choose(hit.entry)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      if (query) setQuery('')
      else inputRef.current?.blur()
      setOpen(false)
    }
  }

  return (
    <div ref={wrapRef} className={cn('relative', className)}>
      <div className="group flex h-9 items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 transition-[border-color,box-shadow] focus-within:border-accent focus-within:ring-3 focus-within:ring-accent/15">
        <Search className="h-3.5 w-3.5 shrink-0 text-fg-3" />
        <input
          ref={inputRef}
          value={query}
          placeholder={tt('searchPlaceholder')}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={showPanel}
          aria-controls="sys-settings-search-list"
          aria-autocomplete="list"
          className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-fg placeholder:text-fg-3 focus:outline-none"
        />
        {query ? (
          <button
            type="button"
            aria-label={tt('clear')}
            onClick={() => {
              setQuery('')
              inputRef.current?.focus()
            }}
            className="rounded-full p-0.5 text-fg-3 transition-colors hover:text-fg cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="hidden shrink-0 sm:inline-flex">
            <Kbd>{SEARCH_SHORTCUT}</Kbd>
          </span>
        )}
      </div>

      <AnimatePresence>
        {showPanel && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-2xl rc-frosted-popover sm:left-auto sm:w-[25rem]"
          >
            <div
              ref={listRef}
              id="sys-settings-search-list"
              role="listbox"
              className="max-h-[min(22rem,60vh)] overflow-y-auto p-1.5"
            >
              {results.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-fg-3">{tt('searchEmpty')}</div>
              ) : (
                results.map((r, i) => {
                  const sec = SYS_SETTING_SECTIONS.find((s) => s.id === r.entry.section)
                  const SecIcon = sec?.icon
                  return (
                    <button
                      key={r.entry.id}
                      type="button"
                      role="option"
                      aria-selected={i === active}
                      data-idx={i}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseMove={() => setActive(i)}
                      onClick={() => choose(r.entry)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer',
                        i === active ? 'bg-surface-2' : 'hover:bg-surface-2/60'
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]',
                          sec?.squircleClass
                        )}
                      >
                        {SecIcon && <SecIcon className="h-3.5 w-3.5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-[13px] font-medium text-fg">
                          <span className="truncate">
                            <Highlight text={r.label} query={query} />
                          </span>
                        </span>
                        <span className="mt-0.5 block truncate text-[11.5px] text-fg-3">
                          {sec?.shortLabel[lang]}
                          {r.hint && ` · ${r.hint}`}
                        </span>
                      </span>
                      {i === active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-fg-3" />}
                    </button>
                  )
                })
              )}
            </div>
            <div className="hidden items-center gap-3 border-t border-line px-3 py-1.5 text-[11px] text-fg-3 sm:flex">
              <span className="inline-flex items-center gap-1">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd>
                {tt('searchNav')}
              </span>
              <span className="inline-flex items-center gap-1">
                <Kbd>Enter</Kbd>
                {tt('searchGo')}
              </span>
              <span className="inline-flex items-center gap-1">
                <Kbd>Esc</Kbd>
                {tt('searchClose')}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
