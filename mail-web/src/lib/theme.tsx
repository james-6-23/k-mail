import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  applyAppearanceAttributes,
  selectColorTheme,
  type ColorThemePref,
} from '@/lib/preferences'

export type ThemeMode = 'dark' | 'light' | 'system'

/** 首次访问（本地没有保存过偏好）时的明暗模式；配合默认浅色主题「纯净日光」 */
export const DEFAULT_THEME_MODE: ThemeMode = 'light'

interface ThemeContextValue {
  mode: ThemeMode
  isDark: boolean
  setMode: (mode: ThemeMode) => void
  toggleQuick: () => void
  applyColorTheme: (themeId: ColorThemePref) => void
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: DEFAULT_THEME_MODE,
  isDark: false,
  setMode: () => {},
  toggleQuick: () => {},
  applyColorTheme: () => {},
})

function resolveDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true
  if (mode === 'light') return false
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function ThemeProvider({
  children,
  forced,
}: {
  children: React.ReactNode
  /** 强制使用某个明暗模式且不写入本地存储（用于登录页预览） */
  forced?: 'light' | 'dark'
}) {
  const [mode, setModeState] = useState<ThemeMode>(() => {
    if (forced) return forced
    try {
      const saved = localStorage.getItem('kmail_theme')
      if (saved === 'dark' || saved === 'light' || saved === 'system') return saved
    } catch {
      /* ignore */
    }
    return DEFAULT_THEME_MODE
  })

  const [isDark, setIsDark] = useState<boolean>(() => resolveDark(mode))

  useEffect(() => {
    const apply = (nextMode: ThemeMode) => {
      const dark = resolveDark(nextMode)
      setIsDark(dark)
      document.documentElement.classList.toggle('dark', dark)
      applyAppearanceAttributes()
    }

    apply(mode)
    if (!forced) {
      try {
        localStorage.setItem('kmail_theme', mode)
      } catch {
        /* ignore */
      }
    }

    if (mode !== 'system' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const listener = () => apply('system')
    mq.addEventListener?.('change', listener)
    return () => mq.removeEventListener?.('change', listener)
  }, [mode, forced])

  useEffect(() => {
    if (forced) setModeState(forced)
  }, [forced])

  useEffect(() => {
    if (forced) return
    const onStorage = (e: StorageEvent) => {
      if (e.key !== 'kmail_theme') return
      const next = e.newValue
      if (next === 'dark' || next === 'light' || next === 'system') {
        setModeState(next)
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [forced])

  const setMode = useCallback((next: ThemeMode) => setModeState(next), [])

  const toggleQuick = useCallback(() => {
    setModeState((prev) => (resolveDark(prev) ? 'light' : 'dark'))
  }, [])

  const applyColorTheme = useCallback((themeId: ColorThemePref) => {
    const targetMode = selectColorTheme(themeId)
    setModeState((prev) => {
      // 若当前处于 system 且系统明暗恰好与所选主题一致，保持 system；否则切换到对应明暗模式以立即预览
      if (prev === 'system' && resolveDark('system') === (targetMode === 'dark')) {
        document.documentElement.classList.toggle('dark', targetMode === 'dark')
        applyAppearanceAttributes()
        return 'system'
      }
      return targetMode
    })
  }, [])

  return (
    <ThemeContext.Provider value={{ mode, isDark, setMode, toggleQuick, applyColorTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
