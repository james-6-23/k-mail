import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { BarChart3, KeyRound, Mails, Settings2, ShieldCheck, UserCog, Users } from 'lucide-react'
import type { Lang } from '@/lib/i18n'
import type { AdminPageProps } from './kit'

export type AdminView = 'account' | 'analysis' | 'users' | 'all-email' | 'roles' | 'reg-keys' | 'sys-settings'

export interface AdminViewDef {
  id: AdminView
  /** 访问该页面所需权限；不填表示所有登录用户可见 */
  perm?: string
  /** 'personal' 显示在主导航，'admin' 显示在「管理」分组 */
  group: 'personal' | 'admin'
  icon: ComponentType<{ className?: string }>
  label: Record<Lang, string>
  Component: LazyExoticComponent<ComponentType<AdminPageProps>>
}

export const ADMIN_VIEWS: AdminViewDef[] = [
  {
    id: 'account',
    group: 'personal',
    icon: UserCog,
    label: { zh: '外观与设置', en: 'Preferences' },
    Component: lazy(() => import('./AccountSettingsPage')),
  },
  {
    id: 'analysis',
    perm: 'analysis:query',
    group: 'admin',
    icon: BarChart3,
    label: { zh: '数据分析', en: 'Analytics' },
    Component: lazy(() => import('./AnalysisPage')),
  },
  {
    id: 'users',
    perm: 'user:query',
    group: 'admin',
    icon: Users,
    label: { zh: '用户列表', en: 'Users' },
    Component: lazy(() => import('./UsersPage')),
  },
  {
    id: 'all-email',
    perm: 'all-email:query',
    group: 'admin',
    icon: Mails,
    label: { zh: '全部邮件', en: 'All Mail' },
    Component: lazy(() => import('./AllEmailPage')),
  },
  {
    id: 'roles',
    perm: 'role:query',
    group: 'admin',
    icon: ShieldCheck,
    label: { zh: '权限控制', en: 'Roles' },
    Component: lazy(() => import('./RolesPage')),
  },
  {
    id: 'reg-keys',
    perm: 'reg-key:query',
    group: 'admin',
    icon: KeyRound,
    label: { zh: '注册密钥', en: 'Invite Codes' },
    Component: lazy(() => import('./RegKeysPage')),
  },
  {
    id: 'sys-settings',
    perm: 'setting:query',
    group: 'admin',
    icon: Settings2,
    label: { zh: '系统设置', en: 'System Settings' },
    Component: lazy(() => import('./SystemSettingsPage')),
  },
]

export function isAdminView(value: string): value is AdminView {
  return ADMIN_VIEWS.some((v) => v.id === value)
}
