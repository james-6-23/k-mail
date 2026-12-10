import { useEffect, useRef, useState, type RefObject } from 'react'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { fmt, type Tt } from './dict'
import { SEARCH_SHORTCUT } from './SettingsSearch'

interface OutlineItem {
  id: string
  title: string
}

/** 宽屏右侧「本页目录」：列出当前模块的分组标题，滚动时高亮当前分组 */
export function PageOutline({
  scrollRef,
  contentKey,
  tt,
}: {
  scrollRef: RefObject<HTMLDivElement | null>
  /** 模块切换时重新收集分组 */
  contentKey: string
  tt: Tt
}) {
  const [items, setItems] = useState<OutlineItem[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const lockUntil = useRef(0)

  useEffect(() => {
    const root = scrollRef.current
    if (!root) return
    const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-sys-group]'))
    setItems(
      nodes.map((el) => ({
        id: el.dataset.sysGroup || '',
        title: el.dataset.sysGroupTitle || '',
      }))
    )
    setActiveId(nodes[0]?.dataset.sysGroup ?? null)
    if (nodes.length === 0) return

    const visible = new Set<string>()
    const pickActive = () => {
      if (Date.now() < lockUntil.current) return
      // 滚到底部时最后一组可能永远到不了判定线，直接选中
      if (root.scrollTop > 0 && root.scrollTop + root.clientHeight >= root.scrollHeight - 4) {
        setActiveId(nodes[nodes.length - 1].dataset.sysGroup ?? null)
        return
      }
      const first = nodes.find((n) => visible.has(n.dataset.sysGroup || ''))
      if (first) setActiveId(first.dataset.sysGroup ?? null)
    }

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const id = (entry.target as HTMLElement).dataset.sysGroup || ''
          if (entry.isIntersecting) visible.add(id)
          else visible.delete(id)
        })
        pickActive()
      },
      { root, rootMargin: '-12% 0px -55% 0px', threshold: 0 }
    )
    nodes.forEach((n) => io.observe(n))
    root.addEventListener('scroll', pickActive, { passive: true })
    return () => {
      io.disconnect()
      root.removeEventListener('scroll', pickActive)
    }
  }, [scrollRef, contentKey])

  const jump = (id: string) => {
    const el = document.getElementById(`sys-group-${id}`)
    if (!el) return
    setActiveId(id)
    lockUntil.current = Date.now() + 700
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <nav className="sticky top-6" aria-label={tt('outlineTitle')}>
      {items.length > 0 && (
        <>
          <div className="mb-2.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-fg-3">
            {tt('outlineTitle')}
          </div>
          <ul className="border-l border-line">
            {items.map((item) => {
              const active = item.id === activeId
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => jump(item.id)}
                    aria-current={active ? 'location' : undefined}
                    className={cn(
                      '-ml-px block w-full border-l-2 py-1.5 pl-3 pr-2 text-left text-[12.5px] leading-snug transition-colors cursor-pointer',
                      active
                        ? 'border-accent font-medium text-accent-ink'
                        : 'border-transparent text-fg-3 hover:border-line-strong hover:text-fg'
                    )}
                  >
                    {item.title}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
      <div className="mt-5 flex items-start gap-1.5 px-3 text-[11px] leading-relaxed text-fg-3">
        <Search className="mt-0.5 h-3 w-3 shrink-0" />
        <span>{fmt(tt('outlineSearchTip'), { key: SEARCH_SHORTCUT })}</span>
      </div>
    </nav>
  )
}
