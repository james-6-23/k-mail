import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowUpDown,
  Ban,
  Globe,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCw,
  Shield,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { http, ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button, Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from '@/components/ui'
import {
  Badge,
  EmptyState,
  PageShell,
  pick,
  useConfirm,
  type AdminPageProps,
} from './kit'
import { findPermByKey, idsToCheckedLeaves, type PermNode } from './roles/PermTree'
import { RoleFormModal, type RoleFormTarget } from './roles/RoleFormModal'

const DICT = {
  zh: {
    title: '权限控制',
    desc: '管理用户身份，以及每个身份的功能权限、发件额度、邮箱数量和可用域名',
    add: '添加身份',
    refresh: '刷新',
    colRole: '身份',
    colDesc: '描述',
    colSend: '发件限制',
    colAccount: '邮箱数量',
    colDomains: '可用域名',
    colBan: '邮件拦截',
    colSort: '排序',
    colActions: '操作',
    default: '默认',
    edit: '修改',
    setDefault: '设为默认',
    isDefault: '已是默认身份',
    delete: '删除',
    defaultNoDelete: '默认身份不能删除',
    empty: '暂无身份',
    unlimited: '不限',
    sendCount: '共 {n} 次',
    sendDay: '每天 {n} 次',
    sendInternal: '仅站内',
    sendBan: '禁止发件',
    accountN: '{n} 个',
    noPerm: '无权限',
    allDomains: '全部域名',
    addTitle: '添加身份',
    editTitle: '修改身份',
    roleName: '身份名称',
    roleNamePh: '最多 12 个字符',
    description: '描述',
    descriptionPh: '最多 30 个字符（可选）',
    banEmail: '邮件拦截',
    banEmailHint: '输入邮箱或域名拦截邮件，可用于禁止用户接收某些网站的邮件，输入 * 拦截所有。按回车或逗号添加。',
    banEmailPh: '例如 spam@example.com、example.com 或 *',
    invalidBan: '已忽略无效的邮箱或域名：{v}',
    availDomain: '可用域名',
    availDomainHint:
      '限制用户只能使用指定的域名邮箱，不在名单内的域名将无法注册、添加邮箱和收发邮件。留空则允许全部域名。',
    noDomains: '当前站点没有配置域名',
    staleDomain: '该域名已不在站点域名列表中，点击移除',
    sort: '排序',
    perms: '功能权限',
    expand: '展开',
    collapse: '收起',
    total: '次数',
    daily: '每天',
    internal: '站内',
    ban: '禁用',
    treeLoadFailed: '权限列表加载失败',
    retry: '重试',
    cancel: '取消',
    save: '保存',
    emptyName: '身份名不能为空',
    saveSuccess: '保存成功',
    addSuccess: '添加成功',
    delSuccess: '删除成功',
    delTitle: '删除身份「{name}」？',
    delDesc: '该身份下的用户将自动转为默认身份，此操作无法撤销。',
    delConfirm: '删除',
    summary: '共 {n} 个身份',
    defaultHint: '新注册用户自动获得「{name}」身份',
    none: '未设置',
    more: '更多操作',
    clickToEdit: '点击卡片修改',
  },
  en: {
    title: 'Permissions',
    desc: 'Manage roles and their permissions, sending quotas, mailbox limits and available domains',
    add: 'Add role',
    refresh: 'Refresh',
    colRole: 'Role',
    colDesc: 'Description',
    colSend: 'Sending',
    colAccount: 'Mailboxes',
    colDomains: 'Available domains',
    colBan: 'Interception',
    colSort: 'Order',
    colActions: 'Actions',
    default: 'Default',
    edit: 'Edit',
    setDefault: 'Set as default',
    isDefault: 'Already the default role',
    delete: 'Delete',
    defaultNoDelete: 'The default role cannot be deleted',
    empty: 'No roles yet',
    unlimited: 'Unlimited',
    sendCount: '{n} total',
    sendDay: '{n} / day',
    sendInternal: 'Internal only',
    sendBan: 'Banned',
    accountN: '{n}',
    noPerm: 'No permission',
    allDomains: 'All domains',
    addTitle: 'Add role',
    editTitle: 'Edit role',
    roleName: 'Role name',
    roleNamePh: 'Up to 12 characters',
    description: 'Description',
    descriptionPh: 'Up to 30 characters (optional)',
    banEmail: 'Email interception',
    banEmailHint:
      'Enter a domain or email address to stop users from receiving emails from certain senders. Enter * to block all. Press Enter or comma to add.',
    banEmailPh: 'e.g. spam@example.com, example.com or *',
    invalidBan: 'Ignored invalid email or domain: {v}',
    availDomain: 'Available domains',
    availDomainHint:
      'Restrict users to the selected domains. Other domains are blocked from registration, adding mailboxes and sending/receiving emails. Leave empty to allow all domains.',
    noDomains: 'No domains are configured for this site',
    staleDomain: 'This domain is no longer configured on the site. Click to remove.',
    sort: 'Order',
    perms: 'Permissions',
    expand: 'Expand',
    collapse: 'Collapse',
    total: 'Total',
    daily: 'Daily',
    internal: 'Internal',
    ban: 'Ban',
    treeLoadFailed: 'Failed to load permissions',
    retry: 'Retry',
    cancel: 'Cancel',
    save: 'Save',
    emptyName: 'Role name cannot be empty',
    saveSuccess: 'Saved',
    addSuccess: 'Role added',
    delSuccess: 'Role deleted',
    delTitle: 'Delete role "{name}"?',
    delDesc: 'Users with this role will be moved to the default role. This cannot be undone.',
    delConfirm: 'Delete',
    summary: '{n} roles',
    defaultHint: 'New users get the "{name}" role by default',
    none: 'None',
    more: 'More actions',
    clickToEdit: 'Click a card to edit',
  },
}

export type RolesText = (key: keyof (typeof DICT)['zh']) => string

export type SendType = 'count' | 'day' | 'internal' | 'ban'

export interface Role {
  roleId: number
  name: string
  key?: string | null
  description: string | null
  banEmail: string[]
  availDomain: string[]
  sort: number | null
  isDefault: number | null
  sendCount: number | null
  sendType: SendType | null
  accountCount: number | null
  permIds: number[]
  createTime?: string
  userId?: number | null
}

const errMsg = (err: unknown) => (err instanceof ApiError ? err.message : String(err))

export default function RolesPage({ lang, config, hasPerm }: AdminPageProps) {
  const tt: RolesText = pick(lang, DICT)
  const { confirm, confirmElement } = useConfirm(lang)

  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(true)
  const [tree, setTree] = useState<PermNode[]>([])
  const [treeLoading, setTreeLoading] = useState(true)
  const [treeError, setTreeError] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [formTarget, setFormTarget] = useState<RoleFormTarget>({ mode: 'add' })
  const [busyId, setBusyId] = useState<number | null>(null)

  const canAdd = hasPerm('role:add')
  const canSet = hasPerm('role:set')
  const canDelete = hasPerm('role:delete')

  const domainOptions = useMemo(
    () => Array.from(new Set((config.domainList || []).map((d) => d.replace(/^@/, '')))),
    [config.domainList]
  )

  const loadRoles = useCallback(async () => {
    setLoading(true)
    try {
      setRoles(await http.get<Role[]>('/role/list'))
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setLoading(false)
    }
  }, [])

  const loadTree = useCallback(async () => {
    setTreeLoading(true)
    setTreeError(false)
    try {
      setTree(await http.get<PermNode[]>('/role/tree'))
    } catch (err) {
      setTreeError(true)
      toast.error(errMsg(err))
    } finally {
      setTreeLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadRoles()
    void loadTree()
  }, [loadRoles, loadTree])

  const sendPermId = useMemo(() => findPermByKey(tree, 'email:send')?.permId, [tree])
  const accountPermId = useMemo(() => findPermByKey(tree, 'account:add')?.permId, [tree])

  const openAdd = () => {
    setFormTarget({ mode: 'add' })
    setFormOpen(true)
  }

  const openEdit = (role: Role) => {
    setFormTarget({ mode: 'set', role })
    setFormOpen(true)
  }

  const setDefault = async (role: Role) => {
    setBusyId(role.roleId)
    try {
      await http.put('/role/setDefault', { roleId: role.roleId })
      toast.success(tt('saveSuccess'))
      void loadRoles()
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (role: Role) => {
    const ok = await confirm({
      title: tt('delTitle').replace('{name}', role.name),
      description: tt('delDesc'),
      confirmText: tt('delConfirm'),
      danger: true,
    })
    if (!ok) return
    setBusyId(role.roleId)
    try {
      await http.delete('/role/delete', { roleId: role.roleId })
      toast.success(tt('delSuccess'))
      void loadRoles()
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setBusyId(null)
    }
  }

  const renderSend = (role: Role) => {
    if (sendPermId !== undefined && !role.permIds.includes(sendPermId)) {
      return <span className="text-fg-3">{tt('noPerm')}</span>
    }
    const type = role.sendType || 'count'
    if (type === 'ban') return <Badge tone="red">{tt('sendBan')}</Badge>
    if (type === 'internal') return <Badge tone="violet">{tt('sendInternal')}</Badge>
    if (!role.sendCount) return <Badge tone="green">{tt('unlimited')}</Badge>
    return (
      <Badge tone="blue">{tt(type === 'day' ? 'sendDay' : 'sendCount').replace('{n}', String(role.sendCount))}</Badge>
    )
  }

  const renderAccount = (role: Role) => {
    if (accountPermId !== undefined && !role.permIds.includes(accountPermId)) {
      return <span className="text-fg-3">{tt('noPerm')}</span>
    }
    if (!role.accountCount) return <span className="text-fg-2">{tt('unlimited')}</span>
    return <span className="tabular-nums text-fg">{tt('accountN').replace('{n}', String(role.accountCount))}</span>
  }

  const permStats = useMemo(() => {
    const leaves = new Set<number>()
    const walk = (nodes: PermNode[]) => {
      for (const node of nodes) {
        if (node.children && node.children.length > 0) walk(node.children)
        else leaves.add(node.permId)
      }
    }
    walk(tree)
    return {
      total: leaves.size,
      countOf: (role: Role) => {
        let n = 0
        idsToCheckedLeaves(tree, role.permIds).forEach((id) => {
          if (leaves.has(id)) n++
        })
        return n
      },
    }
  }, [tree])

  const defaultRole = roles.find((r) => Boolean(r.isDefault))

  return (
    <PageShell
      title={tt('title')}
      description={tt('desc')}
      actions={
        <>
          <Button variant="ghost" size="icon" title={tt('refresh')} onClick={() => void loadRoles()} disabled={loading}>
            <RotateCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </Button>
          {canAdd && (
            <Button variant="primary" onClick={openAdd}>
              <Plus className="h-4 w-4" />
              {tt('add')}
            </Button>
          )}
        </>
      }
    >
      {roles.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-3">
          <span>{tt('summary').replace('{n}', String(roles.length))}</span>
          {defaultRole && (
            <>
              <span className="h-3 w-px bg-line-strong" />
              <span className="inline-flex items-center gap-1">
                <Star className="h-3 w-3 fill-current text-accent" />
                {tt('defaultHint').replace('{name}', defaultRole.name)}
              </span>
            </>
          )}
          {canSet && (
            <>
              <span className="h-3 w-px bg-line-strong" />
              <span>{tt('clickToEdit')}</span>
            </>
          )}
        </div>
      )}

      {roles.length === 0 ? (
        loading ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="rc-group h-[244px] animate-pulse" />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<ShieldCheck className="h-6 w-6" />}
            title={tt('empty')}
            action={
              canAdd ? (
                <Button variant="primary" size="sm" onClick={openAdd}>
                  <Plus className="h-4 w-4" />
                  {tt('add')}
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <div className={cn('grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-4', loading && 'opacity-60')}>
          {roles.map((role, index) => (
            <RoleCard
              key={role.roleId}
              role={role}
              tone={ROLE_TONES[index % ROLE_TONES.length]}
              tt={tt}
              busy={busyId === role.roleId}
              canSet={canSet}
              canDelete={canDelete}
              send={renderSend(role)}
              account={renderAccount(role)}
              permCount={treeLoading || treeError ? null : permStats.countOf(role)}
              permTotal={permStats.total}
              onEdit={() => openEdit(role)}
              onSetDefault={() => void setDefault(role)}
              onDelete={() => void remove(role)}
            />
          ))}
          {canAdd && (
            <button
              type="button"
              onClick={openAdd}
              className="group flex min-h-[112px] flex-col sm:min-h-[200px] items-center justify-center gap-2 rounded-[var(--card-radius)] border border-dashed border-line-strong text-fg-3 transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent cursor-pointer"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-2 transition-colors group-hover:bg-accent group-hover:text-white">
                <Plus className="h-5 w-5" />
              </span>
              <span className="text-[13px] font-medium">{tt('add')}</span>
            </button>
          )}
        </div>
      )}

      <RoleFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        target={formTarget}
        tt={tt}
        tree={tree}
        treeLoading={treeLoading}
        treeError={treeError}
        onReloadTree={() => void loadTree()}
        domainOptions={domainOptions}
        onSaved={() => {
          setFormOpen(false)
          void loadRoles()
        }}
      />
      {confirmElement}
    </PageShell>
  )
}

const ROLE_TONES = [
  'from-[#7C7AFF] to-[#4F46E5]',
  'from-[#34D399] to-[#059669]',
  'from-[#38BDF8] to-[#0284C7]',
  'from-[#F59E0B] to-[#D97706]',
  'from-[#A78BFA] to-[#7C3AED]',
  'from-[#FB7185] to-[#E11D48]',
]

function RoleCard({
  role,
  tone,
  tt,
  busy,
  canSet,
  canDelete,
  send,
  account,
  permCount,
  permTotal,
  onEdit,
  onSetDefault,
  onDelete,
}: {
  role: Role
  tone: string
  tt: RolesText
  busy: boolean
  canSet: boolean
  canDelete: boolean
  send: React.ReactNode
  account: React.ReactNode
  permCount: number | null
  permTotal: number
  onEdit: () => void
  onSetDefault: () => void
  onDelete: () => void
}) {
  const isDef = Boolean(role.isDefault)
  const showSetDefault = canSet && !isDef
  const showDelete = canDelete && !isDef
  const ratio = permCount !== null && permTotal > 0 ? permCount / permTotal : 0

  return (
    <div
      role={canSet ? 'button' : undefined}
      tabIndex={canSet ? 0 : undefined}
      onClick={canSet ? onEdit : undefined}
      onKeyDown={
        canSet
          ? (e) => {
              if (e.target !== e.currentTarget) return
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onEdit()
              }
            }
          : undefined
      }
      className={cn(
        'rc-group group relative flex flex-col p-5 transition-[transform,box-shadow,border-color] duration-200',
        canSet &&
          'cursor-pointer hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-[var(--s-pop)] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-accent/25',
        isDef && 'ring-1 ring-accent/30',
        busy && 'pointer-events-none opacity-60'
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b text-white shadow-sm',
            tone
          )}
        >
          {isDef ? <ShieldCheck className="h-5 w-5" /> : <Shield className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h3 className="truncate text-[15px] font-semibold text-fg" title={role.name}>
              {role.name}
            </h3>
            {isDef && (
              <Badge tone="blue" className="shrink-0">
                <Star className="h-3 w-3 fill-current" />
                {tt('default')}
              </Badge>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-fg-3" title={role.description || ''}>
            {role.description || '—'}
          </p>
        </div>
        {(canSet || showDelete) && (
          <Dropdown>
            <DropdownTrigger asChild>
              <button
                type="button"
                title={tt('more')}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
                className="-mr-1.5 -mt-1 rounded-full p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg data-[state=open]:bg-surface-3 data-[state=open]:text-fg cursor-pointer"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownTrigger>
            <DropdownContent>
              {/* 菜单渲染在 Portal 里，但 React 事件仍会冒泡到卡片，这里拦下避免误触发编辑 */}
              <div onClick={(e) => e.stopPropagation()}>
                {canSet && (
                  <DropdownItem onSelect={onEdit}>
                    <Pencil className="h-4 w-4 text-fg-3" />
                    {tt('edit')}
                  </DropdownItem>
                )}
                {showSetDefault && (
                  <DropdownItem onSelect={onSetDefault}>
                    <Star className="h-4 w-4 text-fg-3" />
                    {tt('setDefault')}
                  </DropdownItem>
                )}
                {showDelete && (
                  <>
                    <DropdownSeparator />
                    <DropdownItem danger onSelect={onDelete}>
                      <Trash2 className="h-4 w-4" />
                      {tt('delete')}
                    </DropdownItem>
                  </>
                )}
              </div>
            </DropdownContent>
          </Dropdown>
        )}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <StatTile label={tt('colSend')}>{send}</StatTile>
        <StatTile label={tt('colAccount')}>{account}</StatTile>
        <StatTile label={tt('perms')}>
          {permCount === null ? (
            <span className="text-fg-3">—</span>
          ) : (
            <div className="w-full">
              <span className="tabular-nums text-fg">
                {permCount}
                <span className="text-fg-3"> / {permTotal}</span>
              </span>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface-3">
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-300"
                  style={{ width: `${Math.round(ratio * 100)}%` }}
                />
              </div>
            </div>
          )}
        </StatTile>
      </div>

      <div className="mt-4 space-y-2.5 border-t border-line pt-3.5 text-xs">
        <InfoRow icon={<Globe className="h-3.5 w-3.5" />} label={tt('colDomains')}>
          {role.availDomain.length === 0 ? (
            <span className="text-fg-2">{tt('allDomains')}</span>
          ) : (
            <TagList items={role.availDomain} tone="green" />
          )}
        </InfoRow>
        <InfoRow icon={<Ban className="h-3.5 w-3.5" />} label={tt('colBan')}>
          {role.banEmail.length === 0 ? (
            <span className="text-fg-3">{tt('none')}</span>
          ) : (
            <TagList items={role.banEmail} tone="amber" />
          )}
        </InfoRow>
        <InfoRow icon={<ArrowUpDown className="h-3.5 w-3.5" />} label={tt('sort')}>
          <span className="tabular-nums text-fg-2">{role.sort ?? '—'}</span>
        </InfoRow>
      </div>
    </div>
  )
}

function StatTile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-surface-2/70 px-3 py-2.5">
      <span className="truncate text-[11px] text-fg-3">{label}</span>
      <div className="flex min-h-5 min-w-0 items-center text-[13px] font-medium">{children}</div>
    </div>
  )
}

function InfoRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="flex w-20 shrink-0 items-center gap-1.5 text-fg-3">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

function TagList({ items, tone, max = 3 }: { items: string[]; tone: 'green' | 'amber'; max?: number }) {
  const shown = items.slice(0, max)
  const rest = items.length - shown.length
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1" title={items.join('\n')}>
      {shown.map((item) => (
        <Badge key={item} tone={tone} className="max-w-[160px]">
          <span className="min-w-0 truncate">{item}</span>
        </Badge>
      ))}
      {rest > 0 && <Badge tone="gray">+{rest}</Badge>}
    </div>
  )
}
