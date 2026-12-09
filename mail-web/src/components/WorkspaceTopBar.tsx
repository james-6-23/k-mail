import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  BarChart3,
  Inbox,
  Languages,
  Loader2,
  LogOut,
  Mail,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PenSquare,
  Search,
  Settings,
  Sparkles,
  Sun,
  UserCog,
  X,
} from 'lucide-react'
import type { UserInfo } from '@/lib/api'
import { getText, type Lang } from '@/lib/i18n'
import { useTheme } from '@/lib/theme'
import type { NavLayoutPref } from '@/lib/preferences'
import { cn, getAvatarTone, getInitials } from '@/lib/utils'
import {
  Button,
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownTrigger,
  Kbd,
} from '@/components/ui'
import { AppearancePopover } from '@/components/AppearancePopover'

export type TopNavDest = 'mail' | 'admin' | 'account'

export interface WorkspaceTopBarProps {
  title: string
  user: UserInfo
  lang: Lang
  navLayout: NavLayoutPref
  activeDest: TopNavDest
  hasAdminAccess: boolean
  unreadCount: number
  wsConnected: boolean
  sidebarCollapsed: boolean
  searchQuery: string
  searchInputRef: React.RefObject<HTMLInputElement | null>
  canSendEmail: boolean
  canAddAccount: boolean
  generatingRandom: boolean
  onSelectDest: (dest: TopNavDest) => void
  onToggleSidebar: () => void
  onOpenMobileMenu: () => void
  onSearchChange: (q: string) => void
  onCompose: () => void
  onQuickRandom: () => void
  onChangeLang: (lang: Lang) => void
  onOpenAccountTab: (tab: 'appearance' | 'profile') => void
  onLogout: () => void
}

export function WorkspaceTopBar({
  title,
  user,
  lang,
  navLayout,
  activeDest,
  hasAdminAccess,
  unreadCount,
  wsConnected,
  sidebarCollapsed,
  searchQuery,
  searchInputRef,
  canSendEmail,
  canAddAccount,
  generatingRandom,
  onSelectDest,
  onToggleSidebar,
  onOpenMobileMenu,
  onSearchChange,
  onCompose,
  onQuickRandom,
  onChangeLang,
  onOpenAccountTab,
  onLogout,
}: WorkspaceTopBarProps) {
  const t = useCallback((k: Parameters<typeof getText>[1]) => getText(lang, k), [lang])
  const { isDark, toggleQuick } = useTheme()
  const inTopCapsuleMode = navLayout === 'topCapsules'
  const [searchFocused, setSearchFocused] = useState(false)

  const navItems = [
    { id: 'mail' as TopNavDest, label: t('navMail'), Icon: Inbox, badge: unreadCount },
    ...(hasAdminAccess
      ? [{ id: 'admin' as TopNavDest, label: t('navAdmin'), Icon: BarChart3 }]
      : []),
    { id: 'account' as TopNavDest, label: t('navAppearance'), Icon: Palette },
  ]

  // ModelProbe 同款居中导航胶囊滑动激活指示器测量
  const navRef = useRef<HTMLElement | null>(null)
  const tabRefs = useRef<Partial<Record<TopNavDest, HTMLButtonElement | null>>>({})
  const hasMeasuredRef = useRef(false)
  const [indicator, setIndicator] = useState<{
    left: number
    width: number
    ready: boolean
    animated: boolean
  }>({ left: 0, width: 0, ready: false, animated: false })

  const syncIndicator = useCallback(
    (allowAnimation: boolean) => {
      const activeEl = tabRefs.current[activeDest]
      if (!activeEl) return
      const width = activeEl.offsetWidth
      const left = activeEl.offsetLeft
      if (width <= 0) return
      const animated = allowAnimation && hasMeasuredRef.current
      hasMeasuredRef.current = true
      setIndicator((prev) =>
        prev.left === left &&
        prev.width === width &&
        prev.ready &&
        prev.animated === animated
          ? prev
          : { left, width, ready: true, animated }
      )
    },
    [activeDest]
  )

  useLayoutEffect(() => {
    if (!inTopCapsuleMode) {
      hasMeasuredRef.current = false
      setIndicator({ left: 0, width: 0, ready: false, animated: false })
      return
    }
    syncIndicator(true)
  }, [inTopCapsuleMode, syncIndicator, lang, unreadCount, hasAdminAccess])

  useEffect(() => {
    if (!inTopCapsuleMode || typeof ResizeObserver === 'undefined') return
    const navEl = navRef.current
    if (!navEl) return
    const observer = new ResizeObserver(() => syncIndicator(false))
    observer.observe(navEl)
    for (const item of navItems) {
      const btn = tabRefs.current[item.id]
      if (btn) observer.observe(btn)
    }
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inTopCapsuleMode, syncIndicator, hasAdminAccess])

  return (
    <header
      className={cn(
        'app-topbar h-[52px] shrink-0 select-none px-3 sm:px-4',
        inTopCapsuleMode
          ? 'flex items-center justify-between gap-2 md:grid md:grid-cols-[minmax(auto,1fr)_auto_minmax(auto,1fr)] md:gap-3'
          : 'flex items-center justify-between gap-3'
      )}
    >
      {/* 左侧：品牌 Logo + 实时 WebSocket 状态胶囊 */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          title={t('toggleSidebar')}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-fg-2 transition-colors hover:bg-surface-3/80 hover:text-fg md:hidden cursor-pointer"
        >
          <Menu className="h-4.5 w-4.5" />
        </button>

        {!inTopCapsuleMode && (
          <button
            type="button"
            onClick={onToggleSidebar}
            title={t('toggleSidebar')}
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-fg-2 transition-colors hover:bg-surface-3/80 hover:text-fg md:inline-flex cursor-pointer"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => onSelectDest('mail')}
          className="flex min-w-0 items-center gap-2 text-left cursor-pointer"
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-accent text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_3px_10px_-2px_var(--c-accent-glow)]">
            <Mail className="h-3.5 w-3.5" />
          </div>
          <span className="truncate text-[14px] font-semibold tracking-tight text-fg">
            {title}
          </span>
        </button>

        {/* WebSocket 实时状态微光胶囊 */}
        <span
          className={cn(
            'glass-capsule ml-1 hidden h-6.5 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-medium xl:inline-flex',
            wsConnected ? 'text-emerald-500' : 'text-fg-3'
          )}
        >
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              wsConnected
                ? 'bg-emerald-400 shadow-[0_0_7px_rgba(52,211,153,0.85)]'
                : 'bg-fg-3'
            )}
          />
          <span>{wsConnected ? t('liveConnected') : t('liveConnecting')}</span>
        </span>
      </div>

      {/* 中间：ModelProbe 风格悬浮玻璃导航胶囊（胶囊顶栏模式） 或 搜索框（毛玻璃侧栏模式） */}
      {inTopCapsuleMode ? (
        <nav
          ref={navRef}
          aria-label="Primary"
          className="glass-capsule relative hidden shrink-0 items-center gap-0.5 justify-self-center rounded-full p-[3px] md:inline-flex"
        >
          {indicator.ready && (
            <span
              aria-hidden
              data-animated={indicator.animated ? 'true' : 'false'}
              className="topbar-nav-indicator"
              style={{
                width: `${indicator.width}px`,
                transform: `translate3d(${indicator.left}px, 0, 0)`,
              }}
            />
          )}

          {navItems.map(({ id, label, Icon, badge }) => {
            const active = activeDest === id
            return (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[id] = el
                }}
                type="button"
                aria-current={active ? 'page' : undefined}
                data-active={active}
                onClick={() => onSelectDest(id)}
                className="topbar-nav-item whitespace-nowrap"
              >
                <Icon
                  className={cn(
                    'h-3.5 w-3.5 shrink-0 transition-transform duration-200',
                    active ? 'scale-105 text-accent' : 'text-fg-3'
                  )}
                  strokeWidth={active ? 2.1 : 1.8}
                />
                <span>{label}</span>
                {badge && badge > 0 ? (
                  <span className="rounded-full bg-accent/18 px-1.5 py-px font-mono text-[10px] font-semibold tabular-nums text-accent-ink">
                    {badge > 99 ? '99+' : badge}
                  </span>
                ) : null}
              </button>
            )
          })}
        </nav>
      ) : (
        <div className="relative hidden max-w-[480px] flex-1 md:block">
          <Search
            className={cn(
              'pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors',
              searchFocused ? 'text-accent' : 'text-fg-3'
            )}
          />
          <input
            ref={searchInputRef}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                if (searchQuery) onSearchChange('')
                else searchInputRef.current?.blur()
              }
            }}
            placeholder={t('searchPlaceholder')}
            className="h-8.5 w-full rounded-full border border-line bg-search pl-9.5 pr-10 text-[12.5px] text-fg placeholder:text-fg-3 transition-all focus:border-accent focus:bg-surface focus:ring-3 focus:ring-accent/15 focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-fg-3 hover:bg-surface-3 hover:text-fg cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            !searchFocused && (
              <Kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">/</Kbd>
            )
          )}
        </div>
      )}

      {/* 右侧：主操作胶囊按钮 (ModelProbe +新建验真 同款) + 系统控制玻璃胶囊 + 用户菜单 */}
      <div className="flex shrink-0 items-center justify-end gap-1.5">
        {canSendEmail ? (
          <Button
            variant="primary"
            size="sm"
            onClick={onCompose}
            className="h-8 gap-1.5 px-3 text-[12px]"
          >
            <PenSquare className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t('compose')}</span>
          </Button>
        ) : canAddAccount ? (
          <Button
            variant="primary"
            size="sm"
            disabled={generatingRandom}
            onClick={onQuickRandom}
            className="h-8 gap-1.5 px-3 text-[12px]"
          >
            {generatingRandom ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{t('newMailbox')}</span>
          </Button>
        ) : null}

        {/* 右上角快捷外观 / 语言 / 明暗玻璃胶囊 */}
        <div className="glass-capsule inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full px-1">
          <AppearancePopover
            lang={lang}
            onOpenFullStudio={() => onOpenAccountTab('appearance')}
          />

          <button
            type="button"
            onClick={() => onChangeLang(lang === 'zh' ? 'en' : 'zh')}
            title={t('language')}
            className="hidden h-6.5 items-center gap-1 rounded-full px-2 text-[11px] font-medium text-fg-2 transition-colors hover:bg-surface-3/80 hover:text-fg sm:inline-flex cursor-pointer"
          >
            <Languages className="h-3.5 w-3.5" />
            <span className="font-mono text-[10.5px]">{lang === 'zh' ? '中' : 'EN'}</span>
          </button>

          <button
            type="button"
            onClick={toggleQuick}
            title={t('theme')}
            className="inline-flex h-6.5 w-6.5 items-center justify-center rounded-full text-fg-2 transition-colors hover:bg-surface-3/80 hover:text-fg cursor-pointer"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* 用户头像下拉 */}
        <Dropdown>
          <DropdownTrigger asChild>
            <button
              type="button"
              title={user.email}
              className="rounded-full p-0.5 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 cursor-pointer"
            >
              <span
                className={cn(
                  'flex h-7.5 w-7.5 items-center justify-center rounded-full text-xs font-semibold shadow-sm',
                  getAvatarTone(user.email)
                )}
              >
                {getInitials(user.name, user.email)}
              </span>
            </button>
          </DropdownTrigger>
          <DropdownContent align="end" className="w-[248px]">
            <div className="flex items-center gap-3 px-3 pb-2.5 pt-2">
              <span
                className={cn(
                  'flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                  getAvatarTone(user.email)
                )}
              >
                {getInitials(user.name, user.email)}
              </span>
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold text-fg">
                  {user.name || user.role?.name || t('account')}
                </div>
                <div className="truncate font-mono text-[11px] text-fg-3">{user.email}</div>
              </div>
            </div>
            <DropdownSeparator />
            <DropdownItem onSelect={() => onOpenAccountTab('appearance')}>
              <Palette className="h-4 w-4 text-accent" />
              <span>{t('appearanceQuick')}</span>
            </DropdownItem>
            <DropdownItem onSelect={() => onOpenAccountTab('profile')}>
              <UserCog className="h-4 w-4 text-fg-3" />
              <span>{t('account')}</span>
            </DropdownItem>
            {hasAdminAccess && (
              <DropdownItem onSelect={() => onSelectDest('admin')}>
                <Settings className="h-4 w-4 text-fg-3" />
                <span>{t('navAdmin')}</span>
              </DropdownItem>
            )}
            <DropdownSeparator />
            <DropdownItem danger onSelect={onLogout}>
              <LogOut className="h-4 w-4" />
              <span>{t('signOut')}</span>
            </DropdownItem>
          </DropdownContent>
        </Dropdown>
      </div>
    </header>
  )
}
