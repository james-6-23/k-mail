import { useEffect, useMemo, useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import DOMPurify from 'dompurify'
import {
  Check,
  ChevronDown,
  Columns2,
  Keyboard,
  Loader2,
  Lock,
  Megaphone,
  Monitor,
  Moon,
  Palette,
  Pencil,
  RotateCcw,
  Rows2,
  Search,
  Sparkles,
  Sun,
  Table2,
  Trash2,
  UserCog,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { http } from '@/lib/api'
import { useTheme, type ThemeMode } from '@/lib/theme'
import {
  ACCENT_SWATCHES,
  GRADIENT_THEMES,
  resetUiPreferences,
  resolveEffectiveColorTheme,
  updateUiPreferences,
  useUiPreferences,
  type ColorThemePref,
  type FontScalePref,
  type GlassIntensityPref,
  type MailLayoutPref,
  type NavLayoutPref,
  type ReaderThemePref,
  type UiDensityPref,
  type VisualStylePref,
} from '@/lib/preferences'
import { cn, getAvatarTone, getInitials } from '@/lib/utils'
import { Button, Input, Kbd, Modal } from '@/components/ui'
import {
  MaterialArtwork,
  NavLayoutArtwork,
  ThemeMoonSunBadge,
} from '@/components/AppearancePopover'
import { Badge, Field, Switch, pick, useConfirm, type AdminPageProps } from './kit'

type StudioSection = 'appearance' | 'reading' | 'profile'

function readTabFromHash(): StudioSection {
  const q = window.location.hash.split('?')[1] || ''
  const tab = new URLSearchParams(q).get('tab')
  if (tab === 'profile' || tab === 'reading' || tab === 'appearance') return tab
  return 'appearance'
}

const DICT = {
  zh: {
    searchPlaceholder: '搜索外观、主题、布局或账户设置…',
    noMatch: '未找到匹配的设置分组',
    instantApply: '所有改动毫秒级即时生效',
    secAppearance: '外观工作室',
    secAppearanceDesc: '实时调校液态玻璃折射、12 套流光主题、强调色与导航布局。',
    secReading: '阅读与快捷键',
    secReadingDesc: '定制邮件分栏视图形态、富文本信纸底色与全局效率快捷键。',
    secProfile: '账户与安全',
    secProfileDesc: '管理你的用户名、角色配额、登录密码、站点公告与账户注销。',
    resetBtn: '恢复默认外观',
    resetToast: '已恢复默认外观与主题设置',

    // Group A
    colorModeGroup: '明暗模式与流光主题',
    followSystem: '跟随系统外观',
    followSystemDesc: '根据操作系统日夜变化自动切换已配对的深浅主题',
    modeLabel: '外观明暗模式',
    modeSystem: '跟随系统',
    modeLight: '浅色日光',
    modeDark: '深色暗夜',
    themeLabel: '主题与渐变质感',
    themeSub: '内置 7 套深色流光/纯黑主题与 5 套浅色晨雾主题，点击即刻预览',
    searchThemes: '筛选主题名称…',
    darkThemesGroup: '深色与流光主题',
    lightThemesGroup: '浅色与晨雾主题',
    noThemeMatch: '没有匹配的主题',
    accentLabel: '系统强调色',
    densityLabel: '界面空间与圆角密度',
    densityComfort: '舒展圆润',
    densityCompact: '紧凑高密',
    fontScaleLabel: '全局字号缩放',
    fontSmall: '精致偏小',
    fontDefault: '标准均衡',
    fontLarge: '舒朗偏大',

    // Group B
    materialGroup: '视觉材质流派与导航骨架',
    matLiquidName: '液态玻璃',
    matLiquidDesc: '高折射光学高光边缘、柔彩流光底韵与原生毛玻璃主岛层叠',
    matFrostedName: '柔光磨砂水晶',
    matFrostedDesc: '温润细腻的雾面半透明亚克力，专注长时邮件阅读与低视觉干扰',
    matCrispName: '极简纯色工程',
    matCrispDesc: '零模糊高对比实色表面与 1px 锐利分割线（Linear 极客风）',
    navLayoutLabel: '主导航栏形态',
    navTopDesc: 'ModelProbe 同款居中悬浮玻璃胶囊顶栏，工作区视野更沉浸开阔',
    navSideDesc: '经典 Raycast 双色调毛玻璃左侧栏，收件箱与管理项一栏直达',
    navTopShort: '悬浮胶囊顶栏',
    navSideShort: '经典毛玻璃侧栏',

    // Group C
    opticsGroup: '液态玻璃光学细节',
    intensityLabel: '玻璃通透与模糊深度',
    intAiry: '灵动高透',
    intBalanced: '均衡原厂',
    intDeep: '沉稳浓雾',
    ambientLabel: '极光环境流光折射',
    ambientDesc: '在玻璃主岛底层注入随主题联动的柔和多径向光学散射场',

    // Group D
    localeGroup: '界面语言',
    language: '显示语言',

    // Reading & Shortcuts
    readingGroup: '邮件工作台布局与信纸',
    mailLayoutLabel: '默认邮件视图布局',
    mailLayoutDesc: '可在邮件工作台右上角随时一键切换，分栏宽度支持拖拽记忆',
    layoutSplit: '左右分栏',
    layoutStacked: '上下分栏',
    layoutList: '宽幅列表',
    railOpenLabel: '默认展开多邮箱侧栏',
    railOpenDesc: '在邮箱工作台左侧常驻显示所有临时邮箱与到期倒计时',
    readerThemeLabel: 'HTML 富文本邮件底色',
    readerThemeDesc: '控制深色主题下 HTML 邮件正文的渲染背景风格',
    readerAuto: '深色柔和卡片',
    readerLight: '始终白底信纸',
    shortcutsGroup: '全局键盘快捷键',
    scNextPrev: '在邮件列表中上 / 下切换阅读',
    scSearch: '快速聚焦顶部邮件搜索框',
    scRefresh: '立即刷新当前邮箱收件列表',
    scCompose: '打开写新邮件窗口（需发件权限）',
    scToggleRail: '展开或收起左侧多邮箱列表栏',

    // Profile
    profile: '个人资料',
    username: '用户名',
    email: '邮箱账号',
    role: '当前角色',
    sendCount: '今日已发送',
    change: '修改',
    save: '保存',
    cancel: '取消',
    emptyName: '用户名不能为空',
    saved: '保存成功',
    password: '登录密码',
    passwordHint: '修改后其他设备上的登录会话将自动失效',
    changePwd: '修改密码',
    newPwd: '新密码',
    confirmPwd: '确认新密码',
    emptyPwd: '请输入新密码',
    pwdLength: '密码至少 6 位',
    pwdMismatch: '两次输入的密码不一致',
    notice: '站点公告',
    noticeHint: '查看管理员发布的最新站点公告',
    viewNotice: '查看公告',
    danger: '危险操作',
    deleteAccount: '注销账户',
    deleteHint: '注销后账户及其所有邮箱、邮件将被永久删除且无法恢复',
    deleteConfirmTitle: '确定要注销账户吗？',
    deleteConfirmDesc: '此操作不可撤销，账户下的所有邮箱与邮件都会被永久删除。',
    deleteBtn: '确认注销',
    deleted: '账户已注销',
  },
  en: {
    searchPlaceholder: 'Search appearance, themes, layout or account…',
    noMatch: 'No matching settings section',
    instantApply: 'Changes apply live in real time',
    secAppearance: 'Appearance Studio',
    secAppearanceDesc: 'Customize Liquid Glass optics, 12 color themes, accent jewels, and navigation layout.',
    secReading: 'Reading & Shortcuts',
    secReadingDesc: 'Configure mail split layout, HTML email paper surface, and keyboard shortcuts.',
    secProfile: 'Account & Security',
    secProfileDesc: 'Manage your display name, role quota, password, site announcements, and account.',
    resetBtn: 'Reset Defaults',
    resetToast: 'Appearance preferences reset to defaults',

    colorModeGroup: 'Appearance Mode & Color Themes',
    followSystem: 'Follow System Appearance',
    followSystemDesc: 'Automatically switch between your paired light and dark themes with OS',
    modeLabel: 'Color Mode',
    modeSystem: 'Auto',
    modeLight: 'Light',
    modeDark: 'Dark',
    themeLabel: 'Theme & Silk Gradient',
    themeSub: '7 dark silk/OLED themes and 5 light morning themes with instant preview',
    searchThemes: 'Filter themes…',
    darkThemesGroup: 'Dark & Nebula Themes',
    lightThemesGroup: 'Light & Morning Themes',
    noThemeMatch: 'No matching themes',
    accentLabel: 'System Accent Color',
    densityLabel: 'Spacing & Corner Density',
    densityComfort: 'Comfortable',
    densityCompact: 'Compact Pro',
    fontScaleLabel: 'Interface Font Scale',
    fontSmall: 'Compact',
    fontDefault: 'Default',
    fontLarge: 'Large',

    materialGroup: 'Surface Material & Navigation Skeleton',
    matLiquidName: 'Liquid Glass',
    matLiquidDesc: 'Optical specular rims, ambient silk refraction wash, and translucent glass islands',
    matFrostedName: 'Frosted Crystal',
    matFrostedDesc: 'Calm satin-matte translucent acrylic tuned for long, low-distraction mail reading',
    matCrispName: 'Crisp Studio',
    matCrispDesc: 'Zero-blur high-contrast opaque surfaces with razor-sharp 1px hairlines',
    navLayoutLabel: 'Primary Navigation Layout',
    navTopDesc: 'ModelProbe-style centered floating glass capsule topbar for an expansive canvas',
    navSideDesc: 'Classic Raycast two-tone vibrancy left sidebar with instant folder & admin access',
    navTopShort: 'Top Capsules',
    navSideShort: 'Glass Sidebar',

    opticsGroup: 'Liquid Glass Optical Fine-Tuning',
    intensityLabel: 'Translucency & Blur Depth',
    intAiry: 'Airy & Clear',
    intBalanced: 'Balanced',
    intDeep: 'Deep Frost',
    ambientLabel: 'Ambient Refraction Glow',
    ambientDesc: 'Infuse multi-radial theme silk gradient wash behind translucent glass islands',

    localeGroup: 'Language',
    language: 'Display Language',

    readingGroup: 'Mail Workbench Layout & Reader',
    mailLayoutLabel: 'Default Mail Workbench Layout',
    mailLayoutDesc: 'Switchable anytime from the workbench toolbar; split sizes are remembered',
    layoutSplit: 'Split Pane',
    layoutStacked: 'Stacked',
    layoutList: 'Full List',
    railOpenLabel: 'Expand Mailbox Rail by Default',
    railOpenDesc: 'Show all temporary mailboxes and TTL timers alongside the message list',
    readerThemeLabel: 'Rich HTML Email Paper',
    readerThemeDesc: 'Choose how HTML email bodies are framed when using dark themes',
    readerAuto: 'Soft Dark Frame',
    readerLight: 'Classic White Paper',
    shortcutsGroup: 'Keyboard Shortcuts',
    scNextPrev: 'Navigate next / previous message',
    scSearch: 'Focus global mail search input',
    scRefresh: 'Refresh current mailbox messages',
    scCompose: 'Open compose modal (when permitted)',
    scToggleRail: 'Toggle left mailbox list rail',

    profile: 'Profile',
    username: 'Username',
    email: 'Account Email',
    role: 'Role',
    sendCount: 'Sent Today',
    change: 'Edit',
    save: 'Save',
    cancel: 'Cancel',
    emptyName: 'Username cannot be empty',
    saved: 'Saved',
    password: 'Password',
    passwordHint: 'Other signed-in devices will be logged out after changing password',
    changePwd: 'Change Password',
    newPwd: 'New password',
    confirmPwd: 'Confirm new password',
    emptyPwd: 'Please enter a new password',
    pwdLength: 'Password must be at least 6 characters',
    pwdMismatch: 'Passwords do not match',
    notice: 'Site Announcement',
    noticeHint: 'View the announcement published by the site administrator',
    viewNotice: 'View',
    danger: 'Danger Zone',
    deleteAccount: 'Delete Account',
    deleteHint: 'Your account, mailboxes, and messages will be permanently deleted',
    deleteConfirmTitle: 'Delete your account?',
    deleteConfirmDesc: 'This cannot be undone. All mailboxes and messages under this account will be deleted.',
    deleteBtn: 'Delete',
    deleted: 'Account deleted',
  },
}

const VISUAL_STYLES: readonly VisualStylePref[] = ['liquidGlass', 'frostedCrystal', 'crispStudio']
const GLASS_INTENSITIES: readonly GlassIntensityPref[] = ['airy', 'balanced', 'deep']

export default function AccountSettingsPage({
  lang,
  user,
  config,
  hasPerm,
  onLogout,
  onChangeLang,
}: AdminPageProps) {
  const tt = pick(lang, DICT)
  const { mode, isDark, setMode, applyColorTheme } = useTheme()
  const uiPrefs = useUiPreferences()
  const { confirm, confirmElement } = useConfirm(lang)

  const [section, setSection] = useState<StudioSection>(readTabFromHash)
  const [searchQuery, setSearchQuery] = useState('')
  const [themeMenuOpen, setThemeMenuOpen] = useState(false)
  const [themeFilter, setThemeFilter] = useState('')

  useEffect(() => {
    const onHash = () => setSection(readTabFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const [name, setName] = useState(user.name)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState(user.name)
  const [savingName, setSavingName] = useState(false)

  const [pwdOpen, setPwdOpen] = useState(false)
  const [pwd, setPwd] = useState('')
  const [pwd2, setPwd2] = useState('')
  const [savingPwd, setSavingPwd] = useState(false)
  const [noticeOpen, setNoticeOpen] = useState(false)

  const noticeHtml = useMemo(
    () => (config.noticeContent ? DOMPurify.sanitize(config.noticeContent) : ''),
    [config.noticeContent]
  )
  const sendCount = (user as unknown as { sendCount?: number }).sendCount

  async function saveName() {
    const next = nameDraft.trim()
    if (!next) {
      toast.error(tt('emptyName'))
      return
    }
    if (next === name) {
      setEditingName(false)
      return
    }
    setSavingName(true)
    try {
      await http.put('/account/setName', { name: next, accountId: user.account.accountId })
      setName(next)
      setEditingName(false)
      toast.success(tt('saved'))
    } catch (err: any) {
      toast.error(err?.message || 'Failed')
    } finally {
      setSavingName(false)
    }
  }

  async function savePassword() {
    if (savingPwd) return
    if (!pwd) return void toast.error(tt('emptyPwd'))
    if (pwd.length < 6) return void toast.error(tt('pwdLength'))
    if (pwd !== pwd2) return void toast.error(tt('pwdMismatch'))
    setSavingPwd(true)
    try {
      await http.put('/my/resetPassword', { password: pwd })
      toast.success(tt('saved'))
      setPwdOpen(false)
      setPwd('')
      setPwd2('')
    } catch (err: any) {
      toast.error(err?.message || 'Failed')
    } finally {
      setSavingPwd(false)
    }
  }

  async function deleteAccount() {
    const ok = await confirm({
      title: tt('deleteConfirmTitle'),
      description: tt('deleteConfirmDesc'),
      confirmText: tt('deleteBtn'),
      danger: true,
    })
    if (!ok) return
    try {
      await http.delete('/my/delete')
      toast.success(tt('deleted'))
      localStorage.removeItem('token')
      onLogout()
    } catch (err: any) {
      toast.error(err?.message || 'Failed')
    }
  }

  const effectiveColorTheme = resolveEffectiveColorTheme(uiPrefs, isDark)
  const activeThemeMeta =
    GRADIENT_THEMES.find((item) => item.id === effectiveColorTheme) ?? GRADIENT_THEMES[0]

  const handleSelectColorTheme = (themeId: ColorThemePref) => {
    applyColorTheme(themeId)
    setThemeMenuOpen(false)
    setThemeFilter('')
  }

  const normalizedThemeFilter = themeFilter.trim().toLowerCase()
  const filteredDarkThemes = GRADIENT_THEMES.filter(
    (item) =>
      item.mode === 'dark' &&
      (!normalizedThemeFilter ||
        item.id.toLowerCase().includes(normalizedThemeFilter) ||
        item.name[lang].toLowerCase().includes(normalizedThemeFilter))
  )
  const filteredLightThemes = GRADIENT_THEMES.filter(
    (item) =>
      item.mode === 'light' &&
      (!normalizedThemeFilter ||
        item.id.toLowerCase().includes(normalizedThemeFilter) ||
        item.name[lang].toLowerCase().includes(normalizedThemeFilter))
  )

  const sections: Array<{
    id: StudioSection
    label: string
    subtitle: string
    icon: typeof Palette
    squircleClass: string
    keywords: string
  }> = [
    {
      id: 'appearance',
      label: tt('secAppearance'),
      subtitle: tt('secAppearanceDesc'),
      icon: Palette,
      squircleClass: 'bg-gradient-to-b from-[#7C7AFF] to-[#4F46E5]',
      keywords:
        'appearance theme dark light system accent liquid glass frosted crisp sidebar topbar density font language 外观 主题 深色 浅色 跟随系统 强调色 液态玻璃 磨砂 纯色 导航 顶栏 侧栏 密度 字号 语言',
    },
    {
      id: 'reading',
      label: tt('secReading'),
      subtitle: tt('secReadingDesc'),
      icon: Keyboard,
      squircleClass: 'bg-gradient-to-b from-[#38BDF8] to-[#0284C7]',
      keywords:
        'mail layout split stacked list html paper shortcut keyboard 分栏 上下 列表 信纸 富文本 快捷键 键盘',
    },
    {
      id: 'profile',
      label: tt('secProfile'),
      subtitle: tt('secProfileDesc'),
      icon: UserCog,
      squircleClass: 'bg-gradient-to-b from-[#34D399] to-[#059669]',
      keywords:
        'account profile username email password role announcement delete 账户 个人资料 用户名 密码 角色 公告 注销',
    },
  ]

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const visibleSections = normalizedQuery
    ? sections.filter(
        (s) =>
          s.label.toLowerCase().includes(normalizedQuery) ||
          s.subtitle.toLowerCase().includes(normalizedQuery) ||
          s.keywords.toLowerCase().includes(normalizedQuery)
      )
    : sections

  useEffect(() => {
    if (
      normalizedQuery &&
      visibleSections.length > 0 &&
      !visibleSections.some((s) => s.id === section)
    ) {
      setSection(visibleSections[0].id)
    }
  }, [normalizedQuery, visibleSections, section])

  const activeSectionMeta = sections.find((s) => s.id === section) ?? sections[0]
  const ActiveSectionIcon = activeSectionMeta.icon
  const isGlassActive = uiPrefs.visualStyle !== 'crispStudio'

  const materialMeta: Record<VisualStylePref, { name: string; desc: string }> = {
    liquidGlass: { name: tt('matLiquidName'), desc: tt('matLiquidDesc') },
    frostedCrystal: { name: tt('matFrostedName'), desc: tt('matFrostedDesc') },
    crispStudio: { name: tt('matCrispName'), desc: tt('matCrispDesc') },
  }

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-transparent md:flex-row">
      {/* 左侧 Raycast 半透明透底设置导航边栏 */}
      <aside className="rc-vibrancy-sidebar flex shrink-0 select-none flex-col border-b border-line md:w-[236px] md:border-b-0">
        <div className="p-3 pb-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-3"
              aria-hidden
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tt('searchPlaceholder')}
              className="rc-search-input"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-fg-3 hover:bg-surface-3 hover:text-fg cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* 当前用户标识卡 */}
        <div className="mx-3 mb-2.5 hidden items-center gap-2.5 border-b border-line pb-3 md:flex">
          <span
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold shadow-sm',
              getAvatarTone(user.email)
            )}
          >
            {getInitials(name, user.email)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[12.5px] font-semibold leading-tight text-fg">
                {name || user.email}
              </span>
              {user.role?.name && (
                <span className="rounded bg-accent-soft px-1.5 py-px text-[10px] font-medium text-accent-ink">
                  {user.role.name}
                </span>
              )}
            </div>
            <div className="truncate text-[11px] text-fg-3">{tt('instantApply')}</div>
          </div>
        </div>

        <nav
          role="tablist"
          className="flex gap-1 overflow-x-auto px-2.5 pb-2.5 md:flex-1 md:flex-col md:overflow-y-auto md:overflow-x-hidden"
        >
          {visibleSections.map((s) => {
            const Icon = s.icon
            const active = section === s.id
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active}
                onClick={() => setSection(s.id)}
                className="sidebar-nav-item shrink-0 md:w-full"
              >
                <span className={cn('rc-squircle', s.squircleClass)}>
                  <Icon className="h-3.5 w-3.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]" />
                </span>
                <span className="truncate">{s.label}</span>
              </button>
            )
          })}
          {visibleSections.length === 0 && (
            <div className="px-3 py-5 text-center text-xs text-fg-3">{tt('noMatch')}</div>
          )}
        </nav>
      </aside>

      {/* 右侧 Raycast 丝绸内容画布 */}
      <div className="rc-canvas flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 lg:px-10">
          <div className="mx-auto flex w-full max-w-[700px] flex-col gap-6 pb-10">
            {/* 顶部流派横幅卡 */}
            <div className="rc-group flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3.5">
                <div
                  className={cn(
                    'relative flex h-11 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_4px_12px_rgba(0,0,0,0.22)]',
                    activeSectionMeta.squircleClass
                  )}
                >
                  <div className="absolute inset-0 bg-gradient-to-tr from-black/30 via-transparent to-white/20" />
                  <ActiveSectionIcon className="relative h-5 w-5 text-white drop-shadow" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[14px] font-semibold tracking-tight text-fg">
                    {activeSectionMeta.label}
                  </h2>
                  <p className="mt-0.5 line-clamp-1 text-[12px] text-fg-3">
                    {activeSectionMeta.subtitle}
                  </p>
                </div>
              </div>

              {section === 'appearance' && (
                <button
                  type="button"
                  onClick={() => {
                    resetUiPreferences()
                    setMode('dark')
                    toast.success(tt('resetToast'))
                  }}
                  className="rc-pill-btn shrink-0 text-[12px]"
                >
                  <RotateCcw className="h-3.5 w-3.5 opacity-75" />
                  <span>{tt('resetBtn')}</span>
                </button>
              )}
            </div>

            {/* ============================================================== */}
            {/* 分组 1：外观工作室 (ModelProbe 同款全量主题与材质控制台)           */}
            {/* ============================================================== */}
            {section === 'appearance' && (
              <div className="flex flex-col gap-6">
                {/* Group A: 明暗模式与 12 套主题画廊 */}
                <div>
                  <h3 className="mb-2 px-0.5 text-[13px] font-semibold tracking-tight text-fg">
                    {tt('colorModeGroup')}
                  </h3>
                  <div className="rc-group">
                    {/* 明暗模式分段器 */}
                    <div className="rc-row flex-wrap">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-fg">{tt('modeLabel')}</div>
                        <p className="mt-0.5 text-[11.5px] text-fg-3">{tt('followSystemDesc')}</p>
                      </div>
                      <div className="seg-track">
                        {(
                          [
                            { id: 'system' as ThemeMode, label: tt('modeSystem'), Icon: Monitor },
                            { id: 'light' as ThemeMode, label: tt('modeLight'), Icon: Sun },
                            { id: 'dark' as ThemeMode, label: tt('modeDark'), Icon: Moon },
                          ] as const
                        ).map(({ id, label, Icon }) => (
                          <button
                            key={id}
                            type="button"
                            data-active={mode === id}
                            onClick={() => setMode(id)}
                            className="seg-item"
                          >
                            <Icon className="h-3.5 w-3.5" />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Raycast 可搜索主题下拉 + 12 套流光主题一键色板 */}
                    <div className="rc-row flex-col !items-stretch gap-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-fg">{tt('themeLabel')}</div>
                          <p className="mt-0.5 text-[11.5px] text-fg-3">{tt('themeSub')}</p>
                        </div>

                        <DropdownMenu.Root
                          open={themeMenuOpen}
                          onOpenChange={(open) => {
                            setThemeMenuOpen(open)
                            if (!open) setThemeFilter('')
                          }}
                        >
                          <DropdownMenu.Trigger asChild>
                            <button type="button" className="rc-pill-btn h-[32px] shrink-0 gap-2 px-3">
                              <ThemeMoonSunBadge meta={activeThemeMeta} />
                              <span>{activeThemeMeta.name[lang]}</span>
                              <ChevronDown
                                className={cn(
                                  'h-3.5 w-3.5 opacity-65 transition-transform duration-150',
                                  themeMenuOpen && 'rotate-180'
                                )}
                              />
                            </button>
                          </DropdownMenu.Trigger>

                          <DropdownMenu.Portal>
                            <DropdownMenu.Content
                              align="end"
                              sideOffset={6}
                              collisionPadding={10}
                              className="rc-frosted-popover z-[70] w-[264px] overflow-hidden rounded-[16px] p-0 outline-none"
                            >
                              <div className="border-b border-line px-3 py-2">
                                <input
                                  type="text"
                                  autoFocus
                                  value={themeFilter}
                                  onChange={(e) => setThemeFilter(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (
                                      e.key !== 'Escape' &&
                                      e.key !== 'ArrowDown' &&
                                      e.key !== 'ArrowUp' &&
                                      e.key !== 'Enter'
                                    ) {
                                      e.stopPropagation()
                                    }
                                  }}
                                  placeholder={tt('searchThemes')}
                                  className="w-full border-0 bg-transparent text-[12.5px] text-fg outline-none placeholder:text-fg-3"
                                />
                              </div>

                              <div className="max-h-[300px] overflow-y-auto p-1.5">
                                {filteredDarkThemes.length > 0 && (
                                  <div className="mb-1.5">
                                    <div className="px-2.5 py-1 text-[11px] font-medium text-fg-3">
                                      {tt('darkThemesGroup')}
                                    </div>
                                    {filteredDarkThemes.map((item) => {
                                      const active = effectiveColorTheme === item.id
                                      return (
                                        <DropdownMenu.Item
                                          key={item.id}
                                          onSelect={() => handleSelectColorTheme(item.id)}
                                          className={cn(
                                            'flex cursor-pointer select-none items-center gap-2.5 rounded-[9px] px-2.5 py-1.5 text-[12.5px] text-fg outline-none transition-colors focus:bg-surface-3/80',
                                            active && 'bg-accent-soft font-semibold text-accent-ink'
                                          )}
                                        >
                                          <ThemeMoonSunBadge meta={item} />
                                          <span className="flex-1 truncate">{item.name[lang]}</span>
                                          <span
                                            className="h-3.5 w-6 shrink-0 rounded-full ring-1 ring-white/20"
                                            style={{ background: item.swatchGradient }}
                                          />
                                        </DropdownMenu.Item>
                                      )
                                    })}
                                  </div>
                                )}

                                {filteredLightThemes.length > 0 && (
                                  <div>
                                    <div className="px-2.5 py-1 text-[11px] font-medium text-fg-3">
                                      {tt('lightThemesGroup')}
                                    </div>
                                    {filteredLightThemes.map((item) => {
                                      const active = effectiveColorTheme === item.id
                                      return (
                                        <DropdownMenu.Item
                                          key={item.id}
                                          onSelect={() => handleSelectColorTheme(item.id)}
                                          className={cn(
                                            'flex cursor-pointer select-none items-center gap-2.5 rounded-[9px] px-2.5 py-1.5 text-[12.5px] text-fg outline-none transition-colors focus:bg-surface-3/80',
                                            active && 'bg-accent-soft font-semibold text-accent-ink'
                                          )}
                                        >
                                          <ThemeMoonSunBadge meta={item} />
                                          <span className="flex-1 truncate">{item.name[lang]}</span>
                                          <span
                                            className="h-3.5 w-6 shrink-0 rounded-full ring-1 ring-black/10"
                                            style={{ background: item.swatchGradient }}
                                          />
                                        </DropdownMenu.Item>
                                      )
                                    })}
                                  </div>
                                )}

                                {filteredDarkThemes.length === 0 &&
                                  filteredLightThemes.length === 0 && (
                                    <div className="py-5 text-center text-xs text-fg-3">
                                      {tt('noThemeMatch')}
                                    </div>
                                  )}
                              </div>
                            </DropdownMenu.Content>
                          </DropdownMenu.Portal>
                        </DropdownMenu.Root>
                      </div>

                      {/* 12 套主题可视化直选画廊 */}
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {GRADIENT_THEMES.map((item) => {
                          const active = effectiveColorTheme === item.id
                          return (
                            <button
                              key={item.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => handleSelectColorTheme(item.id)}
                              className={cn(
                                'group flex items-center gap-2.5 rounded-[11px] border px-2.5 py-2 text-left transition-all duration-150 cursor-pointer',
                                active
                                  ? 'border-accent/70 bg-accent-soft shadow-sm'
                                  : 'border-line bg-surface/50 hover:border-line-strong hover:bg-surface-2'
                              )}
                            >
                              <span
                                className="h-6 w-6 shrink-0 rounded-[7px] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_1px_2px_rgba(0,0,0,0.2)] ring-1 ring-black/10 dark:ring-white/15"
                                style={{ background: item.swatchGradient }}
                              />
                              <div className="min-w-0 flex-1">
                                <div
                                  className={cn(
                                    'truncate text-[12px] font-medium leading-tight',
                                    active ? 'font-semibold text-fg' : 'text-fg-2 group-hover:text-fg'
                                  )}
                                >
                                  {item.shortName[lang]}
                                </div>
                                <div className="mt-0.5 text-[10px] text-fg-3">
                                  {item.mode === 'dark' ? 'Dark' : 'Light'}
                                </div>
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* 8 种系统强调色宝石 */}
                    <div className="rc-row flex-wrap">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-fg">{tt('accentLabel')}</div>
                        <div className="mt-0.5 text-[11.5px] text-fg-3">
                          {ACCENT_SWATCHES.find((s) => s.id === uiPrefs.accentColor)?.name[lang]}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        {ACCENT_SWATCHES.map((sw) => {
                          const active = uiPrefs.accentColor === sw.id
                          return (
                            <button
                              key={sw.id}
                              type="button"
                              title={sw.name[lang]}
                              aria-label={sw.name[lang]}
                              aria-pressed={active}
                              onClick={() => updateUiPreferences({ accentColor: sw.id })}
                              className={cn(
                                'relative flex h-6 w-6 items-center justify-center rounded-full shadow-[inset_0_1px_1px_rgba(255,255,255,0.5),0_1px_3px_rgba(0,0,0,0.28)] transition-transform duration-150 hover:scale-110 cursor-pointer',
                                sw.bgClass,
                                active &&
                                  `scale-110 ring-2 ring-offset-2 ring-offset-canvas ${sw.ringClass}`
                              )}
                            >
                              {active && (
                                <Check className="h-3 w-3 text-white drop-shadow" strokeWidth={2.5} />
                              )}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* 空间圆角密度 */}
                    <div className="rc-row flex-wrap">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-fg">{tt('densityLabel')}</div>
                        <div className="mt-0.5 text-[11.5px] text-fg-3">
                          {uiPrefs.uiDensity === 'comfortable'
                            ? tt('densityComfort')
                            : tt('densityCompact')}
                        </div>
                      </div>
                      <div className="seg-track">
                        {(['compact', 'comfortable'] as UiDensityPref[]).map((den) => (
                          <button
                            key={den}
                            type="button"
                            data-active={uiPrefs.uiDensity === den}
                            onClick={() => updateUiPreferences({ uiDensity: den })}
                            className="seg-item"
                          >
                            <span
                              className={cn(
                                'font-semibold opacity-75',
                                den === 'compact' ? 'text-[11px]' : 'text-[13.5px]'
                              )}
                            >
                              Aa
                            </span>
                            <span>
                              {den === 'compact' ? tt('densityCompact') : tt('densityComfort')}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 全局字号缩放 */}
                    <div className="rc-row flex-wrap">
                      <div className="text-[13px] font-medium text-fg">{tt('fontScaleLabel')}</div>
                      <div className="seg-track">
                        {(
                          [
                            { id: 'small' as FontScalePref, label: tt('fontSmall') },
                            { id: 'default' as FontScalePref, label: tt('fontDefault') },
                            { id: 'large' as FontScalePref, label: tt('fontLarge') },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            data-active={uiPrefs.fontScale === f.id}
                            onClick={() => updateUiPreferences({ fontScale: f.id })}
                            className="seg-item"
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Group B: 视觉材质流派 & 导航栏形态 */}
                <div>
                  <h3 className="mb-2 px-0.5 text-[13px] font-semibold tracking-tight text-fg">
                    {tt('materialGroup')}
                  </h3>
                  <div className="rc-group">
                    <div className="rc-row flex-col !items-stretch gap-3.5 py-4">
                      <div className="flex items-baseline justify-between gap-3">
                        <div>
                          <div className="text-[13px] font-medium text-fg">
                            {materialMeta[uiPrefs.visualStyle].name}
                          </div>
                          <p className="mt-0.5 text-[12px] text-fg-3">
                            {materialMeta[uiPrefs.visualStyle].desc}
                          </p>
                        </div>
                        <Sparkles className="h-4 w-4 shrink-0 text-accent" />
                      </div>

                      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                        {VISUAL_STYLES.map((st) => {
                          const active = uiPrefs.visualStyle === st
                          return (
                            <button
                              key={st}
                              type="button"
                              aria-pressed={active}
                              onClick={() => updateUiPreferences({ visualStyle: st })}
                              className="group flex flex-col items-center gap-2 text-center cursor-pointer"
                            >
                              <MaterialArtwork style={st} active={active} />
                              <span
                                className={cn(
                                  'inline-flex items-center rounded-[7px] px-2.5 py-0.5 text-[12px] font-medium transition-all',
                                  active
                                    ? 'bg-accent-soft font-semibold text-accent-ink'
                                    : 'text-fg-2 group-hover:text-fg'
                                )}
                              >
                                {materialMeta[st].name}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* 主导航形态 */}
                    <div className="rc-row flex-col !items-start gap-4 py-4 sm:flex-row sm:!items-center">
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium text-fg">
                          {tt('navLayoutLabel')}
                        </div>
                        <p className="mt-0.5 text-[12px] leading-relaxed text-fg-3">
                          {uiPrefs.navLayout === 'topCapsules'
                            ? tt('navTopDesc')
                            : tt('navSideDesc')}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3.5">
                        {(['topCapsules', 'floatingSidebar'] as NavLayoutPref[]).map((navId) => {
                          const active = uiPrefs.navLayout === navId
                          return (
                            <button
                              key={navId}
                              type="button"
                              aria-pressed={active}
                              onClick={() => updateUiPreferences({ navLayout: navId })}
                              className="group flex flex-col items-center gap-2 text-center cursor-pointer"
                            >
                              <NavLayoutArtwork layout={navId} active={active} />
                              <span
                                className={cn(
                                  'inline-flex items-center rounded-[7px] px-2.5 py-0.5 text-[11.5px] font-medium transition-all',
                                  active
                                    ? 'bg-accent-soft font-semibold text-accent-ink'
                                    : 'text-fg-2 group-hover:text-fg'
                                )}
                              >
                                {navId === 'topCapsules' ? tt('navTopShort') : tt('navSideShort')}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Group C: 液态玻璃光学细节 */}
                <div className={cn(!isGlassActive && 'opacity-50')}>
                  <h3 className="mb-2 px-0.5 text-[13px] font-semibold tracking-tight text-fg">
                    {tt('opticsGroup')}
                  </h3>
                  <div className="rc-group">
                    <div className="rc-row flex-wrap">
                      <div className="text-[13px] font-medium text-fg">{tt('intensityLabel')}</div>
                      <div className="seg-track">
                        {GLASS_INTENSITIES.map((lvl) => {
                          const label =
                            lvl === 'airy'
                              ? tt('intAiry')
                              : lvl === 'balanced'
                                ? tt('intBalanced')
                                : tt('intDeep')
                          return (
                            <button
                              key={lvl}
                              type="button"
                              disabled={!isGlassActive}
                              data-active={uiPrefs.glassIntensity === lvl}
                              onClick={() => updateUiPreferences({ glassIntensity: lvl })}
                              className="seg-item disabled:cursor-not-allowed"
                            >
                              {label}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="rc-row">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-fg">{tt('ambientLabel')}</div>
                        <p className="mt-0.5 text-[12px] text-fg-3">{tt('ambientDesc')}</p>
                      </div>
                      <Switch
                        disabled={!isGlassActive}
                        checked={uiPrefs.ambientGlow}
                        onChange={(checked) => updateUiPreferences({ ambientGlow: checked })}
                      />
                    </div>
                  </div>
                </div>

                {/* Group D: 界面语言 */}
                <div>
                  <h3 className="mb-2 px-0.5 text-[13px] font-semibold tracking-tight text-fg">
                    {tt('localeGroup')}
                  </h3>
                  <div className="rc-group">
                    <div className="rc-row">
                      <div className="text-[13px] font-medium text-fg">{tt('language')}</div>
                      <div className="seg-track">
                        {(
                          [
                            { id: 'zh' as const, label: '简体中文' },
                            { id: 'en' as const, label: 'English' },
                          ] as const
                        ).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            data-active={lang === item.id}
                            onClick={() => onChangeLang(item.id)}
                            className="seg-item px-3.5"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* 分组 2：阅读布局与全局快捷键                                      */}
            {/* ============================================================== */}
            {section === 'reading' && (
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="mb-2 px-0.5 text-[13px] font-semibold tracking-tight text-fg">
                    {tt('readingGroup')}
                  </h3>
                  <div className="rc-group">
                    <div className="rc-row flex-wrap">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-fg">
                          {tt('mailLayoutLabel')}
                        </div>
                        <p className="mt-0.5 text-[12px] text-fg-3">{tt('mailLayoutDesc')}</p>
                      </div>
                      <div className="seg-track">
                        {(
                          [
                            { id: 'split' as MailLayoutPref, label: tt('layoutSplit'), Icon: Columns2 },
                            { id: 'stacked' as MailLayoutPref, label: tt('layoutStacked'), Icon: Rows2 },
                            { id: 'list' as MailLayoutPref, label: tt('layoutList'), Icon: Table2 },
                          ] as const
                        ).map(({ id, label, Icon }) => (
                          <button
                            key={id}
                            type="button"
                            data-active={uiPrefs.mailLayout === id}
                            onClick={() => updateUiPreferences({ mailLayout: id })}
                            className="seg-item"
                          >
                            <Icon className="h-3.5 w-3.5" />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rc-row">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-fg">{tt('railOpenLabel')}</div>
                        <p className="mt-0.5 text-[12px] text-fg-3">{tt('railOpenDesc')}</p>
                      </div>
                      <Switch
                        checked={uiPrefs.mailboxRailOpen}
                        onChange={(checked) => updateUiPreferences({ mailboxRailOpen: checked })}
                      />
                    </div>

                    <div className="rc-row flex-wrap">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-fg">
                          {tt('readerThemeLabel')}
                        </div>
                        <p className="mt-0.5 text-[12px] text-fg-3">{tt('readerThemeDesc')}</p>
                      </div>
                      <div className="seg-track">
                        {(
                          [
                            { id: 'auto' as ReaderThemePref, label: tt('readerAuto') },
                            { id: 'lightPaper' as ReaderThemePref, label: tt('readerLight') },
                          ] as const
                        ).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            data-active={uiPrefs.readerTheme === item.id}
                            onClick={() => updateUiPreferences({ readerTheme: item.id })}
                            className="seg-item"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="mb-2 px-0.5 text-[13px] font-semibold tracking-tight text-fg">
                    {tt('shortcutsGroup')}
                  </h3>
                  <div className="rc-group">
                    {[
                      { keys: ['J', 'K'], desc: tt('scNextPrev') },
                      { keys: ['/', '⌘ K'], desc: tt('scSearch') },
                      { keys: ['R'], desc: tt('scRefresh') },
                      { keys: ['C'], desc: tt('scCompose') },
                      { keys: ['['], desc: tt('scToggleRail') },
                    ].map((row) => (
                      <div key={row.desc} className="rc-row">
                        <span className="text-[13px] text-fg">{row.desc}</span>
                        <span className="flex items-center gap-1.5">
                          {row.keys.map((k) => (
                            <Kbd key={k} className="h-6 px-2 text-[11px]">
                              {k}
                            </Kbd>
                          ))}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* 分组 3：个人资料与安全                                           */}
            {/* ============================================================== */}
            {section === 'profile' && (
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="mb-2 px-0.5 text-[13px] font-semibold tracking-tight text-fg">
                    {tt('profile')}
                  </h3>
                  <div className="rc-group">
                    <div className="flex items-center gap-4 border-b border-line px-4 py-4">
                      <span
                        className={cn(
                          'flex h-13 w-13 shrink-0 items-center justify-center rounded-full text-lg font-semibold',
                          getAvatarTone(user.email)
                        )}
                      >
                        {getInitials(name, user.email)}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-base font-semibold text-fg">
                          {name || user.email}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12.5px] text-fg-3">
                          <span className="truncate">{user.email}</span>
                          {user.role?.name && <Badge tone="blue">{user.role.name}</Badge>}
                        </div>
                      </div>
                    </div>

                    <div className="rc-row flex-wrap">
                      <span className="text-[13px] font-medium text-fg">{tt('username')}</span>
                      {editingName ? (
                        <div className="flex items-center gap-2">
                          <Input
                            value={nameDraft}
                            onChange={(e) => setNameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void saveName()
                              if (e.key === 'Escape') setEditingName(false)
                            }}
                            autoFocus
                            className="h-8 w-44 text-[13px]"
                          />
                          <Button variant="ghost" size="sm" onClick={() => setEditingName(false)}>
                            {tt('cancel')}
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={saveName}
                            disabled={savingName}
                          >
                            {savingName ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            {tt('save')}
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-[13px] text-fg-2">{name}</span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setNameDraft(name)
                              setEditingName(true)
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            {tt('change')}
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="rc-row">
                      <span className="text-[13px] font-medium text-fg">{tt('email')}</span>
                      <span className="font-mono text-[12.5px] text-fg-2">{user.email}</span>
                    </div>

                    {typeof sendCount === 'number' && (
                      <div className="rc-row">
                        <span className="text-[13px] font-medium text-fg">{tt('sendCount')}</span>
                        <span className="font-mono text-[13px] tabular-nums text-fg-2">
                          {sendCount}
                        </span>
                      </div>
                    )}

                    <div className="rc-row">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-fg">{tt('password')}</div>
                        <p className="mt-0.5 text-[12px] text-fg-3">{tt('passwordHint')}</p>
                      </div>
                      <Button variant="secondary" size="sm" onClick={() => setPwdOpen(true)}>
                        <Lock className="h-3.5 w-3.5" />
                        {tt('changePwd')}
                      </Button>
                    </div>
                  </div>
                </div>

                {noticeHtml && (
                  <div>
                    <h3 className="mb-2 px-0.5 text-[13px] font-semibold tracking-tight text-fg">
                      {tt('notice')}
                    </h3>
                    <div className="rc-group">
                      <div className="rc-row">
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-fg">
                            {config.noticeTitle || tt('notice')}
                          </div>
                          <p className="mt-0.5 text-[12px] text-fg-3">{tt('noticeHint')}</p>
                        </div>
                        <Button variant="secondary" size="sm" onClick={() => setNoticeOpen(true)}>
                          <Megaphone className="h-3.5 w-3.5" />
                          {tt('viewNotice')}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {hasPerm('my:delete') && (
                  <div>
                    <h3 className="mb-2 px-0.5 text-[13px] font-semibold tracking-tight text-red-500">
                      {tt('danger')}
                    </h3>
                    <div className="rc-group border-red-500/25">
                      <div className="rc-row">
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-fg">
                            {tt('deleteAccount')}
                          </div>
                          <p className="mt-0.5 text-[12px] text-fg-3">{tt('deleteHint')}</p>
                        </div>
                        <Button variant="danger" size="sm" onClick={deleteAccount}>
                          <Trash2 className="h-3.5 w-3.5" />
                          {tt('deleteAccount')}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={pwdOpen}
        onOpenChange={setPwdOpen}
        title={tt('changePwd')}
        description={tt('passwordHint')}
        icon={<Lock className="h-5 w-5" />}
        maxWidth="max-w-sm"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void savePassword()
          }}
        >
          <Field label={tt('newPwd')}>
            <Input
              type="password"
              value={pwd}
              onChange={(e) => setPwd(e.target.value)}
              autoComplete="new-password"
              autoFocus
            />
          </Field>
          <Field label={tt('confirmPwd')}>
            <Input
              type="password"
              value={pwd2}
              onChange={(e) => setPwd2(e.target.value)}
              autoComplete="new-password"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setPwdOpen(false)}>
              {tt('cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={savingPwd}>
              {savingPwd && <Loader2 className="h-4 w-4 animate-spin" />}
              {tt('save')}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={noticeOpen}
        onOpenChange={setNoticeOpen}
        title={config.noticeTitle || tt('notice')}
        icon={<Megaphone className="h-5 w-5" />}
        maxWidth="max-w-lg"
      >
        <div
          className="max-h-[60vh] overflow-y-auto text-sm leading-relaxed text-fg-2 [&_a]:text-accent [&_a]:underline"
          dangerouslySetInnerHTML={{ __html: noticeHtml }}
        />
      </Modal>

      {confirmElement}
    </div>
  )
}
