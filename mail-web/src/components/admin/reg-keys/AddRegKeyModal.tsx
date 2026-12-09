import { useEffect, useState, type KeyboardEvent } from 'react'
import { toast } from 'sonner'
import { Dices, KeyRound, Minus, Plus } from 'lucide-react'
import { http } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { Button, Input, Modal } from '@/components/ui'
import { cn } from '@/lib/utils'
import { Field, Select, pick } from '../kit'
import { generateRandomCode, localDateAfter, toExpireUtc } from './format'

export interface RoleOption {
  roleId: number
  name: string
  isDefault?: number
}

const MAX_COUNT = 99999

const DICT = {
  zh: {
    title: '添加注册码',
    desc: '用户注册时填写该注册码，即可获得对应身份。',
    code: '注册码',
    codePh: '输入或随机生成注册码',
    gen: '随机生成',
    role: '身份',
    rolePh: '选择注册后的身份',
    expire: '有效期至',
    expireHint: '有效期包含所选当天',
    count: '可用次数',
    cancel: '取消',
    add: '添加',
    d7: '7 天',
    d30: '30 天',
    d90: '90 天',
    y1: '1 年',
    emptyCode: '注册码不能为空',
    emptyRole: '身份类型不能为空',
    emptyTime: '有效时间不能为空',
    emptyCount: '可用次数不能为空',
    success: '添加成功',
  },
  en: {
    title: 'Add invite code',
    desc: 'Users who register with this code get the selected role.',
    code: 'Invite code',
    codePh: 'Enter or generate a code',
    gen: 'Generate',
    role: 'Role',
    rolePh: 'Role assigned on registration',
    expire: 'Valid until',
    expireHint: 'The selected day is included',
    count: 'Available uses',
    cancel: 'Cancel',
    add: 'Add',
    d7: '7 days',
    d30: '30 days',
    d90: '90 days',
    y1: '1 year',
    emptyCode: 'Invite code cannot be empty',
    emptyRole: 'Role cannot be empty',
    emptyTime: 'Valid until time cannot be empty',
    emptyCount: 'Available count cannot be empty',
    success: 'Added',
  },
}

export function AddRegKeyModal({
  open,
  onOpenChange,
  lang,
  roles,
  onAdded,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  lang: Lang
  roles: RoleOption[]
  onAdded: () => void
}) {
  const tt = pick(lang, DICT)
  const [code, setCode] = useState('')
  const [roleId, setRoleId] = useState<number | null>(null)
  const [expireDate, setExpireDate] = useState('')
  const [count, setCount] = useState('1')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (open) setCode(generateRandomCode())
  }, [open])

  useEffect(() => {
    if (roleId !== null && roles.length && !roles.some((r) => r.roleId === roleId)) setRoleId(null)
  }, [roles, roleId])

  const today = localDateAfter(0)
  const presets: Array<{ label: string; value: string }> = [
    { label: tt('d7'), value: localDateAfter(7) },
    { label: tt('d30'), value: localDateAfter(30) },
    { label: tt('d90'), value: localDateAfter(90) },
    { label: tt('y1'), value: localDateAfter(1, 'year') },
  ]

  const countNum = Number(count)
  const setCountClamped = (n: number) => setCount(String(Math.min(MAX_COUNT, Math.max(1, Math.floor(n) || 1))))

  const submit = async () => {
    if (submitting) return
    const trimmed = code.trim()
    if (!trimmed) return void toast.error(tt('emptyCode'))
    if (!roleId) return void toast.error(tt('emptyRole'))
    if (!expireDate) return void toast.error(tt('emptyTime'))
    if (!count || !Number.isFinite(countNum) || countNum < 1) return void toast.error(tt('emptyCount'))

    setSubmitting(true)
    try {
      await http.post('/regKey/add', {
        code: trimmed,
        roleId,
        count: Math.min(MAX_COUNT, Math.floor(countNum)),
        expireTime: toExpireUtc(expireDate),
      })
      toast.success(tt('success'))
      setCode('')
      onOpenChange(false)
      onAdded()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setSubmitting(false)
    }
  }

  const onEnter = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      void submit()
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={tt('title')}
      description={tt('desc')}
      icon={<KeyRound className="h-5 w-5" />}
    >
      <div className="space-y-4">
        <Field label={tt('code')}>
          <div className="relative">
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={onEnter}
              placeholder={tt('codePh')}
              className="pr-28 font-mono"
              autoFocus
            />
            <button
              type="button"
              onClick={() => setCode(generateRandomCode())}
              className="absolute right-1.5 top-1/2 inline-flex h-7 -translate-y-1/2 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-accent transition-colors hover:bg-accent-soft cursor-pointer"
            >
              <Dices className="h-3.5 w-3.5" />
              {tt('gen')}
            </button>
          </div>
        </Field>

        <Field label={tt('role')}>
          <Select<number>
            value={roleId}
            onChange={setRoleId}
            options={roles.map((r) => ({ value: r.roleId, label: r.name }))}
            placeholder={tt('rolePh')}
            className="w-full h-10"
          />
        </Field>

        <Field label={tt('expire')} hint={tt('expireHint')}>
          <Input
            type="date"
            value={expireDate}
            min={today}
            onChange={(e) => setExpireDate(e.target.value)}
            onKeyDown={onEnter}
            className={cn(!expireDate && 'text-fg-3')}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setExpireDate(p.value)}
                className={cn(
                  'h-7 rounded-full px-3 text-xs font-medium transition-colors cursor-pointer',
                  expireDate === p.value ? 'bg-accent-soft text-accent-ink' : 'bg-surface-2 text-fg-2 hover:bg-surface-3'
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </Field>

        <Field label={tt('count')}>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10 shrink-0"
              disabled={countNum <= 1}
              onClick={() => setCountClamped(countNum - 1)}
            >
              <Minus className="h-4 w-4" />
            </Button>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_COUNT}
              value={count}
              onChange={(e) => setCount(e.target.value.replace(/[^\d]/g, '').slice(0, 5))}
              onBlur={() => count && setCountClamped(countNum)}
              onKeyDown={onEnter}
              className="text-center tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10 shrink-0"
              disabled={countNum >= MAX_COUNT}
              onClick={() => setCountClamped(countNum + 1)}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </Field>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {tt('cancel')}
          </Button>
          <Button variant="primary" onClick={submit} disabled={submitting}>
            {tt('add')}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
