import React, { useMemo, useState } from 'react'
import { Check, Loader2, Plus, ShieldCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { http, ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button, Input, Modal } from '@/components/ui'
import { Field } from '../kit'
import { PermTree, collectPermIds, idsToCheckedLeaves, type PermNode } from './PermTree'
import type { Role, RolesText, SendType } from '../RolesPage'

const EMAIL_RE = /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~.-]+@([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/
const DOMAIN_RE = /^(?!:\/\/)([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/

const isBanTarget = (v: string) => EMAIL_RE.test(v) || DOMAIN_RE.test(v) || v === '*'

export type RoleFormTarget = { mode: 'add' } | { mode: 'set'; role: Role }

export function RoleFormModal({
  open,
  onOpenChange,
  target,
  tt,
  tree,
  treeLoading,
  treeError,
  onReloadTree,
  domainOptions,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  target: RoleFormTarget
  tt: RolesText
  tree: PermNode[]
  treeLoading: boolean
  treeError: boolean
  onReloadTree: () => void
  domainOptions: string[]
  onSaved: () => void
}) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={target.mode === 'add' ? tt('addTitle') : tt('editTitle')}
      description={target.mode === 'set' ? target.role.name : undefined}
      icon={<ShieldCheck className="h-5 w-5" />}
      maxWidth="max-w-xl lg:max-w-5xl"
    >
      <RoleForm
        target={target}
        tt={tt}
        tree={tree}
        treeLoading={treeLoading}
        treeError={treeError}
        onReloadTree={onReloadTree}
        domainOptions={domainOptions}
        onCancel={() => onOpenChange(false)}
        onSaved={onSaved}
      />
    </Modal>
  )
}

function RoleForm({
  target,
  tt,
  tree,
  treeLoading,
  treeError,
  onReloadTree,
  domainOptions,
  onCancel,
  onSaved,
}: {
  target: RoleFormTarget
  tt: RolesText
  tree: PermNode[]
  treeLoading: boolean
  treeError: boolean
  onReloadTree: () => void
  domainOptions: string[]
  onCancel: () => void
  onSaved: () => void
}) {
  const role = target.mode === 'set' ? target.role : null

  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [banEmail, setBanEmail] = useState<string[]>(role?.banEmail ?? [])
  const [availDomain, setAvailDomain] = useState<string[]>(role?.availDomain ?? [])
  const [sort, setSort] = useState<number | null>(role ? role.sort : 0)
  const [sendType, setSendType] = useState<SendType>(role?.sendType || 'count')
  const [sendCount, setSendCount] = useState<number | null>(role ? role.sendCount : 0)
  const [accountCount, setAccountCount] = useState<number | null>(role ? role.accountCount : 0)
  const [checkedIds, setCheckedIds] = useState<number[]>(role?.permIds ?? [])
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const [saving, setSaving] = useState(false)

  // 以角色原始 permIds 为准，树加载完成后再展开为叶子集合
  const checked = useMemo(() => idsToCheckedLeaves(tree, checkedIds), [tree, checkedIds])
  const allExpanded = tree.length > 0 && tree.every((n) => !n.children?.length || expanded.has(n.permId))
  const leafIds = useMemo(() => {
    const ids = new Set<number>()
    const walk = (nodes: PermNode[]) =>
      nodes.forEach((node) => (node.children?.length ? walk(node.children) : ids.add(node.permId)))
    walk(tree)
    return ids
  }, [tree])
  const leafTotal = leafIds.size

  const save = async () => {
    if (saving) return
    if (!name.trim()) {
      toast.error(tt('emptyName'))
      return
    }
    if (tree.length === 0) return
    const params = {
      name: name.trim(),
      description,
      banEmail,
      sendType,
      sendCount,
      accountCount,
      sort,
      isDefault: 0,
      availDomain,
      permIds: collectPermIds(tree, checked),
    }
    setSaving(true)
    try {
      if (role) {
        await http.put('/role/set', { ...params, roleId: role.roleId })
        toast.success(tt('saveSuccess'))
      } else {
        await http.post('/role/add', params)
        toast.success(tt('addSuccess'))
      }
      onSaved()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  const onEnter = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void save()
    }
  }

  const renderExtra = (node: PermNode) => {
    if (node.permKey === 'email:send') {
      return (
        <>
          {(sendType === 'count' || sendType === 'day') && (
            <NumberInput value={sendCount} onChange={setSendCount} min={0} max={99999} placeholder={tt('total')} />
          )}
          <Segmented<SendType>
            value={sendType}
            onChange={setSendType}
            options={[
              { value: 'count', label: tt('total') },
              { value: 'day', label: tt('daily') },
              { value: 'internal', label: tt('internal') },
              { value: 'ban', label: tt('ban') },
            ]}
          />
        </>
      )
    }
    if (node.permKey === 'account:add') {
      return <NumberInput value={accountCount} onChange={setAccountCount} min={0} max={99999} placeholder={tt('total')} />
    }
    return null
  }

  return (
    <div>
      <div className="-mx-4 max-h-[min(66vh,640px)] overflow-y-auto px-4 pb-1 sm:-mx-5 sm:px-5 lg:grid lg:max-h-none lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-7 lg:overflow-visible">
        <div className="space-y-5 lg:-mx-1.5 lg:max-h-[min(68vh,620px)] lg:overflow-y-auto lg:px-1.5 lg:pb-1">
          <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
            <Field label={tt('roleName')}>
              <Input
                value={name}
                maxLength={12}
                autoFocus
                placeholder={tt('roleNamePh')}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={onEnter}
              />
            </Field>
            <Field label={tt('sort')}>
              <NumberInput value={sort} onChange={setSort} min={0} max={9999} placeholder={tt('sort')} size="md" />
            </Field>
          </div>

          <Field label={tt('description')}>
            <Input
              value={description}
              maxLength={30}
              placeholder={tt('descriptionPh')}
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={onEnter}
            />
          </Field>

          <Field label={tt('banEmail')} hint={tt('banEmailHint')}>
            <BanEmailInput value={banEmail} onChange={setBanEmail} tt={tt} />
          </Field>

          <Field label={tt('availDomain')} hint={tt('availDomainHint')}>
            <DomainPicker value={availDomain} onChange={setAvailDomain} options={domainOptions} tt={tt} />
          </Field>
        </div>

        <div className="mt-5 flex min-h-0 flex-col lg:mt-0 lg:max-h-[min(68vh,620px)]">
          <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-fg-2">
              {tt('perms')}
              {!treeLoading && leafTotal > 0 && (
                <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] tabular-nums text-accent">
                  {[...checked].filter((id) => leafIds.has(id)).length} / {leafTotal}
                </span>
              )}
            </span>
            <Segmented<'expand' | 'collapse'>
              value={allExpanded ? 'expand' : 'collapse'}
              onChange={(v) =>
                setExpanded(v === 'expand' ? new Set(tree.filter((n) => n.children?.length).map((n) => n.permId)) : new Set())
              }
              options={[
                { value: 'expand', label: tt('expand') },
                { value: 'collapse', label: tt('collapse') },
              ]}
            />
          </div>
          <div className="min-h-0 flex-1 rounded-2xl border border-line bg-surface p-1.5 lg:overflow-y-auto">
            {treeLoading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="h-5 w-5 animate-spin text-accent" />
              </div>
            ) : treeError || tree.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-8 text-[13px] text-fg-3">
                <span>{tt('treeLoadFailed')}</span>
                <Button size="sm" variant="soft" onClick={onReloadTree}>
                  {tt('retry')}
                </Button>
              </div>
            ) : (
              <PermTree
                tree={tree}
                checked={checked}
                onCheckedChange={(next) => setCheckedIds([...next])}
                expanded={expanded}
                onExpandedChange={setExpanded}
                renderExtra={renderExtra}
              />
            )}
          </div>
        </div>
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          {tt('cancel')}
        </Button>
        <Button variant="primary" onClick={() => void save()} disabled={saving || treeLoading || tree.length === 0}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {tt('save')}
        </Button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function NumberInput({
  value,
  onChange,
  min,
  max,
  placeholder,
  size = 'sm',
}: {
  value: number | null
  onChange: (value: number | null) => void
  min: number
  max: number
  placeholder?: string
  size?: 'sm' | 'md'
}) {
  return (
    <input
      type="number"
      inputMode="numeric"
      value={value ?? ''}
      min={min}
      max={max}
      step={1}
      placeholder={placeholder}
      onChange={(e) => {
        const raw = e.target.value
        if (raw === '') {
          onChange(null)
          return
        }
        const n = Math.floor(Number(raw))
        if (Number.isNaN(n)) return
        onChange(Math.min(max, Math.max(min, n)))
      }}
      className={cn(
        'rounded-xl border border-line-strong bg-surface px-3 tabular-nums text-fg placeholder:text-fg-3 transition-[border-color,box-shadow] hover:border-fg-3/50 focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/12',
        size === 'sm' ? 'h-8 w-24 text-[13px]' : 'h-10 w-full text-sm'
      )}
    />
  )
}

function Segmented<V extends string>({
  value,
  onChange,
  options,
}: {
  value: V
  onChange: (value: V) => void
  options: Array<{ value: V; label: string }>
}) {
  return (
    <div className="inline-flex rounded-full bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            'h-7 cursor-pointer whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors',
            value === o.value ? 'bg-surface text-accent-ink shadow-card' : 'text-fg-3 hover:text-fg'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function BanEmailInput({ value, onChange, tt }: { value: string[]; onChange: (v: string[]) => void; tt: RolesText }) {
  const [draft, setDraft] = useState('')

  const commit = (raw: string) => {
    const items = Array.from(new Set(raw.split(/[,，]/).map((s) => s.trim()).filter(Boolean)))
    if (items.length === 0) {
      setDraft('')
      return
    }
    const next = [...value]
    const invalid: string[] = []
    for (const item of items) {
      if (!isBanTarget(item)) invalid.push(item)
      else if (!next.includes(item)) next.push(item)
    }
    if (invalid.length) toast.error(tt('invalidBan').replace('{v}', invalid.join(', ')))
    onChange(next)
    setDraft('')
  }

  return (
    <div className="flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-2 py-1.5 transition-[border-color,box-shadow] focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/12 hover:border-fg-3/50">
      {value.map((item) => (
        <span
          key={item}
          className="inline-flex items-center gap-1 rounded-full bg-amber-50 py-0.5 pl-2.5 pr-1 text-xs font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
        >
          {item}
          <button
            type="button"
            onClick={() => onChange(value.filter((v) => v !== item))}
            className="cursor-pointer rounded-full p-0.5 hover:bg-amber-100 dark:hover:bg-amber-500/20"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => {
          const v = e.target.value
          if (/[,，]$/.test(v)) commit(v)
          else setDraft(v)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault()
            commit(draft)
          } else if (e.key === 'Backspace' && draft === '' && value.length > 0) {
            onChange(value.slice(0, -1))
          }
        }}
        onBlur={() => draft.trim() && commit(draft)}
        onPaste={(e) => {
          const text = e.clipboardData.getData('text')
          if (/[,，\n]/.test(text)) {
            e.preventDefault()
            commit(draft + text.replace(/\n/g, ','))
          }
        }}
        placeholder={value.length ? '' : tt('banEmailPh')}
        className="h-7 min-w-[140px] flex-1 bg-transparent px-1.5 text-sm text-fg placeholder:text-fg-3 focus:outline-none"
      />
    </div>
  )
}

function DomainPicker({
  value,
  onChange,
  options,
  tt,
}: {
  value: string[]
  onChange: (v: string[]) => void
  options: string[]
  tt: RolesText
}) {
  // 角色里保存过、但当前站点已不存在的域名，单独展示以便移除
  const stale = value.filter((d) => !options.includes(d))
  const toggle = (d: string) => onChange(value.includes(d) ? value.filter((v) => v !== d) : [...value, d])

  if (options.length === 0 && stale.length === 0) {
    return <p className="text-xs text-fg-3">{tt('noDomains')}</p>
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((d) => {
        const on = value.includes(d)
        return (
          <button
            key={d}
            type="button"
            onClick={() => toggle(d)}
            aria-pressed={on}
            className={cn(
              'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors',
              on
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'border-line-strong bg-surface text-fg-2 hover:bg-surface-2 hover:text-fg'
            )}
          >
            {on ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Plus className="h-3.5 w-3.5 shrink-0 opacity-60" />}
            {d}
          </button>
        )
      })}
      {stale.map((d) => (
        <button
          key={d}
          type="button"
          title={tt('staleDomain')}
          onClick={() => toggle(d)}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-line-strong px-3 text-[13px] text-fg-3 line-through hover:text-fg"
        >
          {d}
          <X className="h-3.5 w-3.5" />
        </button>
      ))}
    </div>
  )
}
