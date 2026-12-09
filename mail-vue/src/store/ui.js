import { defineStore } from 'pinia'

let mediaQueryList = null
let mediaListener = null

function resolveIsDark(mode) {
    if (mode === 'dark') return true
    if (mode === 'light') return false
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

function syncDocumentTheme(isDark) {
    const root = document.documentElement
    root.classList.toggle('dark', isDark)
    const isMobile = !window.matchMedia?.("(pointer: fine) and (hover: hover)").matches
    document.getElementById('theme-color-meta')?.setAttribute(
        'content',
        isDark ? (isMobile ? '#111318' : '#0b0d11') : (isMobile ? '#191A23' : '#F8FAFC')
    )
}

export const useUiStore = defineStore('ui', {
    state: () => ({
        asideShow: window.innerWidth > 1024,
        accountShow: false,
        backgroundLoading: true,
        changeNotice: 0,
        writerRef: null,
        changePreview: 0,
        previewData: {},
        key: 0,
        dark: false,
        themeMode: 'system',
        asideCount: {
            email: 0,
            send: 0,
            sysEmail: 0
        }
    }),
    actions: {
        showNotice() {
            this.changeNotice ++
        },
        previewNotice(data) {
            this.previewData = data
            this.changePreview ++
        },
        applyTheme(mode) {
            const nextMode = ['light', 'dark', 'system'].includes(mode) ? mode : 'system'
            this.themeMode = nextMode
            const isDark = resolveIsDark(nextMode)
            this.dark = isDark
            syncDocumentTheme(isDark)
        },
        toggleThemeQuick() {
            this.applyTheme(this.dark ? 'light' : 'dark')
        },
        initTheme() {
            // 兼容旧持久化状态
            if (!['light', 'dark', 'system'].includes(this.themeMode)) {
                this.themeMode = this.dark ? 'dark' : 'system'
            }
            this.applyTheme(this.themeMode)

            if (typeof window !== 'undefined' && window.matchMedia && !mediaListener) {
                mediaQueryList = window.matchMedia('(prefers-color-scheme: dark)')
                mediaListener = () => {
                    if (this.themeMode === 'system') {
                        const isDark = resolveIsDark('system')
                        this.dark = isDark
                        syncDocumentTheme(isDark)
                    }
                }
                mediaQueryList.addEventListener?.('change', mediaListener)
            }
        }
    },
    persist: {
        pick: ['accountShow', 'dark', 'themeMode'],
    },
})
