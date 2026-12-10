import { loginCardStyle } from '@/lib/login-card'
import { cn } from '@/lib/utils'
import type { Tt } from './dict'

// 没有设置背景时用一张色彩丰富的示例背景，便于看出透明效果
const SAMPLE_BG =
  'radial-gradient(circle at 22% 28%, #fb923c 0, transparent 32%), radial-gradient(circle at 78% 72%, #818cf8 0, transparent 38%), radial-gradient(circle at 70% 18%, #22d3ee 0, transparent 26%), linear-gradient(135deg, #0f172a, #334155)'

function Pane({ bgUrl, opacity, dark, label }: { bgUrl: string; opacity: number; dark: boolean; label: string }) {
  const fg = dark ? '#e8ecf4' : '#18181b'
  const muted = dark ? 'rgba(232,236,244,0.55)' : 'rgba(24,24,27,0.5)'
  const field = dark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.9)'
  const fieldBorder = dark ? 'rgba(255,255,255,0.1)' : 'rgba(24,24,27,0.1)'
  return (
    <figure className="min-w-0 flex-1">
      <div
        className="relative flex aspect-[16/10] items-center justify-center overflow-hidden rounded-xl bg-cover bg-center ring-1 ring-line"
        style={{ backgroundImage: bgUrl ? `url("${bgUrl}")` : SAMPLE_BG }}
      >
        {/* 与登录页相同的暗角 */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.42)_100%)]" />
        <div
          className={cn(
            'relative w-[58%] rounded-[10px] border p-2.5 shadow-[0_10px_28px_-10px_rgba(0,0,0,0.55)]',
            dark ? 'border-white/12' : 'border-white/55'
          )}
          style={loginCardStyle(opacity, dark, 0.35)}
        >
          <div className="truncate text-[10px] font-semibold leading-tight" style={{ color: fg }}>
            欢迎使用 · Welcome
          </div>
          <div className="mt-0.5 h-1 w-1/2 rounded-full" style={{ background: muted }} />
          <div className="mt-2 h-3 rounded-[4px] border" style={{ background: field, borderColor: fieldBorder }} />
          <div className="mt-1 h-3 rounded-[4px] border" style={{ background: field, borderColor: fieldBorder }} />
          <div className="mt-1.5 h-3 rounded-[4px] bg-accent" />
        </div>
      </div>
      <figcaption className="mt-1.5 text-center text-[11px] text-fg-3">{label}</figcaption>
    </figure>
  )
}

/** 登录卡片不透明度的实时预览：浅色 / 深色主题各一张 */
export function LoginCardPreview({ bgUrl, opacity, tt }: { bgUrl: string; opacity: number; tt: Tt }) {
  return (
    <div className="mt-1 rounded-xl border border-line bg-surface-2/40 p-3">
      <div className="flex gap-3">
        <Pane bgUrl={bgUrl} opacity={opacity} dark={false} label={tt('previewLight')} />
        <Pane bgUrl={bgUrl} opacity={opacity} dark label={tt('previewDark')} />
      </div>
      {!bgUrl && <p className="mt-2 text-center text-[11px] text-fg-3">{tt('previewSampleBg')}</p>}
    </div>
  )
}
