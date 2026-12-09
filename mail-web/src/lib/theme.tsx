import React, { createContext, useContext, useEffect, useState } from 'react'

export type ThemeMode = 'dark' | 'light' | 'system'

interface ThemeContextValue {
  mode: ThemeMode
  isDark: boolean
  setMode: (mode: ThemeMode) => void
  toggleQuick: () => void
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'light',
  isDark: false,
  setMode: () => {},
  toggleQuick: () => {},
})

function resolveDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true
  if (mode === 'light') return false
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('kmail_theme')
    if (saved === 'dark' || saved === 'light' || saved === 'system') return saved
    return 'light'
  })

  const [isDark, setIsDark] = useState<boolean>(() => resolveDark(mode))

  useEffect(() => {
    const apply = (nextMode: ThemeMode) => {
      const dark = resolveDark(nextMode)
      setIsDark(dark)
      document.documentElement.classList.toggle('dark', dark)
      document
        .getElementById('theme-color-meta')
        ?.setAttribute('content', dark ? '#0f1115' : '#f4f6fa')
    }

    apply(mode)
    localStorage.setItem('kmail_theme', mode)

    if (mode !== 'system' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const listener = () => apply('system')
    mq.addEventListener?.('change', listener)
    return () => mq.removeEventListener?.('change', listener)
  }, [mode])

  const setMode = (next: ThemeMode) => setModeState(next)
  const toggleQuick = () => setModeState(isDark ? 'light' : 'dark')

  return (
    <ThemeContext.Provider value={{ mode, isDark, setMode, toggleQuick }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
