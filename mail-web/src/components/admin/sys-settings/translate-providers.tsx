import { useEffect, useState, type KeyboardEvent } from 'react'
import { ArrowDown, ArrowUp, Check, ListRestart, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Input } from '@/components/ui'
import { http } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Field, IconAction, Switch } from '../kit'
import { fmt, type Tt } from './dict'
import { DialogFooter, FormStack, type TranslateProviderData } from './shared'

const MAX_PROVIDERS = 10

const errText = (err: unknown) => (err instanceof Error ? err.message : String(err))

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}

interface TranslateTestResp {
  provider: string
  model: string
  input: string
  output: string
  ms: number
}

/* ------------------------------ 单个服务的编辑表单 ------------------------------ */

function ProviderForm({
  provider,
  canSet,
  tt,
  onCancel,
  onSaved,
}: {
  /** 为 null 时新增 */
  provider: TranslateProviderData | null
  canSet: boolean
  tt: Tt
  onCancel: () => void
  onSaved: () => Promise<void>
}) {
  const [name, setName] = useState(provider?.name || '')
  const [baseUrl, setBaseUrl] = useState(provider?.baseUrl || '')
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState(provider?.model || '')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string; input?: string; ms?: number } | null>(null)
  const [models, setModels] = useState<string[] | null>(null)
  const [loadingModels, setLoadingModels] = useState(false)
  const [modelListOpen, setModelListOpen] = useState(false)

  // 密钥留空时，后端按 id 沿用已保存的
  const form = () => ({
    id: provider?.id,
    name: name.trim(),
    baseUrl: baseUrl.trim(),
    model: model.trim(),
    ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
  })

  const submit = async () => {
    if (saving) return
    setSaving(true)
    try {
      await http.post('/setting/translateProvider/save', { ...form(), enabled: provider?.enabled ?? true })
      toast.success(tt('saveSuccess'))
      await onSaved()
    } catch (err) {
      toast.error(errText(err))
    } finally {
      setSaving(false)
    }
  }

  const test = async () => {
    setTesting(true)
    setResult(null)
    try {
      const r = await http.post<TranslateTestResp>('/setting/translateTest', form())
      setResult({ ok: true, text: r.output, input: r.input, ms: r.ms })
    } catch (err) {
      setResult({ ok: false, text: errText(err) })
    } finally {
      setTesting(false)
    }
  }

  const fetchModels = async () => {
    setLoadingModels(true)
    try {
      const list = await http.post<string[]>('/setting/translateModels', form())
      setModels(list)
      setModelListOpen(true)
      if (list.length === 0) toast.info(tt('noModels'))
    } catch (err) {
      toast.error(errText(err))
    } finally {
      setLoadingModels(false)
    }
  }

  // 输入框同时用作筛选；当前值恰好是某个模型时显示全部
  const keyword = model.trim().toLowerCase()
  const shownModels =
    models && keyword && !models.includes(model.trim())
      ? models.filter((m) => m.toLowerCase().includes(keyword))
      : models

  const enter = (e: KeyboardEvent) => {
    if (e.key === 'Enter') void submit()
  }

  return (
    <>
      <FormStack>
        <Field label={tt('translateProviderName')}>
          <Input
            autoFocus
            value={name}
            maxLength={40}
            placeholder={baseUrl.trim() ? hostOf(baseUrl.trim()) : tt('translateProviderNameHint')}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={enter}
          />
        </Field>
        <Field label={tt('translateBaseUrl')} hint={tt('translateBaseUrlHint')}>
          <Input value={baseUrl} placeholder="https://api.openai.com/v1" onChange={(e) => setBaseUrl(e.target.value)} onKeyDown={enter} />
        </Field>
        <Field label="API Key" hint={provider?.apiKey ? tt('keepUnchanged') : undefined}>
          <Input value={apiKey} placeholder={provider?.apiKey || 'sk-...'} onChange={(e) => setApiKey(e.target.value)} onKeyDown={enter} />
        </Field>
        <Field label={tt('translateModel')}>
          <div className="flex gap-2">
            <Input
              value={model}
              placeholder="gpt-4o-mini / deepseek-chat"
              onChange={(e) => {
                setModel(e.target.value)
                if (models) setModelListOpen(true)
              }}
              onKeyDown={enter}
            />
            <Button
              variant="secondary"
              className="h-10 shrink-0"
              disabled={loadingModels || !canSet || !baseUrl.trim()}
              title={baseUrl.trim() ? undefined : tt('fetchModelsNeedUrl')}
              onClick={fetchModels}
            >
              {loadingModels ? <Loader2 className="h-4 w-4 animate-spin" /> : <ListRestart className="h-4 w-4" />}
              {tt('fetchModels')}
            </Button>
          </div>
          {models && models.length > 0 && modelListOpen && (
            <div className="mt-2 rounded-xl border border-line bg-surface-2/40">
              <div className="flex items-center justify-between border-b border-line px-3 py-1.5 text-[11.5px] text-fg-3">
                <span>{fmt(tt('modelCount'), { n: shownModels?.length ?? 0, total: models.length })}</span>
                <button type="button" onClick={() => setModelListOpen(false)} className="cursor-pointer hover:text-fg">
                  {tt('collapse')}
                </button>
              </div>
              <div className="max-h-52 overflow-y-auto p-1">
                {shownModels && shownModels.length > 0 ? (
                  shownModels.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setModel(m)
                        setModelListOpen(false)
                      }}
                      className={cn(
                        'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left font-mono text-[12.5px] transition-colors hover:bg-surface-3',
                        m === model.trim() ? 'text-accent-ink' : 'text-fg-2'
                      )}
                    >
                      <span className="truncate">{m}</span>
                      {m === model.trim() && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  ))
                ) : (
                  <div className="px-2.5 py-3 text-center text-xs text-fg-3">{tt('noMatchedModels')}</div>
                )}
              </div>
            </div>
          )}
        </Field>
        {result && (
          <div
            className={cn(
              'rounded-xl px-3.5 py-2.5 text-[13px]',
              result.ok
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'bg-red-500/10 text-red-600 dark:text-red-400'
            )}
          >
            {result.ok ? (
              <>
                <div className="font-medium">{fmt(tt('testSuccess'), { ms: result.ms ?? 0 })}</div>
                <dl className="mt-2 grid gap-2 text-fg-2">
                  {result.input && (
                    <div>
                      <dt className="text-[11.5px] font-medium text-fg-3">{tt('testSampleInput')}</dt>
                      <dd className="mt-0.5 whitespace-pre-wrap break-words">{result.input}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-[11.5px] font-medium text-fg-3">{tt('testSampleOutput')}</dt>
                    <dd className="mt-0.5 whitespace-pre-wrap break-words text-fg">{result.text}</dd>
                  </div>
                </dl>
              </>
            ) : (
              <div className="whitespace-pre-wrap break-words">{result.text}</div>
            )}
          </div>
        )}
      </FormStack>
      <DialogFooter
        left={
          <Button variant="secondary" disabled={testing || !canSet || !baseUrl.trim() || !model.trim()} onClick={test}>
            {testing && <Loader2 className="h-4 w-4 animate-spin" />}
            {tt('testConnection')}
          </Button>
        }
      >
        <Button variant="ghost" onClick={onCancel}>
          {tt('cancel')}
        </Button>
        <Button variant="primary" disabled={saving || !canSet || !baseUrl.trim() || !model.trim()} onClick={() => void submit()}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {tt('save')}
        </Button>
      </DialogFooter>
    </>
  )
}

/* ------------------------------ 服务列表 ------------------------------ */

export function TranslateProvidersPanel({
  providers,
  fallbackAi,
  canSet,
  tt,
  onChanged,
}: {
  providers: TranslateProviderData[]
  /** 列表都失败时是否会用 Workers AI 兜底 */
  fallbackAi: boolean
  canSet: boolean
  tt: Tt
  onChanged: () => Promise<void>
}) {
  const [editing, setEditing] = useState<TranslateProviderData | 'new' | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  // 「确认删除」几秒后自动复原
  useEffect(() => {
    if (!confirmDelete) return
    const timer = window.setTimeout(() => setConfirmDelete(null), 3000)
    return () => window.clearTimeout(timer)
  }, [confirmDelete])

  const run = async (key: string, action: () => Promise<unknown>) => {
    if (busy) return
    setBusy(key)
    try {
      await action()
      await onChanged()
    } catch (err) {
      toast.error(errText(err))
    } finally {
      setBusy(null)
    }
  }

  const toggle = (item: TranslateProviderData, enabled: boolean) =>
    run(`toggle-${item.id}`, () => http.put('/setting/translateProvider/toggle', { id: item.id, enabled }))

  const move = (index: number, delta: -1 | 1) => {
    const ids = providers.map((p) => p.id)
    const target = index + delta
    if (target < 0 || target >= ids.length) return
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    return run(`move-${providers[index].id}`, () => http.put('/setting/translateProvider/sort', { ids }))
  }

  const remove = (item: TranslateProviderData) => {
    if (confirmDelete !== item.id) {
      setConfirmDelete(item.id)
      return
    }
    setConfirmDelete(null)
    return run(`delete-${item.id}`, async () => {
      await http.delete('/setting/translateProvider/delete', { id: item.id })
      toast.success(tt('delSuccess'))
    })
  }

  if (editing) {
    return (
      <ProviderForm
        provider={editing === 'new' ? null : editing}
        canSet={canSet}
        tt={tt}
        onCancel={() => setEditing(null)}
        onSaved={async () => {
          await onChanged()
          setEditing(null)
        }}
      />
    )
  }

  // 第一个已启用且配置完整的服务会被优先使用
  const firstActive = providers.find((p) => p.enabled && p.baseUrl && p.model)?.id

  return (
    <>
      <p className="mb-3 text-xs leading-relaxed text-fg-3">
        {tt('translateProvidersOrderHint')}
        {fallbackAi ? tt('translateProvidersFallbackOn') : ''}
      </p>

      {providers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong px-4 py-8 text-center text-[13px] text-fg-3">
          {tt('translateProvidersEmpty')}
        </div>
      ) : (
        <ol className="space-y-2">
          {providers.map((item, index) => (
            <li
              key={item.id}
              className={cn(
                'flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors',
                item.enabled ? 'border-line bg-surface' : 'border-line bg-surface-2/50 opacity-70'
              )}
            >
              <span
                className={cn(
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold',
                  item.id === firstActive ? 'bg-accent text-white' : 'bg-surface-3 text-fg-2'
                )}
              >
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-[13px] font-medium text-fg">{item.name || hostOf(item.baseUrl)}</span>
                  {item.id === firstActive && (
                    <span className="shrink-0 rounded-full bg-accent-soft px-1.5 py-px text-[10.5px] font-medium text-accent-ink">
                      {tt('translateProviderPrimary')}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11.5px] text-fg-3">
                  <span className="truncate font-mono">{item.model}</span>
                  <span>·</span>
                  <span className="truncate">{hostOf(item.baseUrl)}</span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <IconAction title={tt('moveUp')} disabled={!canSet || !!busy || index === 0} onClick={() => void move(index, -1)}>
                  <ArrowUp className="h-3.5 w-3.5" />
                </IconAction>
                <IconAction
                  title={tt('moveDown')}
                  disabled={!canSet || !!busy || index === providers.length - 1}
                  onClick={() => void move(index, 1)}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </IconAction>
                <IconAction title={tt('edit')} disabled={!canSet || !!busy} onClick={() => setEditing(item)}>
                  <Pencil className="h-3.5 w-3.5" />
                </IconAction>
                {confirmDelete === item.id ? (
                  <button
                    type="button"
                    onClick={() => void remove(item)}
                    className="rounded-full bg-red-500/10 px-2 py-1 text-[11px] font-medium text-red-600 transition-colors hover:bg-red-500/18 cursor-pointer dark:text-red-400"
                  >
                    {tt('confirmDelete')}
                  </button>
                ) : (
                  <IconAction title={tt('delete')} danger disabled={!canSet || !!busy} onClick={() => void remove(item)}>
                    {busy === `delete-${item.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  </IconAction>
                )}
                <span className="ml-1.5">
                  <Switch
                    checked={item.enabled}
                    disabled={!canSet || !!busy}
                    loading={busy === `toggle-${item.id}`}
                    aria-label={tt('enable')}
                    onChange={(on) => void toggle(item, on)}
                  />
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}

      <DialogFooter
        left={
          <span className="text-xs text-fg-3">
            {fmt(tt('translateProvidersCount'), { n: providers.length, max: MAX_PROVIDERS })}
          </span>
        }
      >
        <Button variant="primary" disabled={!canSet || providers.length >= MAX_PROVIDERS} onClick={() => setEditing('new')}>
          <Plus className="h-4 w-4" />
          {tt('translateProviderAdd')}
        </Button>
      </DialogFooter>
    </>
  )
}
