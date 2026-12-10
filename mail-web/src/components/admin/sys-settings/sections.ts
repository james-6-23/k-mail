import type { ComponentType } from 'react'
import {
  HardDrive,
  Info,
  KeyRound,
  Mail,
  Megaphone,
  Palette,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import type { Lang } from '@/lib/i18n'

export type SysSettingSectionId =
  | 'general'
  | 'custom'
  | 'email'
  | 'push'
  | 'storage'
  | 'turnstile'
  | 'notice'
  | 'ai'
  | 'oauth'
  | 'about'

export interface SysSettingSectionMeta {
  id: SysSettingSectionId
  icon: ComponentType<{ className?: string }>
  squircleClass: string
  label: Record<Lang, string>
  shortLabel: Record<Lang, string>
  desc: Record<Lang, string>
}

export const SYS_SETTING_SECTIONS: readonly SysSettingSectionMeta[] = [
  {
    id: 'general',
    icon: SlidersHorizontal,
    squircleClass: 'bg-gradient-to-b from-[#60A5FA] to-[#2563EB]',
    label: { zh: '基本设置', en: 'General' },
    shortLabel: { zh: '基本设置', en: 'General' },
    desc: { zh: '管理用户注册、登录域名隐藏、注册码及多邮箱地址规则', en: 'User registration, sign-in domain visibility, invite codes, and mailbox rules' },
  },
  {
    id: 'custom',
    icon: Palette,
    squircleClass: 'bg-gradient-to-b from-[#A78BFA] to-[#7C3AED]',
    label: { zh: '个性化', en: 'Branding' },
    shortLabel: { zh: '个性化', en: 'Branding' },
    desc: { zh: '定制站点全局标题、登录卡片透明度与自定义背景壁纸', en: 'Customize site title, sign-in card translucency, and custom background image' },
  },
  {
    id: 'email',
    icon: Mail,
    squircleClass: 'bg-gradient-to-b from-[#38BDF8] to-[#0284C7]',
    label: { zh: '邮件设置', en: 'Mail Engine' },
    shortLabel: { zh: '邮件设置', en: 'Mail Engine' },
    desc: { zh: '配置收发件总开关、Resend 发件密钥、黑名单拦截与定期清理', en: 'Configure receiving/sending switches, Resend tokens, blocklist, and auto-cleanup' },
  },
  {
    id: 'push',
    icon: Send,
    squircleClass: 'bg-gradient-to-b from-[#34D399] to-[#0D9488]',
    label: { zh: '邮件推送', en: 'Forward & Push' },
    shortLabel: { zh: '邮件推送', en: 'Mail Push' },
    desc: { zh: '将新收到的邮件实时转发至 Telegram 机器人、外部邮箱或 Webhook', en: 'Forward incoming mail in real time to Telegram bots, external addresses, or Webhooks' },
  },
  {
    id: 'storage',
    icon: HardDrive,
    squircleClass: 'bg-gradient-to-b from-[#818CF8] to-[#4F46E5]',
    label: { zh: '对象存储', en: 'Object Storage' },
    shortLabel: { zh: '对象存储', en: 'Storage' },
    desc: { zh: '管理邮件附件与背景图片的 R2 / S3 兼容对象存储连接', en: 'Manage R2 or S3-compatible object storage for attachments and media' },
  },
  {
    id: 'turnstile',
    icon: ShieldCheck,
    squircleClass: 'bg-gradient-to-b from-[#FBBF24] to-[#D97706]',
    label: { zh: 'Turnstile 人机验证', en: 'Turnstile Bot Guard' },
    shortLabel: { zh: '人机验证', en: 'Turnstile' },
    desc: { zh: '基于 Cloudflare Turnstile 保护注册、登录与创建邮箱接口', en: 'Protect registration, sign-in, and mailbox creation with Cloudflare Turnstile' },
  },
  {
    id: 'notice',
    icon: Megaphone,
    squircleClass: 'bg-gradient-to-b from-[#FB7185] to-[#E11D48]',
    label: { zh: '系统公告', en: 'Announcements' },
    shortLabel: { zh: '系统公告', en: 'Notices' },
    desc: { zh: '配置用户登录成功后弹出的全站通知公告与展示位置', en: 'Configure site-wide announcement popups shown upon user sign-in' },
  },
  {
    id: 'ai',
    icon: Sparkles,
    squircleClass: 'bg-gradient-to-b from-[#C084FC] to-[#9333EA]',
    label: { zh: 'Workers AI', en: 'Workers AI' },
    shortLabel: { zh: 'Workers AI', en: 'Workers AI' },
    desc: { zh: '启用 Cloudflare Workers AI 增强提取复杂邮件中的验证码', en: 'Use Cloudflare Workers AI to extract verification codes from complex emails' },
  },
  {
    id: 'oauth',
    icon: KeyRound,
    squircleClass: 'bg-gradient-to-b from-[#2DD4BF] to-[#059669]',
    label: { zh: 'OAuth2 登录', en: 'OAuth2 SSO' },
    shortLabel: { zh: 'OAuth2 登录', en: 'OAuth2' },
    desc: { zh: '配置 Google、GitHub 与 LinuxDo 第三方账号一键登录', en: 'Configure third-party single sign-on with Google, GitHub, and LinuxDo' },
  },
  {
    id: 'about',
    icon: Info,
    squircleClass: 'bg-gradient-to-b from-[#94A3B8] to-[#475569]',
    label: { zh: '关于系统', en: 'About' },
    shortLabel: { zh: '关于系统', en: 'About' },
    desc: { zh: '查看系统当前版本、检查更新以及访问开源社区与项目文档', en: 'Check current version, release updates, community channels, and docs' },
  },
]

const VALID_IDS = new Set<string>(SYS_SETTING_SECTIONS.map((s) => s.id))

export function isSysSettingSection(val: string | null | undefined): val is SysSettingSectionId {
  return Boolean(val && VALID_IDS.has(val))
}

export function readSysSectionFromHash(): SysSettingSectionId {
  if (typeof window === 'undefined') return 'general'
  const query = window.location.hash.split('?')[1] || ''
  const sec = new URLSearchParams(query).get('sec')
  return isSysSettingSection(sec) ? sec : 'general'
}
