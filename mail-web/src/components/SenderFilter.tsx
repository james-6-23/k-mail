import { useEffect, useMemo, useRef, useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { motion } from 'motion/react'
import { Check, ChevronDown, Loader2, Search, UserRound, X } from 'lucide-react'
import type { MailSender } from '@/lib/api'
import { cn, getAvatarTone, getInitials } from '@/lib/utils'

export interface SenderFilterValue {
  name: string
  domain: string
}

export function senderKey(s: SenderFilterValue) {
  return `${s.name}\u0000${s.domain}`
}

/** 发件人筛选下拉：打开时从后端拉取当前范围内的全部发件人（按名称 + 域名归类） */
export function SenderFilter({
  value,
  onChange,
  load,
  labels,
}: {
  value: SenderFilterValue | null
  onChange: (value: SenderFilterValue | null) => void
  load: () => Promise<MailSender[]>
  labels: { trigger: string; all: string; search: string; empty: string; none: string; clear: string }
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [senders, setSenders] = useState<MailSender[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const loadRef = useRef(load)
  loadRef.current = load

  useEffect(() => {
    if (!open) {
      setQuery('')
      return
    }
    let cancelled = false
    setLoading(true)
    setFailed(false)
    loadRef
      .current()
      .then((list) => {
        if (!cancelled) setSenders(list)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    const id = window.requestAnimationFrame(() => searchRef.current?.focus())
    return () => {
      cancelled = true
      window.cancelAnimationFrame(id)
    }
  }, [open])

  const filtered = useMemo(() => {
    const list = senders ?? []
    const q = query.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.domain.includes(q) ||
        s.sendEmail.toLowerCase().includes(q)
    )
  }, [senders, query])

  const activeKey = value ? senderKey(value) : null
  const pick = (next: SenderFilterValue | null) => {
    onChange(next)
    setOpen(false)
  }

  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen} modal={false}>
      <div
        className={cn(
          'inline-flex h-[32px] max-w-[160px] items-stretch sm:max-w-[220px] overflow-hidden rounded-full border transition-colors',
          value
            ? 'border-accent/45 bg-accent-soft text-accent-ink'
            : 'border-[var(--glass-border)] bg-[var(--glass-trough-bg)] text-fg-2'
        )}
      >
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            title={labels.trigger}
            aria-label={labels.trigger}
            className="inline-flex min-w-0 items-center gap-1.5 pl-3 pr-2 text-[12px] font-medium transition-colors hover:text-fg cursor-pointer"
          >
            <UserRound className="h-3.5 w-3.5 shrink-0" />
            <span className={cn('truncate', !value && 'hidden sm:inline')}>
              {value ? value.name || value.domain : labels.trigger}
            </span>
            {!value && <ChevronDown className="h-3 w-3 shrink-0 opacity-70" />}
          </button>
        </DropdownMenu.Trigger>
        {value && (
          <button
            type="button"
            title={labels.clear}
            aria-label={labels.clear}
            onClick={() => onChange(null)}
            className="inline-flex items-center border-l border-accent/25 px-2 transition-colors hover:bg-accent/15 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          collisionPadding={8}
          className="z-[60] outline-none"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 540, damping: 34, mass: 0.7 }}
            className="rc-frosted-popover flex max-h-[min(420px,var(--radix-dropdown-menu-content-available-height))] w-[min(300px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl"
          >
            <div className="relative shrink-0 p-1.5 pb-0">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-[calc(50%-3px)] text-fg-3" />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={labels.search}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' || e.key === 'Tab') return
                  e.stopPropagation()
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    listRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
                  } else if (e.key === 'Enter' && query.trim() && filtered[0]) {
                    e.preventDefault()
                    pick({ name: filtered[0].name, domain: filtered[0].domain })
                  }
                }}
                className="h-8 w-full rounded-lg bg-surface-2 pl-8 pr-2.5 text-[12.5px] text-fg placeholder:text-fg-3 focus:outline-none"
              />
            </div>

            <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-1.5">
              {!query.trim() && (
                <DropdownMenu.Item
                  onSelect={() => pick(null)}
                  className={cn(
                    'flex cursor-pointer select-none items-center justify-between gap-3 rounded-xl px-3 py-2 text-[13px] outline-none transition-colors duration-100 focus:bg-surface-3/80',
                    !value ? 'bg-accent-soft font-medium text-accent-ink' : 'text-fg'
                  )}
                >
                  <span>{labels.all}</span>
                  {!value && <Check className="h-4 w-4 shrink-0 text-accent" />}
                </DropdownMenu.Item>
              )}

              {senders === null && loading ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="h-4 w-4 animate-spin text-fg-3" />
                </div>
              ) : failed && senders === null ? (
                <div className="px-3 py-5 text-center text-xs text-fg-3">{labels.none}</div>
              ) : filtered.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-fg-3">
                  {query.trim() ? labels.empty : labels.none}
                </div>
              ) : (
                filtered.map((s) => {
                  const key = senderKey(s)
                  const active = key === activeKey
                  const display = s.name || s.domain
                  return (
                    <DropdownMenu.Item
                      key={key}
                      onSelect={() => pick({ name: s.name, domain: s.domain })}
                      className={cn(
                        'flex cursor-pointer select-none items-center gap-2.5 rounded-xl px-2.5 py-1.5 outline-none transition-colors duration-100 focus:bg-surface-3/80',
                        active && 'bg-accent-soft'
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-semibold',
                          getAvatarTone(s.domain)
                        )}
                      >
                        {getInitials(display, s.sendEmail)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            'block truncate text-[13px]',
                            active ? 'font-medium text-accent-ink' : 'text-fg'
                          )}
                        >
                          {display}
                        </span>
                        <span className="block truncate text-[11px] text-fg-3">@{s.domain}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-surface-3 px-1.5 py-px font-mono text-[10.5px] tabular-nums text-fg-2">
                        {s.count}
                      </span>
                    </DropdownMenu.Item>
                  )
                })
              )}
            </div>
          </motion.div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
