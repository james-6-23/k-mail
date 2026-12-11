import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

// 卡片高度受语言、容器宽度和附件影响。按块测量，离开视口时保留实际高度。
function Block({ estimate, children }: { estimate: number; children: () => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const height = useRef(estimate)
  const [visible, setVisible] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current!
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting && el.contains(document.activeElement)) return
      setVisible(entry.isIntersecting)
    }, { rootMargin: '800px 0px' })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!visible) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.height) height.current = entry.contentRect.height
    })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [visible])
  return <div ref={ref} style={visible ? undefined : { height: height.current }}>
    {visible ? children() : null}
  </div>
}

export function WindowedRows<T>({ items, estimate, gap, children }: {
  items: T[]
  estimate: number
  gap?: string
  children: (item: T, index: number) => ReactNode
}) {
  if (items.length <= 60) return <>{items.map(children)}</>
  const blocks = []
  for (let start = 0; start < items.length; start += 20) {
    const rows = items.slice(start, start + 20)
    blocks.push(
      <Block key={start} estimate={estimate * rows.length}>
        {() => <div className={gap}>{rows.map((row, i) => children(row, start + i))}</div>}
      </Block>
    )
  }
  return <>{blocks}</>
}
