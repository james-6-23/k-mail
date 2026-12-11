import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { toastCopied } from '@/lib/toast'
import { Brush, Clock, Copy, History, KeyRound, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { http } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { Button } from '@/components/ui'
import { cn, copyToClipboard } from '@/lib/utils'
import {
  Badge,
  Checkbox,
  EmptyState,
  IconAction,
  LoadingBlock,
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
    emptyDesc: '开启「注册码」后，新用户注册时必须填写有效的注册码。每个注册码可设置可用次数、有效期和注册后获得的身份。',
    timesLeft: '剩 {n} 次',
    expiredOn: '已过期',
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
    emptyDesc: 'When invite codes are required, new users must enter a valid code to register. Each code has a usage limit, expiry and the role users get.',
    timesLeft: '{n} left',
    expiredOn: 'Expired',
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

  const refresh = () => void load()

  // 输入停顿后自动搜索
  const searchedRef = useRef('')
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (codeRef.current.trim() === searchedRef.current) return
      searchedRef.current = codeRef.current.trim()
      search()
    }, 400)
    return () => window.clearTimeout(id)
  }, [code])

  const copyCode = async (value: string) => {
    if (await copyToClipboard(value)) toastCopied(tt('copied'))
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

  const filters: Array<{ key: StatusFilter; label: string; dot?: string }> = [
    { key: 'all', label: tt('all') },
    { key: 'active', label: tt('active'), dot: 'bg-emerald-500' },
    { key: 'exhausted', label: tt('exhausted'), dot: 'bg-amber-500' },
    { key: 'expired', label: tt('expired'), dot: 'bg-red-500' },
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
          <div className="inline-flex h-9 min-w-0 max-w-full items-center overflow-x-auto rounded-xl bg-surface-2 p-0.5 [scrollbar-width:none] max-sm:flex-1 [&::-webkit-scrollbar]:hidden">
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
                  'inline-flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-2.5 text-[13px] transition-colors cursor-pointer sm:px-3',
                  status === f.key ? 'bg-surface font-medium text-fg shadow-card' : 'text-fg-3 hover:text-fg'
                )}
              >
                {f.dot && <span className={cn('h-1.5 w-1.5 rounded-full', f.dot)} />}
                {f.label}
                <span className="tabular-nums text-fg-3">{counts[f.key]}</span>
              </button>
            ))}
          </div>
          <Button variant="ghost" size="icon" className="ml-auto" title={tt('refresh')} onClick={refresh} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </Button>
        </>
      }
    >
      {canDelete && selected.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-2xl bg-accent-soft px-4 py-2.5 text-[13px] text-accent-ink">
          <span className="font-medium">{tt('selected').replace('{n}', String(selected.size))}</span>
          <button
            type="button"
            className="text-xs underline-offset-2 hover:underline cursor-pointer"
            onClick={() => setSelected(new Set())}
          >
            {tt('cancelSelect')}
          </button>
          <Button variant="danger" size="sm" className="ml-auto" onClick={deleteSelected} disabled={deleting}>
            <Trash2 className="h-3.5 w-3.5" />
            {tt('deleteSelected')}
          </Button>
        </div>
      )}

      {!loading && list.length === 0 && !code.trim() ? (
        <div className="rc-group">
          <EmptyState
            icon={<KeyRound className="h-6 w-6" />}
            title={tt('empty')}
            description={tt('emptyDesc')}
            action={
              canAdd ? (
                <Button variant="primary" size="sm" onClick={openAdd}>
                  <Plus className="h-4 w-4" />
                  {tt('add')}
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          <Table className="hidden md:block" tableClassName="table-fixed min-w-[860px]">
            <colgroup>
              {canDelete && <col className="w-[52px]" />}
              <col />
              <col className="w-[120px]" />
              <col className="w-[110px]" />
              <col className="w-[150px]" />
              <col className="w-[170px]" />
              <col className="w-[160px]" />
              <col className="w-[112px]" />
            </colgroup>
            <THead>
              {canDelete && (
                <TH>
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
              <TH className="text-right">{tt('remaining')}</TH>
              <TH className="pl-8">{tt('role')}</TH>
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
              {pageRows.map((row) => (
                <TR key={row.regKeyId} selected={selected.has(row.regKeyId)} className="group">
                  {canDelete && (
                    <TD>
                      <Checkbox checked={selected.has(row.regKeyId)} onChange={(v) => toggleRow(row.regKeyId, v)} />
                    </TD>
                  )}
                  <TD>
                    <CodeChip code={row.code} title={tt('clickToCopy')} onCopy={() => copyCode(row.code)} />
                  </TD>
                  <TD>
                    <StatusBadge row={row} tt={tt} />
                  </TD>
                  <TD className="text-right">
                    <span className={cn('tabular-nums', isExhausted(row) ? 'text-fg-3/70' : 'font-medium text-fg')}>
                      {row.count || 0}
                    </span>
                  </TD>
                  <TD className="pl-8">
                    <span className="inline-flex max-w-full rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-medium text-fg-2">
                      <span className="truncate">{row.roleName || tt('noRole')}</span>
                    </span>
                  </TD>
                  <TD>
                    <ExpireCell row={row} tt={tt} lang={lang} />
                  </TD>
                  <TD className="whitespace-nowrap tabular-nums text-fg-2">
                    {row.createTime ? formatDateTime(row.createTime, lang) : ''}
                  </TD>
                  <TD className="text-right">
                    <div className="inline-flex items-center gap-0.5">
                      <span className="inline-flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        <IconAction title={tt('copy')} onClick={() => copyCode(row.code)}>
                          <Copy className="h-4 w-4" />
                        </IconAction>
                        <IconAction title={tt('history')} onClick={() => setHistoryKey(row)}>
                          <History className="h-4 w-4" />
                        </IconAction>
                      </span>
                      {canDelete && (
                        <IconAction title={tt('delete')} danger disabled={deleting} onClick={() => deleteOne(row)}>
                          <Trash2 className="h-4 w-4" />
                        </IconAction>
                      )}
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>

          {/* 小屏幕用卡片列表代替表格 */}
          <div className="space-y-2.5 md:hidden">
            {loading && list.length === 0 ? (
              <LoadingBlock />
            ) : pageRows.length === 0 ? (
              <div className="rc-group py-10 text-center text-[13px] text-fg-3">
                {list.length === 0 ? tt('empty') : tt('emptyFiltered')}
              </div>
            ) : (
              pageRows.map((row) => (
                <div
                  key={row.regKeyId}
                  className={cn('rc-group p-4', selected.has(row.regKeyId) && 'ring-1 ring-accent/40')}
                >
                  <div className="flex items-start gap-3">
                    {canDelete && (
                      <span className="pt-0.5">
                        <Checkbox checked={selected.has(row.regKeyId)} onChange={(v) => toggleRow(row.regKeyId, v)} />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <CodeChip code={row.code} title={tt('clickToCopy')} onCopy={() => copyCode(row.code)} />
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <StatusBadge row={row} tt={tt} />
                        <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-medium text-fg-2">
                          {row.roleName || tt('noRole')}
                        </span>
                        <span className="text-[11px] text-fg-3">
                          {tt('timesLeft').replace('{n}', String(row.count || 0))}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <IconAction title={tt('history')} onClick={() => setHistoryKey(row)}>
                        <History className="h-4 w-4" />
                      </IconAction>
                      {canDelete && (
                        <IconAction title={tt('delete')} danger disabled={deleting} onClick={() => deleteOne(row)}>
                          <Trash2 className="h-4 w-4" />
                        </IconAction>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-xs">
                    <ExpireCell row={row} tt={tt} lang={lang} inline />
                    <span className="shrink-0 tabular-nums text-fg-3">
                      {row.createTime ? formatDateTime(row.createTime, lang) : ''}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}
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

type RegKeyText = (key: keyof (typeof DICT)['zh']) => string

function CodeChip({ code, title, onCopy }: { code: string; title: string; onCopy: () => void }) {
  return (
    <button
      type="button"
      title={title}
      onClick={onCopy}
      className="group/code -mx-1.5 inline-flex max-w-full items-center gap-2 rounded-lg px-1.5 py-0.5 font-mono text-[13px] font-semibold text-fg transition-colors hover:bg-accent-soft hover:text-accent-ink cursor-pointer"
    >
      <KeyRound className="h-3.5 w-3.5 shrink-0 text-fg-3" />
      <span className="truncate">{code}</span>
      <Copy className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover/code:opacity-70" />
    </button>
  )
}

function StatusBadge({ row, tt }: { row: RegKeyRow; tt: RegKeyText }) {
  const exhausted = isExhausted(row)
  const expired = isExpiredRow(row)
  if (!exhausted && !expired) {
    return (
      <Badge tone="green">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        {tt('active')}
      </Badge>
    )
  }
  return (
    <div className="flex flex-wrap gap-1">
      {exhausted && (
        <Badge tone="amber">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          {tt('exhausted')}
        </Badge>
      )}
      {expired && (
        <Badge tone="red">
          <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
          {tt('expired')}
        </Badge>
      )}
    </div>
  )
}

/** 有效期：主行显示剩余天数（快到期时变色），副行显示具体日期 */
function ExpireCell({ row, tt, lang, inline }: { row: RegKeyRow; tt: RegKeyText; lang: Lang; inline?: boolean }) {
  if (!row.expireTime) {
    return <span className="text-fg-3">{tt('expiredOn')}</span>
  }
  const left = daysLeft(row.expireTime)
  const urgent = left <= 1
  const soon = left <= 3
  const label = urgent ? tt('today') : tt('daysLeft').replace('{n}', String(left))
  return (
    <div className={cn(inline && 'flex items-center gap-2')}>
      <div
        className={cn(
          'inline-flex items-center gap-1.5 font-medium',
          urgent ? 'text-red-600 dark:text-red-400' : soon ? 'text-amber-600 dark:text-amber-400' : 'text-fg'
        )}
      >
        <Clock className="h-3.5 w-3.5 shrink-0" />
        {label}
      </div>
      <div className={cn('text-[11px] tabular-nums text-fg-3', !inline && 'mt-0.5')}>
        {formatExpireDate(row.expireTime, lang)}
      </div>
    </div>
  )
}
