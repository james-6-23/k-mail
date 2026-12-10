import { useSyncExternalStore } from 'react'

export type VisualStylePref = 'liquidGlass' | 'frostedCrystal' | 'crispStudio'

export type DarkColorThemeId =
  | 'midnight'
  | 'sky'
  | 'raycastDark'
  | 'sunset'
  | 'aurora'
  | 'crimson'
  | 'oledPitch'

export type LightColorThemeId =
  | 'skyLight'
  | 'raycastLight'
  | 'dawn'
  | 'mintLight'
  | 'lavenderLight'

export type ColorThemePref = DarkColorThemeId | LightColorThemeId

export type AccentColorPref =
  | 'indigo'
  | 'appleBlue'
  | 'violet'
  | 'emerald'
  | 'cyan'
  | 'amber'
  | 'rose'
  | 'graphite'

export type GlassIntensityPref = 'airy' | 'balanced' | 'deep'
export type NavLayoutPref = 'topCapsules' | 'floatingSidebar'
export type MailLayoutPref = 'split' | 'stacked' | 'list'
export type UiDensityPref = 'comfortable' | 'compact'
export type FontScalePref = 'small' | 'default' | 'large'
export type ReaderThemePref = 'auto' | 'lightPaper'

export interface GradientThemeMeta {
  id: ColorThemePref
  mode: 'dark' | 'light'
  name: { zh: string; en: string }
  shortName: { zh: string; en: string }
  ringGradient: string
  swatchGradient: string
  iconColor: string
  metaThemeColor: string
}

export const GRADIENT_THEMES: readonly GradientThemeMeta[] = [
  {
    id: 'midnight',
    mode: 'dark',
    name: { zh: 'Midnight · 星夜极紫', en: 'Midnight Nebula' },
    shortName: { zh: '星夜极紫', en: 'Midnight' },
    ringGradient: 'linear-gradient(135deg, #C084FC 0%, #6366F1 100%)',
    swatchGradient: 'radial-gradient(90% 90% at 15% 15%, #8B5CF6 0%, #241D4E 58%, #111322 100%)',
    iconColor: '#C4B5FD',
    metaThemeColor: '#131426',
  },
  {
    id: 'sky',
    mode: 'dark',
    name: { zh: 'Sky · 苍穹海蓝', en: 'Sky Ocean' },
    shortName: { zh: '苍穹海蓝', en: 'Sky' },
    ringGradient: 'linear-gradient(135deg, #60A5FA 0%, #2563EB 100%)',
    swatchGradient: 'radial-gradient(90% 90% at 15% 15%, #3B82F6 0%, #162844 58%, #0E1624 100%)',
    iconColor: '#93C5FD',
    metaThemeColor: '#0e1b2e',
  },
  {
    id: 'raycastDark',
    mode: 'dark',
    name: { zh: 'Raycast · 经典炭黑', en: 'Raycast Charcoal' },
    shortName: { zh: '经典炭黑', en: 'Charcoal' },
    ringGradient: 'linear-gradient(135deg, #9CA3AF 0%, #4B5563 100%)',
    swatchGradient: 'linear-gradient(135deg, #242932 0%, #15181E 100%)',
    iconColor: '#E5E7EB',
    metaThemeColor: '#16191f',
  },
  {
    id: 'aurora',
    mode: 'dark',
    name: { zh: 'Aurora · 极光森屿', en: 'Aurora Borealis' },
    shortName: { zh: '极光森屿', en: 'Aurora' },
    ringGradient: 'linear-gradient(135deg, #34D399 0%, #38BDF8 100%)',
    swatchGradient: 'radial-gradient(90% 90% at 15% 15%, #14B8A6 0%, #123840 58%, #0E1721 100%)',
    iconColor: '#5EEAD4',
    metaThemeColor: '#0e2226',
  },
  {
    id: 'sunset',
    mode: 'dark',
    name: { zh: 'Sunset · 落日暮光', en: 'Sunset Twilight' },
    shortName: { zh: '落日暮光', en: 'Sunset' },
    ringGradient: 'linear-gradient(135deg, #FBBF24 0%, #F43F5E 100%)',
    swatchGradient: 'radial-gradient(90% 90% at 15% 15%, #FB7185 0%, #4A1D3B 55%, #171520 100%)',
    iconColor: '#FDBA74',
    metaThemeColor: '#231622',
  },
  {
    id: 'crimson',
    mode: 'dark',
    name: { zh: 'Crimson · 绯红曜石', en: 'Crimson Velvet' },
    shortName: { zh: '绯红曜石', en: 'Crimson' },
    ringGradient: 'linear-gradient(135deg, #FB7185 0%, #BE123C 100%)',
    swatchGradient: 'radial-gradient(90% 90% at 15% 15%, #F43F5E 0%, #451427 58%, #15131B 100%)',
    iconColor: '#FDA4AF',
    metaThemeColor: '#22131c',
  },
  {
    id: 'oledPitch',
    mode: 'dark',
    name: { zh: 'OLED · 极夜纯黑', en: 'OLED Pitch Black' },
    shortName: { zh: '极夜纯黑', en: 'OLED Black' },
    ringGradient: 'linear-gradient(135deg, #71717A 0%, #18181B 100%)',
    swatchGradient: 'radial-gradient(95% 95% at 20% 20%, #1E2028 0%, #090A0D 62%, #000000 100%)',
    iconColor: '#D4D4D8',
    metaThemeColor: '#050608',
  },
  {
    id: 'skyLight',
    mode: 'light',
    name: { zh: 'Sky Light · 晴空冰蓝', en: 'Sky Morning' },
    shortName: { zh: '晴空冰蓝', en: 'Sky Light' },
    ringGradient: 'linear-gradient(135deg, #38BDF8 0%, #6366F1 100%)',
    swatchGradient: 'radial-gradient(90% 90% at 15% 15%, #BAE6FD 0%, #E0ECFF 58%, #F8FAFC 100%)',
    iconColor: '#0284C7',
    metaThemeColor: '#e8f2ff',
  },
  {
    id: 'raycastLight',
    mode: 'light',
    name: { zh: 'Raycast · 纯净日光', en: 'Raycast Alabaster' },
    shortName: { zh: '纯净日光', en: 'Alabaster' },
    ringGradient: 'linear-gradient(135deg, #CBD5E1 0%, #94A3B8 100%)',
    swatchGradient: 'linear-gradient(135deg, #FFFFFF 0%, #E6ECF5 100%)',
    iconColor: '#334155',
    metaThemeColor: '#f3f5f9',
  },
  {
    id: 'dawn',
    mode: 'light',
    name: { zh: 'Dawn · 晨曦桃粉', en: 'Sunrise Dawn' },
    shortName: { zh: '晨曦桃粉', en: 'Dawn' },
    ringGradient: 'linear-gradient(135deg, #FB923C 0%, #F472B6 100%)',
    swatchGradient: 'radial-gradient(90% 90% at 15% 15%, #FED7AA 0%, #FCE7F3 58%, #FFFBF7 100%)',
    iconColor: '#EA580C',
    metaThemeColor: '#fceee8',
  },
  {
    id: 'mintLight',
    mode: 'light',
    name: { zh: 'Mint · 薄荷青雾', en: 'Mint Mist' },
    shortName: { zh: '薄荷青雾', en: 'Mint' },
    ringGradient: 'linear-gradient(135deg, #2DD4BF 0%, #38BDF8 100%)',
    swatchGradient: 'radial-gradient(90% 90% at 15% 15%, #A7F3D0 0%, #E0F7F4 58%, #F7FCFB 100%)',
    iconColor: '#0D9488',
    metaThemeColor: '#e6f7f1',
  },
  {
    id: 'lavenderLight',
    mode: 'light',
    name: { zh: 'Lavender · 暮云紫雾', en: 'Lavender Silk' },
    shortName: { zh: '暮云紫雾', en: 'Lavender' },
    ringGradient: 'linear-gradient(135deg, #A78BFA 0%, #EC4899 100%)',
    swatchGradient: 'radial-gradient(90% 90% at 15% 15%, #DDD6FE 0%, #F3E8FF 58%, #FAF8FF 100%)',
    iconColor: '#7C3AED',
    metaThemeColor: '#efeafd',
  },
]

export const COLOR_THEME_MODE: Record<ColorThemePref, 'dark' | 'light'> = {
  midnight: 'dark',
  sky: 'dark',
  raycastDark: 'dark',
  aurora: 'dark',
  sunset: 'dark',
  crimson: 'dark',
  oledPitch: 'dark',
  skyLight: 'light',
  raycastLight: 'light',
  dawn: 'light',
  mintLight: 'light',
  lavenderLight: 'light',
}

export interface AccentSwatchMeta {
  id: AccentColorPref
  name: { zh: string; en: string }
  bgClass: string
  ringClass: string
  lightHex: string
  darkHex: string
  secondaryHex: string
}

export const ACCENT_SWATCHES: readonly AccentSwatchMeta[] = [
  {
    id: 'indigo',
    name: { zh: '星光靛紫', en: 'Starlight Indigo' },
    bgClass: 'bg-gradient-to-b from-[#7C7AFF] to-[#5856D6]',
    ringClass: 'ring-[#6E6CE8]/45',
    lightHex: '#4f46e5',
    darkHex: '#7c7aff',
    secondaryHex: '#38bdf8',
  },
  {
    id: 'appleBlue',
    name: { zh: '经典天蓝', en: 'Classic Blue' },
    bgClass: 'bg-gradient-to-b from-[#3B9EFF] to-[#007AFF]',
    ringClass: 'ring-[#3B9EFF]/45',
    lightHex: '#2563eb',
    darkHex: '#4d94ff',
    secondaryHex: '#38bdf8',
  },
  {
    id: 'violet',
    name: { zh: '极光魅紫', en: 'Aurora Violet' },
    bgClass: 'bg-gradient-to-b from-[#C96DF8] to-[#9333EA]',
    ringClass: 'ring-[#AF52DE]/45',
    lightHex: '#9333ea',
    darkHex: '#c084fc',
    secondaryHex: '#818cf8',
  },
  {
    id: 'emerald',
    name: { zh: '翡翠青绿', en: 'Emerald Green' },
    bgClass: 'bg-gradient-to-b from-[#34D399] to-[#059669]',
    ringClass: 'ring-[#10B981]/45',
    lightHex: '#059669',
    darkHex: '#34d399',
    secondaryHex: '#38bdf8',
  },
  {
    id: 'cyan',
    name: { zh: '冰川青蓝', en: 'Glacier Cyan' },
    bgClass: 'bg-gradient-to-b from-[#22D3EE] to-[#0284C7]',
    ringClass: 'ring-[#06B6D4]/45',
    lightHex: '#0891b2',
    darkHex: '#22d3ee',
    secondaryHex: '#818cf8',
  },
  {
    id: 'amber',
    name: { zh: '落日琥珀', en: 'Sunset Amber' },
    bgClass: 'bg-gradient-to-b from-[#FBBF24] to-[#D97706]',
    ringClass: 'ring-[#F59E0B]/45',
    lightHex: '#d97706',
    darkHex: '#fbbf24',
    secondaryHex: '#fb7185',
  },
  {
    id: 'rose',
    name: { zh: '胭脂绯红', en: 'Crimson Rose' },
    bgClass: 'bg-gradient-to-b from-[#FB7185] to-[#E11D48]',
    ringClass: 'ring-[#F43F5E]/45',
    lightHex: '#e11d48',
    darkHex: '#fb7185',
    secondaryHex: '#f59e0b',
  },
  {
    id: 'graphite',
    name: { zh: '深空石墨', en: 'Space Graphite' },
    bgClass: 'bg-gradient-to-b from-[#94A3B8] to-[#475569]',
    ringClass: 'ring-[#94A3B8]/45',
    lightHex: '#334155',
    darkHex: '#94a3b8',
    secondaryHex: '#60a5fa',
  },
]

export interface UiPreferences {
  visualStyle: VisualStylePref
  darkColorTheme: DarkColorThemeId
  lightColorTheme: LightColorThemeId
  accentColor: AccentColorPref
  glassIntensity: GlassIntensityPref
  ambientGlow: boolean
  navLayout: NavLayoutPref
  mailLayout: MailLayoutPref
  mailSplitWidth: number
  mailStackedHeight: number
  mailboxRailOpen: boolean
  mailboxRailWidth: number
  uiDensity: UiDensityPref
  fontScale: FontScalePref
  readerTheme: ReaderThemePref
}

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  visualStyle: 'liquidGlass',
  darkColorTheme: 'midnight',
  lightColorTheme: 'skyLight',
  accentColor: 'indigo',
  glassIntensity: 'balanced',
  ambientGlow: true,
  navLayout: 'topCapsules',
  mailLayout: 'split',
  mailSplitWidth: 348,
  mailStackedHeight: 260,
  mailboxRailOpen: true,
  mailboxRailWidth: 248,
  uiDensity: 'comfortable',
  fontScale: 'default',
  readerTheme: 'auto',
}

const STORAGE_KEY = 'kmail_ui_prefs_v1'

const VALID_VISUAL_STYLES = new Set<VisualStylePref>(['liquidGlass', 'frostedCrystal', 'crispStudio'])
const VALID_DARK_THEMES = new Set<DarkColorThemeId>([
  'midnight',
  'sky',
  'raycastDark',
  'aurora',
  'sunset',
  'crimson',
  'oledPitch',
])
const VALID_LIGHT_THEMES = new Set<LightColorThemeId>([
  'skyLight',
  'raycastLight',
  'dawn',
  'mintLight',
  'lavenderLight',
])
const VALID_ACCENTS = new Set<AccentColorPref>([
  'indigo',
  'appleBlue',
  'violet',
  'emerald',
  'cyan',
  'amber',
  'rose',
  'graphite',
])
const VALID_INTENSITIES = new Set<GlassIntensityPref>(['airy', 'balanced', 'deep'])
const VALID_NAV_LAYOUTS = new Set<NavLayoutPref>(['topCapsules', 'floatingSidebar'])
const VALID_MAIL_LAYOUTS = new Set<MailLayoutPref>(['split', 'stacked', 'list'])
const VALID_DENSITIES = new Set<UiDensityPref>(['comfortable', 'compact'])
const VALID_FONT_SCALES = new Set<FontScalePref>(['small', 'default', 'large'])
const VALID_READER_THEMES = new Set<ReaderThemePref>(['auto', 'lightPaper'])

function normalizePreferences(raw: unknown): UiPreferences {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_UI_PREFERENCES }
  const obj = raw as Record<string, unknown>
  const splitWidth =
    typeof obj.mailSplitWidth === 'number' && Number.isFinite(obj.mailSplitWidth)
      ? Math.max(260, Math.min(520, Math.round(obj.mailSplitWidth)))
      : DEFAULT_UI_PREFERENCES.mailSplitWidth
  const stackedHeight =
    typeof obj.mailStackedHeight === 'number' && Number.isFinite(obj.mailStackedHeight)
      ? Math.max(170, Math.min(440, Math.round(obj.mailStackedHeight)))
      : DEFAULT_UI_PREFERENCES.mailStackedHeight
  const railWidth =
    typeof obj.mailboxRailWidth === 'number' && Number.isFinite(obj.mailboxRailWidth)
      ? Math.max(208, Math.min(340, Math.round(obj.mailboxRailWidth)))
      : DEFAULT_UI_PREFERENCES.mailboxRailWidth

  return {
    visualStyle: VALID_VISUAL_STYLES.has(obj.visualStyle as VisualStylePref)
      ? (obj.visualStyle as VisualStylePref)
      : DEFAULT_UI_PREFERENCES.visualStyle,
    darkColorTheme: VALID_DARK_THEMES.has(obj.darkColorTheme as DarkColorThemeId)
      ? (obj.darkColorTheme as DarkColorThemeId)
      : DEFAULT_UI_PREFERENCES.darkColorTheme,
    lightColorTheme: VALID_LIGHT_THEMES.has(obj.lightColorTheme as LightColorThemeId)
      ? (obj.lightColorTheme as LightColorThemeId)
      : DEFAULT_UI_PREFERENCES.lightColorTheme,
    accentColor: VALID_ACCENTS.has(obj.accentColor as AccentColorPref)
      ? (obj.accentColor as AccentColorPref)
      : DEFAULT_UI_PREFERENCES.accentColor,
    glassIntensity: VALID_INTENSITIES.has(obj.glassIntensity as GlassIntensityPref)
      ? (obj.glassIntensity as GlassIntensityPref)
      : DEFAULT_UI_PREFERENCES.glassIntensity,
    ambientGlow:
      typeof obj.ambientGlow === 'boolean' ? obj.ambientGlow : DEFAULT_UI_PREFERENCES.ambientGlow,
    navLayout: VALID_NAV_LAYOUTS.has(obj.navLayout as NavLayoutPref)
      ? (obj.navLayout as NavLayoutPref)
      : DEFAULT_UI_PREFERENCES.navLayout,
    mailLayout: VALID_MAIL_LAYOUTS.has(obj.mailLayout as MailLayoutPref)
      ? (obj.mailLayout as MailLayoutPref)
      : DEFAULT_UI_PREFERENCES.mailLayout,
    mailSplitWidth: splitWidth,
    mailStackedHeight: stackedHeight,
    mailboxRailOpen:
      typeof obj.mailboxRailOpen === 'boolean'
        ? obj.mailboxRailOpen
        : DEFAULT_UI_PREFERENCES.mailboxRailOpen,
    mailboxRailWidth: railWidth,
    uiDensity: VALID_DENSITIES.has(obj.uiDensity as UiDensityPref)
      ? (obj.uiDensity as UiDensityPref)
      : DEFAULT_UI_PREFERENCES.uiDensity,
    fontScale: VALID_FONT_SCALES.has(obj.fontScale as FontScalePref)
      ? (obj.fontScale as FontScalePref)
      : DEFAULT_UI_PREFERENCES.fontScale,
    readerTheme: VALID_READER_THEMES.has(obj.readerTheme as ReaderThemePref)
      ? (obj.readerTheme as ReaderThemePref)
      : DEFAULT_UI_PREFERENCES.readerTheme,
  }
}

function readStoredPreferences(): UiPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_UI_PREFERENCES }
    return normalizePreferences(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_UI_PREFERENCES }
  }
}

let currentPrefs: UiPreferences = readStoredPreferences()
const listeners = new Set<() => void>()

export function resolveEffectiveColorTheme(
  prefs: UiPreferences,
  isDark: boolean
): ColorThemePref {
  return isDark ? prefs.darkColorTheme : prefs.lightColorTheme
}

export function applyAppearanceAttributes(prefs: UiPreferences = currentPrefs): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const isDark = root.classList.contains('dark')
  const effectiveTheme = resolveEffectiveColorTheme(prefs, isDark)
  root.dataset.style = prefs.visualStyle
  root.dataset.colorTheme = effectiveTheme
  root.dataset.accent = prefs.accentColor
  root.dataset.glassIntensity = prefs.glassIntensity
  root.dataset.ambient = String(prefs.ambientGlow)
  root.dataset.navLayout = prefs.navLayout
  root.dataset.density = prefs.uiDensity
  root.dataset.fontScale = prefs.fontScale
  root.style.colorScheme = isDark ? 'dark' : 'light'

  const meta = GRADIENT_THEMES.find((t) => t.id === effectiveTheme)
  if (meta) {
    document.getElementById('theme-color-meta')?.setAttribute('content', meta.metaThemeColor)
  }
}

if (typeof document !== 'undefined') {
  applyAppearanceAttributes(currentPrefs)
}

function notify() {
  applyAppearanceAttributes(currentPrefs)
  for (const listener of listeners) listener()
}

export function getUiPreferences(): UiPreferences {
  return currentPrefs
}

export function updateUiPreferences(patch: Partial<UiPreferences>): void {
  currentPrefs = normalizePreferences({ ...currentPrefs, ...patch })
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentPrefs))
  } catch {
    /* private mode */
  }
  notify()
}

export function selectColorTheme(themeId: ColorThemePref): 'dark' | 'light' {
  const mode = COLOR_THEME_MODE[themeId]
  if (mode === 'dark') {
    updateUiPreferences({ darkColorTheme: themeId as DarkColorThemeId })
  } else {
    updateUiPreferences({ lightColorTheme: themeId as LightColorThemeId })
  }
  return mode
}

export function resetUiPreferences(): void {
  currentPrefs = { ...DEFAULT_UI_PREFERENCES }
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* private mode */
  }
  notify()
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return
    currentPrefs = readStoredPreferences()
    notify()
  })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useUiPreferences(): UiPreferences {
  return useSyncExternalStore(subscribe, getUiPreferences, getUiPreferences)
}
