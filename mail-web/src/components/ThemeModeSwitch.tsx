import { Monitor, Moon, Sun } from 'lucide-react'
import type { Lang } from '@/lib/i18n'
import { useTheme, type ThemeMode } from '@/lib/theme'
import { cn } from '@/lib/utils'

const LABELS: Record<Lang, Record<ThemeMode, string> & { next: string }> = {
  zh: { light: '浅色', dark: '深色', system: '跟随系统', next: '点击切换为' },
  en: { light: 'Light', dark: 'Dark', system: 'System', next: 'Click for' },
}

const ICONS: Record<ThemeMode, typeof Sun> = { light: Sun, dark: Moon, system: Monitor }

// 点击依次切换：浅色 → 深色 → 跟随系统 → 浅色
const NEXT: Record<ThemeMode, ThemeMode> = { light: 'dark', dark: 'system', system: 'light' }

/** 明暗模式切换按钮：图标显示当前模式，点击切到下一个 */
export function ThemeModeSwitch({ lang, size = 'sm', className }: { lang: Lang; size?: 'sm' | 'md'; className?: string }) {
  const { mode, setMode } = useTheme()
  const labels = LABELS[lang] || LABELS.zh
  const Icon = ICONS[mode]
  const next = NEXT[mode]
  const title = `${labels[mode]} · ${labels.next}${lang === 'zh' ? '' : ' '}${labels[next]}`
  return (
    <button
      type="button"
      onClick={() => setMode(next)}
      title={title}
      aria-label={title}
      className={cn(
        'inline-flex items-center justify-center rounded-full text-fg-2 transition-colors hover:bg-surface-3/80 hover:text-fg cursor-pointer',
        size === 'sm' ? 'h-6.5 w-6.5' : 'h-9 w-9',
        className
      )}
    >
      <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
    </button>
  )
}
