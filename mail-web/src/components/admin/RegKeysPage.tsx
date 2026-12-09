import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Brush, Copy, History, KeyRound, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { http } from '@/lib/api'
import { Button } from '@/components/ui'
import { cn, copyToClipboard } from '@/lib/utils'
import {
  Badge,
  Checkbox,
  IconAction,
  PageShell,
  Pagination,
  SearchInput,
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
import { AddRegKeyModal, type RoleOption } from './reg-keys/AddRegKeyModal'
import { RegKeyHistoryModal } from './reg-keys/RegKeyHistoryModal'
import { daysLeft, formatDateTime, formatExpireDate } from './reg-keys/format'

interface RegKeyRow {
  regKeyId: number
  code: string
  count: number
  roleId: number
  roleName: string
  userId: number
  /** 后端已将过期的置为 null */
  expireTime: string | null
  createTime: string
}

type StatusFilter = 'all' | 'active' | 'exhausted' | 'expired'

const PAGE_SIZE = 20

const DICT = {
  zh: {
    title: '注册码',
    description: '管理邀请注册码：设置可用次数、注册后的身份与有效期。',
    add: '添加注册码',
    clear: '清除失效',
    refresh: '刷新',
    search: '输入注册码搜索',
    all: '全部',
    active: '可用',
    exhausted: '已用尽',
    expired: '已过期',
    code: '注册码',
    status: '状态',
    remaining: '剩余次数',
    role: '身份',
    validUntil: '有效期至',
    createTime: '创建时间',
    actions: '操作',
    copy: '复制',
    history: '使用记录',
    delete: '删除',
    empty: '没有任何注册码',
    emptyFiltered: '没有符合条件的注册码',
    copied: '已复制',
    copyFailed: '复制失败',
    clickToCopy: '点击复制',
    selected: '已选 {n} 项',
    deleteSelected: '删除所选',
    cancelSelect: '取消选择',
    delTitle: '删除注册码',
    delConfirm: '确认删除注册码「{code}」？删除后将无法再使用该注册码注册。',
    batchDelConfirm: '确认删除选中的 {n} 个注册码？',
    delSuccess: '删除成功',
    clearTitle: '清除失效注册码',
    clearConfirm: '确认清除所有不可用的注册码？（已用尽或已过期）',
    clearSuccess: '清除成功',
    confirmClear: '清除',
    confirmDelete: '删除',
    daysLeft: '剩 {n} 天',
    today: '今天到期',
    noRole: '未知身份',
  },
  en: {
    title: 'Invite codes',
    description: 'Manage registration invite codes: usage count, assigned role and expiry.',
    add: 'Add invite code',
    clear: 'Clear invalid',
    refresh: 'Refresh',
    search: 'Search invite code',
    all: 'All',
    active: 'Active',
    exhausted: 'Exhausted',
    expired: 'Expired',
    code: 'Invite code',
    status: 'Status',
    remaining: 'Remaining uses',
    role: 'Role',
    validUntil: 'Valid until',
    createTime: 'Created',
    actions: 'Actions',
    copy: 'Copy',
    history: 'Usage history',
    delete: 'Delete',
    empty: 'No invite codes yet',
    emptyFiltered: 'No invite codes match the filter',
    copied: 'Copied',
    copyFailed: 'Copy failed',
    clickToCopy: 'Click to copy',
    selected: '{n} selected',
    deleteSelected: 'Delete selected',
    cancelSelect: 'Clear selection',
    delTitle: 'Delete invite code',
    delConfirm: 'Delete invite code "{code}"? It can no longer be used to register.',
    batchDelConfirm: 'Delete the {n} selected invite codes?',
    delSuccess: 'Deleted',
    clearTitle: 'Clear invalid invite codes',
    clearConfirm: 'Clear all unusable invite codes (exhausted or expired)?',
    clearSuccess: 'Cleared',
    confirmClear: 'Clear',
    confirmDelete: 'Delete',
    daysLeft: '{n} days left',
    today: 'Expires today',
    noRole: 'Unknown role',
  },
}

function isExhausted(row: RegKeyRow) {
  return !row.count
}

function isExpiredRow(row: RegKeyRow) {
  return !row.expireTime
}

export default function RegKeysPage({ lang, hasPerm }: AdminPageProps) {
  const tt = pick(lang, DICT)
  const { confirm, confirmElement } = useConfirm(lang)

  const canAdd = hasPerm('reg-key:add')
  const canDelete = hasPerm('reg-key:delete')

  const [code, setCode] = useState('')
  const codeRef = useRef('')
  const [list, setList] = useState<RegKeyRow[]>([])
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState<StatusFilter>('all')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [deleting, setDeleting] = useState(false)
  const [clearing, setClearing] = useState(false)

  const [roles, setRoles] = useState<RoleOption[]>([])
  const [addOpen, setAddOpen] = useState(false)
  const [historyKey, setHistoryKey] = useState<RegKeyRow | null>(null)

  const reqId = useRef(0)

  const load = useCallback(async (showLoading = true) => {
    const id = ++reqId.current
    if (showLoading) setLoading(true)
    try {
      const data = await http.get<RegKeyRow[]>('/regKey/list', { code: codeRef.current || undefined })
      if (id !== reqId.current) return
      setList(Array.isArray(data) ? data : [])
      setSelected(new Set())
    } catch (err) {
      if (id !== reqId.current) return
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      if (id === reqId.current) setLoading(false)
    }
  }, [])

  const loadRoles = useCallback(async () => {
    try {
      const data = await http.get<RoleOption[]>('/role/selectUse')
      setRoles(Array.isArray(data) ? data : [])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    }
  }, [])

  useEffect(() => {
    void load()
    if (canAdd) void loadRoles()
  }, [load, loadRoles, canAdd])

  const counts = useMemo(() => {
    let active = 0
    let exhausted = 0
    let expired = 0
    for (const row of list) {
      if (isExhausted(row)) exhausted++
      if (isExpiredRow(row)) expired++
      if (!isExhausted(row) && !isExpiredRow(row)) active++
    }
    return { all: list.length, active, exhausted, expired }
  }, [list])

  const filtered = useMemo(() => {
    switch (status) {
      case 'active':
        return list.filter((r) => !isExhausted(r) && !isExpiredRow(r))
      case 'exhausted':
        return list.filter(isExhausted)
      case 'expired':
        return list.filter(isExpiredRow)
      default:
        return list
    }
  }, [list, status])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const pageAllSelected = pageRows.length > 0 && pageRows.every((r) => selected.has(r.regKeyId))
  const pageSomeSelected = pageRows.some((r) => selected.has(r.regKeyId))

  const search = () => {
    setPage(1)
    void load()
  }

  const refresh = () => {
    codeRef.current = ''
    setCode('')
    setPage(1)
    void load()
  }

  const copyCode = async (value: string) => {
    if (await copyToClipboard(value)) toast.success(tt('copied'))
    else toast.error(tt('copyFailed'))
  }

  const toggleRow = (id: number, next: boolean) => {
    setSelected((prev) => {
      const s = new Set(prev)
      if (next) s.add(id)
      else s.delete(id)
      return s
    })
  }

  const togglePage = (next: boolean) => {
    setSelected((prev) => {
      const s = new Set(prev)
      pageRows.forEach((r) => (next ? s.add(r.regKeyId) : s.delete(r.regKeyId)))
      return s
    })
  }

  const doDelete = async (ids: number[]) => {
    if (!ids.length) return
    setDeleting(true)
    try {
      await http.delete('/regKey/delete', { regKeyIds: ids.join(',') })
      toast.success(tt('delSuccess'))
      await load(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setDeleting(false)
    }
  }

  const deleteOne = async (row: RegKeyRow) => {
    const ok = await confirm({
      title: tt('delTitle'),
      description: tt('delConfirm').replace('{code}', row.code),
      confirmText: tt('confirmDelete'),
      danger: true,
    })
    if (ok) await doDelete([row.regKeyId])
  }

  const deleteSelected = async () => {
    const ids = [...selected]
    const ok = await confirm({
      title: tt('delTitle'),
      description: tt('batchDelConfirm').replace('{n}', String(ids.length)),
      confirmText: tt('confirmDelete'),
      danger: true,
    })
    if (ok) await doDelete(ids)
  }

  const clearNotUse = async () => {
    const ok = await confirm({
      title: tt('clearTitle'),
      description: tt('clearConfirm'),
      confirmText: tt('confirmClear'),
      danger: true,
    })
    if (!ok) return
    setClearing(true)
    try {
      await http.delete('/regKey/clearNotUse')
      toast.success(tt('clearSuccess'))
      await load(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setClearing(false)
    }
  }

  const openAdd = () => {
    void loadRoles()
    setAddOpen(true)
  }

  const filters: Array<{ key: StatusFilter; label: string }> = [
    { key: 'all', label: tt('all') },
    { key: 'active', label: tt('active') },
    { key: 'exhausted', label: tt('exhausted') },
    { key: 'expired', label: tt('expired') },
  ]

  const colSpan = canDelete ? 8 : 7

  return (
    <PageShell
      title={tt('title')}
      description={tt('description')}
      actions={
        <>
          {canDelete && (
            <Button variant="outline" onClick={clearNotUse} disabled={clearing}>
              <Brush className="h-4 w-4" />
              {tt('clear')}
            </Button>
          )}
          {canAdd && (
            <Button variant="primary" onClick={openAdd}>
              <Plus className="h-4 w-4" />
              {tt('add')}
            </Button>
          )}
        </>
      }
      toolbar={
        <>
          <SearchInput
            value={code}
            onChange={(v) => {
              codeRef.current = v
              setCode(v)
            }}
            onSubmit={search}
            placeholder={tt('search')}
          />
          <div className="flex flex-wrap items-center gap-1 rounded-full bg-surface-2 p-1">
            {filters.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  setStatus(f.key)
                  setPage(1)
                  setSelected(new Set())
                }}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors cursor-pointer',
                  status === f.key ? 'bg-surface text-fg shadow-card' : 'text-fg-3 hover:text-fg'
                )}
              >
                {f.label}
                <span className="tabular-nums text-fg-3">{counts[f.key]}</span>
              </button>
            ))}
          </div>
          <Button variant="ghost" size="icon" title={tt('refresh')} onClick={refresh} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </Button>
          {canDelete && selected.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              <span className="text-xs text-fg-3">{tt('selected').replace('{n}', String(selected.size))}</span>
              <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                {tt('cancelSelect')}
              </Button>
              <Button variant="danger" size="sm" onClick={deleteSelected} disabled={deleting}>
                <Trash2 className="h-3.5 w-3.5" />
                {tt('deleteSelected')}
              </Button>
            </div>
          )}
        </>
      }
    >
      <Table>
        <THead>
          {canDelete && (
            <TH className="w-10">
              <Checkbox
                checked={pageAllSelected}
                indeterminate={pageSomeSelected}
                disabled={pageRows.length === 0}
                onChange={togglePage}
              />
            </TH>
          )}
          <TH>{tt('code')}</TH>
          <TH>{tt('status')}</TH>
          <TH>{tt('remaining')}</TH>
          <TH>{tt('role')}</TH>
          <TH>{tt('validUntil')}</TH>
          <TH>{tt('createTime')}</TH>
          <TH className="text-right">{tt('actions')}</TH>
        </THead>
        <TBody>
          <TableState
            colSpan={colSpan}
            loading={loading && list.length === 0}
            empty={!loading && pageRows.length === 0}
            emptyText={list.length === 0 ? tt('empty') : tt('emptyFiltered')}
          />
          {pageRows.map((row) => {
            const exhausted = isExhausted(row)
            const expired = isExpiredRow(row)
            const left = row.expireTime ? daysLeft(row.expireTime) : 0
            return (
              <TR key={row.regKeyId} selected={selected.has(row.regKeyId)}>
                {canDelete && (
                  <TD className="w-10">
                    <Checkbox checked={selected.has(row.regKeyId)} onChange={(v) => toggleRow(row.regKeyId, v)} />
                  </TD>
                )}
                <TD>
                  <button
                    type="button"
                    title={tt('clickToCopy')}
                    onClick={() => copyCode(row.code)}
                    className="inline-flex max-w-[260px] items-center gap-2 rounded-lg px-1.5 py-0.5 -mx-1.5 font-mono text-[13px] font-semibold text-fg transition-colors hover:bg-accent-soft hover:text-accent-ink cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5 shrink-0 text-fg-3" />
                    <span className="truncate">{row.code}</span>
                  </button>
                </TD>
                <TD>
                  <div className="flex flex-wrap gap-1">
                    {!exhausted && !expired && <Badge tone="green">{tt('active')}</Badge>}
                    {exhausted && <Badge tone="red">{tt('exhausted')}</Badge>}
                    {expired && <Badge tone="red">{tt('expired')}</Badge>}
                  </div>
                </TD>
                <TD>
                  {exhausted ? (
                    <span className="text-fg-3">0</span>
                  ) : (
                    <span className="tabular-nums font-medium">{row.count}</span>
                  )}
                </TD>
                <TD>
                  <Badge tone="blue">{row.roleName || tt('noRole')}</Badge>
                </TD>
                <TD>
                  {row.expireTime ? (
                    <div className="flex items-center gap-2">
                      <span>{formatExpireDate(row.expireTime, lang)}</span>
                      <span className={cn('text-xs', left <= 3 ? 'text-amber-600 dark:text-amber-400' : 'text-fg-3')}>
                        {left <= 1 ? tt('today') : tt('daysLeft').replace('{n}', String(left))}
                      </span>
                    </div>
                  ) : (
                    <span className="text-fg-3">—</span>
                  )}
                </TD>
                <TD className="text-fg-2">{row.createTime ? formatDateTime(row.createTime, lang) : ''}</TD>
                <TD className="text-right">
                  <div className="inline-flex items-center gap-0.5">
                    <IconAction title={tt('copy')} onClick={() => copyCode(row.code)}>
                      <Copy className="h-4 w-4" />
                    </IconAction>
                    <IconAction title={tt('history')} onClick={() => setHistoryKey(row)}>
                      <History className="h-4 w-4" />
                    </IconAction>
                    {canDelete && (
                      <IconAction title={tt('delete')} danger disabled={deleting} onClick={() => deleteOne(row)}>
                        <Trash2 className="h-4 w-4" />
                      </IconAction>
                    )}
                  </div>
                </TD>
              </TR>
            )
          })}
        </TBody>
      </Table>
      <Pagination page={safePage} pageSize={PAGE_SIZE} total={filtered.length} onChange={setPage} lang={lang} />

      {canAdd && (
        <AddRegKeyModal
          open={addOpen}
          onOpenChange={setAddOpen}
          lang={lang}
          roles={roles}
          onAdded={() => {
            void load(false)
          }}
        />
      )}
      <RegKeyHistoryModal regKey={historyKey} onClose={() => setHistoryKey(null)} lang={lang} />
      {confirmElement}
    </PageShell>
  )
}
