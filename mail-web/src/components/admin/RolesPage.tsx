import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pencil, Plus, RotateCw, Star, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { http, ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui'
import {
  Badge,
  IconAction,
  PageShell,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  TableState,
  pick,
  useConfirm,
  type AdminPageProps,
} from './kit'
import { findPermByKey, type PermNode } from './roles/PermTree'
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
  const showActions = canSet || canDelete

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

  const colSpan = 7 + (showActions ? 1 : 0)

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
      <Table>
        <THead>
          <TH>{tt('colRole')}</TH>
          <TH>{tt('colDesc')}</TH>
          <TH>{tt('colSend')}</TH>
          <TH>{tt('colAccount')}</TH>
          <TH>{tt('colDomains')}</TH>
          <TH>{tt('colBan')}</TH>
          <TH>{tt('colSort')}</TH>
          {showActions && <TH className="text-right">{tt('colActions')}</TH>}
        </THead>
        <TBody>
          <TableState colSpan={colSpan} loading={loading && roles.length === 0} empty={roles.length === 0} emptyText={tt('empty')} />
          {roles.map((role) => {
            const isDef = Boolean(role.isDefault)
            const busy = busyId === role.roleId
            return (
              <TR key={role.roleId} className={cn(loading && 'opacity-60')}>
                <TD>
                  <div className="flex items-center gap-2">
                    <span className="max-w-[180px] truncate font-medium text-fg" title={role.name}>
                      {role.name}
                    </span>
                    {isDef && <Badge tone="blue">{tt('default')}</Badge>}
                  </div>
                </TD>
                <TD>
                  <span className="block max-w-[220px] truncate text-fg-2" title={role.description || ''}>
                    {role.description || <span className="text-fg-3">—</span>}
                  </span>
                </TD>
                <TD>{renderSend(role)}</TD>
                <TD>{renderAccount(role)}</TD>
                <TD>
                  {role.availDomain.length === 0 ? (
                    <span className="text-fg-3">{tt('allDomains')}</span>
                  ) : (
                    <TagList items={role.availDomain} tone="green" />
                  )}
                </TD>
                <TD>
                  {role.banEmail.length === 0 ? <span className="text-fg-3">—</span> : <TagList items={role.banEmail} tone="amber" />}
                </TD>
                <TD className="tabular-nums text-fg-2">{role.sort ?? '—'}</TD>
                {showActions && (
                  <TD className="text-right">
                    <div className="inline-flex items-center gap-0.5">
                      {canSet && (
                        <IconAction title={tt('edit')} onClick={() => openEdit(role)}>
                          <Pencil className="h-4 w-4" />
                        </IconAction>
                      )}
                      {canSet && (
                        <IconAction
                          title={isDef ? tt('isDefault') : tt('setDefault')}
                          disabled={isDef || busy}
                          onClick={() => void setDefault(role)}
                        >
                          <Star className={cn('h-4 w-4', isDef && 'fill-current text-accent')} />
                        </IconAction>
                      )}
                      {canDelete && (
                        <IconAction
                          title={isDef ? tt('defaultNoDelete') : tt('delete')}
                          danger
                          disabled={isDef || busy}
                          onClick={() => void remove(role)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </IconAction>
                      )}
                    </div>
                  </TD>
                )}
              </TR>
            )
          })}
        </TBody>
      </Table>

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

function TagList({ items, tone, max = 2 }: { items: string[]; tone: 'green' | 'amber'; max?: number }) {
  const shown = items.slice(0, max)
  const rest = items.length - shown.length
  return (
    <div className="flex max-w-[260px] flex-wrap items-center gap-1" title={items.join('\n')}>
      {shown.map((item) => (
        <Badge key={item} tone={tone} className="max-w-[160px]">
          <span className="min-w-0 truncate">{item}</span>
        </Badge>
      ))}
      {rest > 0 && <Badge tone="gray">+{rest}</Badge>}
    </div>
  )
}
