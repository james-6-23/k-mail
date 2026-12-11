import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Loader2, Maximize2, MonitorSmartphone } from 'lucide-react'
import { Button, Modal } from '@/components/ui'
import type { Lang } from '@/lib/i18n'
import { LOGIN_PREVIEW_MESSAGE, type LoginPreviewState } from '@/lib/login-preview'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import type { Tt } from './dict'
import { Segmented } from './shared'

type Viewport = 'desktop' | 'mobile'

// 按真实尺寸渲染登录页，再整体缩放进预览框，布局与线上完全一致
const VIEWPORTS: Record<Viewport, { w: number; h: number }> = {
  desktop: { w: 1440, h: 900 },
  mobile: { w: 390, h: 844 },
}

function useBoxSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, size] as const
}

function PreviewFrame({
  state,
  viewport,
  className,
  style,
}: {
  state: LoginPreviewState
  viewport: Viewport
  className?: string
  style?: CSSProperties
}) {
  const [boxRef, box] = useBoxSize<HTMLDivElement>()
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  // 只在首次加载时带上参数，之后的变化都通过 postMessage 推送，不重新加载
  const [src] = useState(() => `/login-preview.html?theme=${state.theme}&lang=${state.lang}`)
  const stateRef = useRef(state)
  stateRef.current = state

  const post = (next: LoginPreviewState) => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: LOGIN_PREVIEW_MESSAGE, state: next },
      window.location.origin
    )
  }

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== iframeRef.current?.contentWindow) return
      if (e.data?.type !== LOGIN_PREVIEW_MESSAGE || !e.data.ready) return
      post(stateRef.current)
      setReady(true)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  useEffect(() => {
    if (ready) post(state)
  }, [state, ready])

  const { w, h } = VIEWPORTS[viewport]
  const mobile = viewport === 'mobile'
  // 手机外框有一圈边框和阴影，留出一点余量
  const fit = mobile ? 0.9 : 1
  const scale = box.w && box.h ? Math.min(box.w / w, box.h / h) * fit : 0

  return (
    <div ref={boxRef} className={cn('relative overflow-hidden', className)} style={style}>
      <div
        className={cn(
          'absolute origin-top-left overflow-hidden',
          mobile && 'rounded-[44px] shadow-[0_0_0_10px_#111318,0_24px_60px_-12px_rgba(0,0,0,0.6)]'
        )}
        style={{
          width: w,
          height: h,
          left: (box.w - w * scale) / 2,
          top: (box.h - h * scale) / 2,
          transform: `scale(${scale})`,
          visibility: scale ? 'visible' : 'hidden',
        }}
      >
        <iframe
          ref={iframeRef}
          src={src}
          title="Login preview"
          tabIndex={-1}
          aria-hidden
          width={w}
          height={h}
          className="block border-0"
        />
      </div>
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-fg-3" />
        </div>
      )}
    </div>
  )
}

/** 登录页实时预览：内嵌真实登录页，支持浅色 / 深色、桌面 / 手机，以及放大查看 */
export function LoginPagePreview({
  opacity,
  background,
  lang,
  tt,
}: {
  /** 当前（可能尚未保存的）卡片不透明度 */
  opacity: number
  background: string | null | undefined
  lang: Lang
  tt: Tt
}) {
  const { isDark } = useTheme()
  const [theme, setTheme] = useState<'light' | 'dark'>(isDark ? 'dark' : 'light')
  const [viewport, setViewport] = useState<Viewport>('desktop')
  const [expanded, setExpanded] = useState(false)

  const state = useMemo<LoginPreviewState>(
    () => ({ theme, lang, opacity, background: background || '' }),
    [theme, lang, opacity, background]
  )

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented
        value={theme}
        onChange={setTheme}
        options={[
          { value: 'light', label: tt('previewLight') },
          { value: 'dark', label: tt('previewDark') },
        ]}
      />
      <Segmented
        value={viewport}
        onChange={setViewport}
        options={[
          { value: 'desktop', label: tt('previewDesktop') },
          { value: 'mobile', label: tt('previewMobile') },
        ]}
      />
    </div>
  )

  const open = () => setExpanded(true)

  return (
    <div className="mt-1 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {controls}
        <Button variant="secondary" size="sm" onClick={open}>
          <Maximize2 className="h-3.5 w-3.5" />
          {tt('previewExpand')}
        </Button>
      </div>

      <div
        role="button"
        tabIndex={0}
        aria-label={tt('previewExpand')}
        onClick={open}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            open()
          }
        }}
        className="group relative cursor-zoom-in overflow-hidden rounded-xl bg-[#0b0d14] ring-1 ring-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
      >
        <PreviewFrame
          key={viewport}
          state={state}
          viewport={viewport}
          className="aspect-[16/10] w-full"
        />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all duration-200 group-hover:bg-black/30 group-hover:opacity-100">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs font-medium text-zinc-900 shadow-lg">
            <Maximize2 className="h-3.5 w-3.5" />
            {tt('previewExpand')}
          </span>
        </div>
      </div>

      <Modal
        open={expanded}
        onOpenChange={setExpanded}
        title={tt('loginPreview')}
        icon={<MonitorSmartphone className="h-5 w-5" />}
        maxWidth="max-w-[min(1400px,96vw)]"
      >
        <div className="mb-3">{controls}</div>
        <PreviewFrame
          key={`expanded-${viewport}`}
          state={state}
          viewport={viewport}
          className="w-full rounded-xl bg-[#0b0d14] ring-1 ring-line"
          style={{ height: 'min(74vh, calc((min(1400px, 96vw) - 3rem) * 0.625))' }}
        />
      </Modal>
    </div>
  )
}
