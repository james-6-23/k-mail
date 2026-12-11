import { useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { motion } from 'motion/react'
import {
  ArrowUpRight,
  Check,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Sun,
} from 'lucide-react'
import { toast } from 'sonner'
import type { Lang } from '@/lib/i18n'
import { DEFAULT_THEME_MODE, useTheme, type ThemeMode } from '@/lib/theme'
import {
  ACCENT_SWATCHES,
  GRADIENT_THEMES,
  resetUiPreferences,
  resolveEffectiveColorTheme,
  updateUiPreferences,
  useUiPreferences,
  type GradientThemeMeta,
  type UiDensityPref,
  type VisualStylePref,
} from '@/lib/preferences'
import { cn } from '@/lib/utils'

/**
 * Raycast 风格渐变圆环 Moon / Sun 主题徽章
 */
export function ThemeMoonSunBadge({ meta }: { meta: GradientThemeMeta }) {
  const isDark = meta.mode === 'dark'
  return (
    <span
      className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full p-[1.5px] shadow-sm"
      style={{ background: meta.ringGradient }}
      aria-hidden
    >
      <span
        className={cn(
          'flex h-full w-full items-center justify-center rounded-full',
          isDark ? 'bg-[#121722]' : 'bg-white'
        )}
      >
        {isDark ? (
          <Moon className="h-2.5 w-2.5" style={{ color: meta.iconColor }} strokeWidth={2.3} />
        ) : (
          <Sun className="h-2.5 w-2.5" style={{ color: meta.iconColor }} strokeWidth={2.4} />
        )}
      </span>
    </span>
  )
}

/**
 * Raycast 风格材质流派缩略图 (液态玻璃 / 柔光磨砂水晶 / 极简纯色工程)
 */
export function MaterialArtwork({
  style,
  active,
}: {
  style: VisualStylePref
  active: boolean
}) {
  if (style === 'liquidGlass') {
    return (
      <div
        className={cn(
          'relative aspect-[16/10] w-full overflow-hidden rounded-[10px] p-2.5 transition-all duration-200',
          active
            ? 'ring-2 ring-accent shadow-[0_8px_22px_-8px_var(--c-accent-glow)]'
            : 'ring-1 ring-black/10 group-hover:ring-black/20 dark:ring-white/10 dark:group-hover:ring-white/22'
        )}
        style={{
          background:
            'radial-gradient(110% 95% at 15% 10%, #6366F1 0%, transparent 58%), radial-gradient(95% 95% at 88% 18%, #1E40AF 0%, transparent 62%), radial-gradient(100% 90% at 65% 95%, #3B82F6 0%, #0F172A 85%)',
        }}
      >
        <div className="pointer-events-none absolute -left-3 top-2 h-12 w-20 rotate-[-14deg] rounded-full bg-white/25 blur-xl" />
        <div className="relative flex h-full w-full flex-col justify-between rounded-[7px] border border-white/25 bg-[#0D1322]/65 p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_18px_rgba(0,0,0,0.38)] backdrop-blur-md">
          <div className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-white/45" />
            <span className="h-1.5 w-1.5 rounded-full bg-white/30" />
            <span className="ml-auto h-2 w-8 rounded-full bg-white/18" />
          </div>
          <div className="flex items-end justify-between gap-1.5">
            <span className="h-2.5 w-10 rounded-[4px] bg-white/14" />
            <span className="h-2.5 w-6 rounded-full bg-[#6D6AFF]/85 shadow-[0_0_8px_rgba(109,106,255,0.75)]" />
          </div>
        </div>
      </div>
    )
  }

  if (style === 'frostedCrystal') {
    return (
      <div
        className={cn(
          'relative aspect-[16/10] w-full overflow-hidden rounded-[10px] p-2.5 transition-all duration-200',
          active
            ? 'ring-2 ring-accent shadow-[0_8px_22px_-8px_rgba(0,0,0,0.45)]'
            : 'ring-1 ring-black/10 group-hover:ring-black/20 dark:ring-white/10 dark:group-hover:ring-white/22'
        )}
        style={{
          background:
            'radial-gradient(95% 80% at 25% 15%, #757C88 0%, transparent 60%), radial-gradient(85% 90% at 82% 85%, #565C66 0%, transparent 62%), linear-gradient(145deg, #2D323A 0%, #1C1F24 55%, #373C45 100%)',
        }}
      >
        <div className="pointer-events-none absolute inset-x-2 top-3 h-7 rotate-[-8deg] rounded-full bg-white/15 blur-lg" />
        <div className="relative flex h-full w-full items-center justify-center">
          <div className="flex h-6 w-[82%] items-center gap-1.5 rounded-[7px] border border-white/18 bg-[#181B20]/78 px-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_6px_14px_rgba(0,0,0,0.36)] backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-white/45" />
            <span className="h-1.5 flex-1 rounded-full bg-white/20" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'relative aspect-[16/10] w-full overflow-hidden rounded-[10px] bg-[#121418] p-2.5 transition-all duration-200',
        active
          ? 'ring-2 ring-accent shadow-[0_8px_22px_-8px_rgba(0,0,0,0.45)]'
          : 'ring-1 ring-black/10 group-hover:ring-black/20 dark:ring-white/10 dark:group-hover:ring-white/22'
      )}
    >
      <div className="flex h-full w-full flex-col justify-between rounded-[6px] border border-white/12 bg-[#191C22] p-2">
        <div className="flex items-center gap-1 border-b border-white/8 pb-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
          <span className="h-1.5 w-1.5 rounded-full bg-zinc-600" />
          <span className="ml-1.5 h-1.5 w-10 rounded-sm bg-white/25" />
        </div>
        <div className="grid grid-cols-3 gap-1">
          <span className="h-4 rounded-[3px] border border-white/8 bg-white/5" />
          <span className="col-span-2 h-4 rounded-[3px] border border-white/8 bg-white/8" />
        </div>
      </div>
    </div>
  )
}

const POP_TEXT = {
  zh: {
    title: '外观工作室',
    reset: '重置',
    resetDone: '已恢复默认外观主题',
    modeSystem: '跟随系统',
    modeLight: '浅色',
    modeDark: '深色',
    themesLabel: '主题风格',
    darkBadge: '深色',
    lightBadge: '浅色',
    accentLabel: '强调色',
    materialLabel: '材质流派',
    matLiquid: '液态玻璃',
    matFrosted: '磨砂水晶',
    matCrisp: '极简纯色',
    densityLabel: '空间密度',
    denComfort: '舒展',
    denCompact: '紧凑',
    openFull: '打开完整外观工作室',
  },
  en: {
    title: 'Appearance Studio',
    reset: 'Reset',
    resetDone: 'Appearance reset to defaults',
    modeSystem: 'Auto',
    modeLight: 'Light',
    modeDark: 'Dark',
    themesLabel: 'Color Themes',
    darkBadge: 'Dark',
    lightBadge: 'Light',
    accentLabel: 'Accent Color',
    materialLabel: 'Material Style',
    matLiquid: 'Liquid Glass',
    matFrosted: 'Frosted',
    matCrisp: 'Crisp Solid',
    densityLabel: 'Density',
    denComfort: 'Comfort',
    denCompact: 'Compact',
    openFull: 'Open Full Appearance Studio',
  },
} as const

export function AppearancePopover({
  lang,
  onOpenFullStudio,
  triggerClassName,
}: {
  lang: Lang
  onOpenFullStudio?: () => void
  triggerClassName?: string
}) {
  const [open, setOpen] = useState(false)
  const { mode, isDark, setMode, applyColorTheme } = useTheme()
  const prefs = useUiPreferences()
  const tt = POP_TEXT[lang]

  const effectiveTheme = resolveEffectiveColorTheme(prefs, isDark)

  const modes: Array<{ id: ThemeMode; label: string; Icon: typeof Sun }> = [
    { id: 'system', label: tt.modeSystem, Icon: Monitor },
    { id: 'light', label: tt.modeLight, Icon: Sun },
    { id: 'dark', label: tt.modeDark, Icon: Moon },
  ]

  const materials: Array<{ id: VisualStylePref; label: string }> = [
    { id: 'liquidGlass', label: tt.matLiquid },
    { id: 'frostedCrystal', label: tt.matFrosted },
    { id: 'crispStudio', label: tt.matCrisp },
  ]

  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          title={tt.title}
          aria-label={tt.title}
          className={cn(
            'inline-flex h-7 w-7 items-center justify-center rounded-full text-fg-2 transition-colors hover:bg-surface-3/80 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 cursor-pointer',
            open && 'bg-accent-soft text-accent',
            triggerClassName
          )}
        >
          <Palette className="h-3.5 w-3.5" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-[70] outline-none"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 520, damping: 34, mass: 0.75 }}
            className="rc-frosted-popover w-[332px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-[20px] p-3.5"
          >
            {/* 头部 */}
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="rc-squircle bg-gradient-to-b from-[#7C7AFF] to-[#4F46E5]">
                  <Palette className="h-3 w-3 text-white" />
                </span>
                <span className="text-[13px] font-semibold tracking-tight text-fg">
                  {tt.title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetUiPreferences()
                  setMode(DEFAULT_THEME_MODE)
                  toast.success(tt.resetDone)
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium text-fg-3 transition-colors hover:bg-surface-3/70 hover:text-fg cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{tt.reset}</span>
              </button>
            </div>

            {/* 明暗模式切换 */}
            <div className="seg-track mb-3 grid w-full grid-cols-3">
              {modes.map(({ id, label, Icon }) => {
                const active = mode === id
                return (
                  <button
                    key={id}
                    type="button"
                    data-active={active}
                    onClick={() => setMode(id)}
                    className="seg-item w-full"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                )
              })}
            </div>

            {/* 主题色卡网格：只列出当前明暗模式下的主题 */}
            <div className="mb-3">
              <div className="mb-1.5 flex items-center justify-between px-0.5">
                <span className="text-[11.5px] font-medium text-fg-2">{tt.themesLabel}</span>
                <span className="text-[10.5px] text-fg-3">
                  {isDark ? tt.darkBadge : tt.lightBadge}
                </span>
              </div>
              <div className="-mx-1 grid max-h-[212px] grid-cols-3 gap-1.5 overflow-y-auto px-1 py-0.5">
                {GRADIENT_THEMES.filter((item) => item.mode === (isDark ? 'dark' : 'light')).map((item) => {
                  const active = effectiveTheme === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => applyColorTheme(item.id)}
                      className={cn(
                        'group flex items-center gap-1.5 rounded-[10px] border px-2 py-1.5 text-left transition-all cursor-pointer',
                        active
                          ? 'border-accent/70 bg-accent-soft shadow-sm'
                          : 'border-line bg-surface/55 hover:border-line-strong hover:bg-surface-2'
                      )}
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-[5px] ring-1 ring-black/10 dark:ring-white/15"
                        style={{ background: item.swatchGradient }}
                      />
                      <span
                        className={cn(
                          'truncate text-[11px] font-medium',
                          active ? 'text-fg font-semibold' : 'text-fg-2 group-hover:text-fg'
                        )}
                      >
                        {item.shortName[lang]}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 强调色宝石 */}
            <div className="mb-3">
              <div className="mb-1.5 flex items-center justify-between px-0.5">
                <span className="text-[11.5px] font-medium text-fg-2">{tt.accentLabel}</span>
                <span className="text-[11px] text-fg-3">
                  {ACCENT_SWATCHES.find((s) => s.id === prefs.accentColor)?.name[lang]}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-y-2 px-0.5 py-0.5">
                {ACCENT_SWATCHES.map((sw) => {
                  const active = prefs.accentColor === sw.id
                  return (
                    <button
                      key={sw.id}
                      type="button"
                      title={sw.name[lang]}
                      aria-label={sw.name[lang]}
                      onClick={() => updateUiPreferences({ accentColor: sw.id })}
                      className={cn(
                        'relative flex h-6 w-6 items-center justify-center rounded-full shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_1px_3px_rgba(0,0,0,0.28)] transition-transform duration-150 hover:scale-110 cursor-pointer',
                        sw.bgClass,
                        active && `scale-110 ring-2 ring-offset-2 ring-offset-canvas ${sw.ringClass}`
                      )}
                    >
                      {active && <Check className="h-3 w-3 text-white drop-shadow" strokeWidth={2.6} />}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 视觉材质 */}
            <div className="mb-3">
              <div className="mb-1.5 px-0.5 text-[11.5px] font-medium text-fg-2">
                {tt.materialLabel}
              </div>
              <div className="seg-track grid w-full grid-cols-3">
                {materials.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-active={prefs.visualStyle === m.id}
                    onClick={() => updateUiPreferences({ visualStyle: m.id })}
                    className="seg-item w-full text-[11.5px]"
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 密度 */}
            <div>
              <div className="mb-1 px-0.5 text-[11px] font-medium text-fg-3">{tt.densityLabel}</div>
              <div className="seg-track grid w-full grid-cols-2">
                {(['comfortable', 'compact'] as UiDensityPref[]).map((den) => (
                  <button
                    key={den}
                    type="button"
                    data-active={prefs.uiDensity === den}
                    onClick={() => updateUiPreferences({ uiDensity: den })}
                    className="seg-item w-full px-1.5 text-[11px]"
                  >
                    {den === 'comfortable' ? tt.denComfort : tt.denCompact}
                  </button>
                ))}
              </div>
            </div>

            {onOpenFullStudio && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  onOpenFullStudio()
                }}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-surface/65 py-2 text-[12px] font-medium text-accent-ink transition-colors hover:border-accent/35 hover:bg-accent-soft cursor-pointer"
              >
                <span>{tt.openFull}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </motion.div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
