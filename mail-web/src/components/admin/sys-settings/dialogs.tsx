import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown, ImagePlus, ListRestart, Loader2, Pencil, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Input } from '@/components/ui'
import { http } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Field, Select, Switch, Textarea, TableState, Table, THead, TH, TBody, TR, TD, IconAction } from '../kit'
import { fmt, type Tt } from './dict'
import {
  DialogFooter,
  FormStack,
  NumberField,
  Segmented,
  TagInput,
  fileToDataUrl,
  isEmail,
  isEmailOrDomain,
  isIpUrl,
  isNumeric,
  splitList,
  toOssDomain,
  type NoticeData,
  type SaveFn,
  type SettingData,
} from './shared'

interface BaseProps {
  setting: SettingData
  saving: boolean
  onSave: SaveFn
  tt: Tt
  canSet: boolean
}

function SaveButton({ saving, disabled, onClick, tt, className }: { saving: boolean; disabled?: boolean; onClick: () => void; tt: Tt; className?: string }) {
  return (
    <Button variant="primary" disabled={saving || disabled} onClick={onClick} className={className}>
      {saving && <Loader2 className="h-4 w-4 animate-spin" />}
      {tt('save')}
    </Button>
  )
}

function EnableSwitch({ value, onChange, tt, disabled }: { value: number; onChange: (v: number) => void; tt: Tt; disabled?: boolean }) {
  return (
    <label className="inline-flex items-center gap-2 text-[13px] text-fg-2">
      <Switch checked={value === 0} onChange={(on) => onChange(on ? 0 : 1)} disabled={disabled} />
      {value === 0 ? tt('enable') : tt('disable')}
    </label>
  )
}

/* -------------------------------- 网站标题 -------------------------------- */

export function TitleForm({ setting, saving, onSave, tt, canSet }: BaseProps) {
  const [title, setTitle] = useState(setting.title || 'K-Mail')
  const submit = () => onSave({ title: title.trim() || 'K-Mail' })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <Input autoFocus value={title} placeholder="K-Mail" onChange={(e) => setTitle(e.target.value)} />
      <DialogFooter>
        <Button type="submit" variant="primary" disabled={saving || !canSet}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {tt('save')}
        </Button>
      </DialogFooter>
    </form>
  )
}

/* -------------------------------- 邮箱前缀 -------------------------------- */

export function EmailPrefixForm({ setting, saving, onSave, tt, canSet }: BaseProps) {
  const [min, setMin] = useState(Math.min(20, Math.max(1, setting.minEmailPrefix || 1)))
  const [filter, setFilter] = useState<string[]>(Array.isArray(setting.emailPrefixFilter) ? [...setting.emailPrefixFilter] : [])
  const submit = () => onSave({ minEmailPrefix: min, emailPrefixFilter: filter })
  return (
    <>
      <FormStack>
        <Field label={tt('atLeast')}>
          <NumberField value={min} onChange={setMin} min={1} max={20} suffix={tt('character')} className="w-44" onEnter={submit} />
        </Field>
        <Field label={tt('mustNotContain')}>
          <TagInput value={filter} onChange={setFilter} tt={tt} />
        </Field>
      </FormStack>
      <DialogFooter>
        <SaveButton saving={saving} disabled={!canSet} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}

/* -------------------------------- 登录背景 -------------------------------- */

export function BackgroundForm({
  setting,
  saving,
  tt,
  canSet,
  onSaveBackground,
}: Omit<BaseProps, 'onSave'> & { onSaveBackground: (image: string) => Promise<boolean> }) {
  const [mode, setMode] = useState<'url' | 'local'>('url')
  const [url, setUrl] = useState(setting.background?.startsWith('http') ? setting.background : '')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [urlBroken, setUrlBroken] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [preview])

  const submit = async () => {
    if (saving) return
    let image = ''
    if (mode === 'local') {
      if (!file) {
        toast.error(tt('pickImageFirst'))
        return
      }
      image = await fileToDataUrl(file)
    } else {
      if (url && !url.startsWith('http')) {
        toast.error(tt('imageLinkErrorMsg'))
        return
      }
      image = url
    }
    await onSaveBackground(image)
  }

  return (
    <>
      <div className="mb-4">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'url', label: tt('imageLink') },
            { value: 'local', label: tt('localUpload') },
          ]}
        />
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) {
            setFile(f)
            setPreview(URL.createObjectURL(f))
          }
          e.target.value = ''
        }}
      />

      {mode === 'url' ? (
        <Field label={tt('backgroundUrlDesc')} hint={tt('backgroundEmptyHint')}>
          <Input
            autoFocus
            value={url}
            placeholder="https://"
            onChange={(e) => {
              setUrl(e.target.value)
              setUrlBroken(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
            }}
          />
          {url.startsWith('http') && !urlBroken && (
            <img
              src={url}
              alt=""
              onError={() => setUrlBroken(true)}
              className="mt-3 aspect-video w-full rounded-xl border border-line object-cover"
            />
          )}
        </Field>
      ) : preview ? (
        <div className="space-y-2">
          <img src={preview} alt="" className="aspect-video w-full rounded-xl border border-line object-cover" />
          <div className="flex items-center justify-between gap-3 text-xs text-fg-3">
            <span className="truncate">{file?.name}</span>
            <Button variant="ghost" size="sm" onClick={() => fileRef.current?.click()}>
              <ImagePlus className="h-3.5 w-3.5" />
              {tt('rechooseImage')}
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-surface-2 text-fg-3 transition-colors hover:border-accent hover:text-accent cursor-pointer"
        >
          <Upload className="h-6 w-6" strokeWidth={1.6} />
          <span className="text-[13px]">{tt('chooseImage')}</span>
        </button>
      )}

      <DialogFooter>
        <SaveButton saving={saving} disabled={!canSet} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}

/* -------------------------------- Resend -------------------------------- */

export function ResendForm({ setting, saving, onSave, tt, canSet, initialDomain }: BaseProps & { initialDomain?: string }) {
  const domains = setting.domainList || []
  const [domain, setDomain] = useState(initialDomain && domains.includes(initialDomain) ? initialDomain : domains[0] || '')
  const [token, setToken] = useState('')
  const submit = () => {
    if (!domain) return
    onSave({ resendTokens: { [domain.slice(1)]: token } })
  }
  return (
    <>
      <FormStack>
        <Field label={tt('domain')}>
          <Select value={domain} onChange={setDomain} options={domains.map((d) => ({ value: d, label: d }))} className="w-full" />
        </Field>
        <Field label={tt('token')} hint={tt('addResendTokenDesc')}>
          <Input
            autoFocus
            value={token}
            placeholder={setting.resendTokens?.[domain.slice(1)] || 're_xxxxxxxx'}
            onChange={(e) => setToken(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
            }}
          />
        </Field>
      </FormStack>
      <DialogFooter>
        <SaveButton saving={saving} disabled={!canSet || !domain} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}

export function ResendList({ setting, tt, canSet, onEdit }: { setting: SettingData; tt: Tt; canSet: boolean; onEdit: (domain: string) => void }) {
  const list = Object.entries(setting.resendTokens || {})
  return (
    <div className="max-h-[60vh] overflow-y-auto">
      <Table>
        <THead>
          <TH>{tt('domain')}</TH>
          <TH>{tt('token')}</TH>
          {canSet && <TH className="w-12" />}
        </THead>
        <TBody>
          <TableState colSpan={canSet ? 3 : 2} loading={false} empty={list.length === 0} emptyText={tt('noTokens')} />
          {list.map(([key, value]) => (
            <TR key={key}>
              <TD className="font-medium">{key}</TD>
              <TD className="font-mono text-xs text-fg-2">{value}</TD>
              {canSet && (
                <TD className="text-right">
                  <IconAction title={tt('edit')} onClick={() => onEdit('@' + key)}>
                    <Pencil className="h-4 w-4" />
                  </IconAction>
                </TD>
              )}
            </TR>
          ))}
        </TBody>
      </Table>
    </div>
  )
}

/* -------------------------------- 黑名单 -------------------------------- */

export function BlacklistForm({
  setting,
  saving,
  tt,
  canSet,
  onSaveBlacklist,
}: Omit<BaseProps, 'onSave'> & { onSaveBlacklist: (form: { blackFrom: string; blackSubject: string; blackContent: string }) => Promise<boolean> }) {
  const [from, setFrom] = useState(splitList(setting.blackFrom))
  const [subject, setSubject] = useState(splitList(setting.blackSubject))
  const [content, setContent] = useState(splitList(setting.blackContent))
  const submit = () =>
    onSaveBlacklist({
      blackContent: content.join(','),
      blackSubject: subject.join(','),
      blackFrom: from.join(','),
    })
  return (
    <>
      <FormStack>
        <Field label={tt('blackFromDesc')}>
          <TagInput value={from} onChange={setFrom} validate={isEmailOrDomain} tt={tt} placeholder="spam@example.com, example.com" />
        </Field>
        <Field label={tt('blackSubjectDesc')}>
          <TagInput value={subject} onChange={setSubject} tt={tt} />
        </Field>
        <Field label={tt('blackContentDesc')}>
          <TagInput value={content} onChange={setContent} tt={tt} />
        </Field>
      </FormStack>
      <DialogFooter>
        <SaveButton saving={saving} disabled={!canSet} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}

/* -------------------------------- 自动清理 -------------------------------- */

export function AutoCleanForm({ setting, saving, onSave, tt, canSet }: BaseProps) {
  const [days, setDays] = useState(setting.autoCleanDays ?? 0)
  const [exclude, setExclude] = useState(splitList(setting.autoCleanExclude))
  const submit = () => onSave({ autoCleanDays: days, autoCleanExclude: exclude.join(',') })
  return (
    <>
      <FormStack>
        <Field label={tt('autoCleanDays')} hint={tt('autoCleanDesc')}>
          <NumberField value={days} onChange={setDays} min={0} max={3650} onEnter={submit} />
        </Field>
        <Field label={tt('autoCleanExclude')}>
          <TagInput value={exclude} onChange={setExclude} validate={isEmail} tt={tt} tone="amber" placeholder={tt('autoCleanExcludeDesc')} />
        </Field>
      </FormStack>
      <DialogFooter>
        <SaveButton saving={saving} disabled={!canSet} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}

/* -------------------------------- Telegram -------------------------------- */

export function TelegramForm({ setting, saving, onSave, tt, canSet }: BaseProps) {
  const [status, setStatus] = useState(setting.tgBotStatus)
  const [token, setToken] = useState('')
  const [chatIds, setChatIds] = useState(splitList(setting.tgChatId))
  const [customDomain, setCustomDomain] = useState(setting.customDomain || '')
  const [msgFrom, setMsgFrom] = useState(setting.tgMsgFrom)
  const [msgTo, setMsgTo] = useState(setting.tgMsgTo)
  const [msgText, setMsgText] = useState(setting.tgMsgText)

  const submit = () => {
    const form: Record<string, unknown> = {
      customDomain,
      tgBotStatus: status,
      tgChatId: chatIds.join(','),
      tgMsgFrom: msgFrom,
      tgMsgText: msgText,
      tgMsgTo: msgTo,
    }
    if (token) form.tgBotToken = token
    onSave(form)
  }

  const showHide = [
    { value: 'show', label: tt('show') },
    { value: 'hide', label: tt('hide') },
  ]

  return (
    <>
      <FormStack>
        <Field label={tt('tgBotToken')} hint={setting.tgBotToken ? tt('tgBotTokenKeep') : undefined}>
          <Input value={token} placeholder={setting.tgBotToken || tt('tgBotToken')} onChange={(e) => setToken(e.target.value)} />
        </Field>
        <Field label={tt('chatId')}>
          <TagInput value={chatIds} onChange={setChatIds} validate={isNumeric} tt={tt} tone="amber" placeholder={tt('toBotTokenDesc')} />
        </Field>
        <Field label={tt('customDomain')}>
          <Input value={customDomain} placeholder={tt('customDomainDesc')} onChange={(e) => setCustomDomain(e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={tt('from')}>
            <Select
              value={msgFrom}
              onChange={setMsgFrom}
              className="w-full"
              options={[...showHide, { value: 'only-name', label: tt('onlyName') }]}
            />
          </Field>
          <Field label={tt('recipient')}>
            <Select value={msgTo} onChange={setMsgTo} className="w-full" options={showHide} />
          </Field>
          <Field label={tt('emailText')}>
            <Select value={msgText} onChange={setMsgText} className="w-full" options={showHide} />
          </Field>
        </div>
      </FormStack>
      <DialogFooter left={<EnableSwitch value={status} onChange={setStatus} tt={tt} />}>
        <SaveButton saving={saving} disabled={!canSet} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}

/* ------------------------------ 第三方邮箱转发 ------------------------------ */

export function ForwardEmailForm({ setting, saving, onSave, tt, canSet }: BaseProps) {
  const [status, setStatus] = useState(setting.forwardStatus)
  const [emails, setEmails] = useState(splitList(setting.forwardEmail))
  const submit = () => onSave({ forwardStatus: status, forwardEmail: emails.join(',') })
  return (
    <>
      <TagInput value={emails} onChange={setEmails} validate={isEmail} tt={tt} tone="amber" placeholder={tt('otherEmailInputDesc')} />
      <DialogFooter left={<EnableSwitch value={status} onChange={setStatus} tt={tt} />}>
        <SaveButton saving={saving} disabled={!canSet} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}

/* -------------------------------- Webhook -------------------------------- */

const WEBHOOK_PAYLOAD_EXAMPLE = `{
  "emailId": 1,
  "sendEmail": "hello@example.com",
  "sendName": "hello",
  "toEmail": "admin@example.com",
  "toName": "admin",
  "subject": "Hello",
  "text": "Hello",
  "content": "<div>Hello</div>",
  "code": "123456",
  "createTime": "2099-12-30 23:59:59"
}`

export function WebhookForm({ setting, saving, onSave, tt, canSet }: BaseProps) {
  const [status, setStatus] = useState(setting.webhookStatus)
  const [url, setUrl] = useState(setting.webhookUrl || '')
  const [secret, setSecret] = useState(setting.webhookSecret || '')
  const [retry, setRetry] = useState(setting.webhookRetry ?? 0)
  const [formatShow, setFormatShow] = useState(false)

  const submit = () => {
    let r = Number(retry)
    if (isNaN(r) || r < 0) r = 0
    const finalUrl = toOssDomain(url.trim())
    if (isIpUrl(finalUrl)) {
      toast.warning(tt('webhookIpNotSupported'))
      return
    }
    onSave({ webhookStatus: status, webhookUrl: finalUrl, webhookRetry: r, webhookSecret: secret.trim() })
  }

  return (
    <>
      <FormStack>
        <Field label={tt('webhookUrl')}>
          <Input
            value={url}
            placeholder="https://example.com/webhook"
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
            }}
          />
        </Field>
        <Field label={tt('webhookSecret')} hint={tt('webhookSecretHint')}>
          <Input
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
            }}
          />
        </Field>
        <Field label={tt('webhookRetry')}>
          <NumberField value={retry} onChange={setRetry} min={0} max={5} className="w-32" />
        </Field>
        <div>
          <button
            type="button"
            onClick={() => setFormatShow((v) => !v)}
            className="inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline cursor-pointer"
          >
            {tt('webhookFormat')}
            <ChevronDown className={cn('h-4 w-4 transition-transform', formatShow && 'rotate-180')} />
          </button>
          {formatShow && (
            <div className="mt-2 space-y-2">
              <pre className="overflow-x-auto rounded-xl bg-surface-2 px-3.5 py-2.5 font-mono text-xs leading-relaxed text-fg-2">
                {'Content-Type: application/json\nAuthorization: <secret>'}
              </pre>
              <pre className="max-h-64 overflow-auto rounded-xl bg-surface-2 px-3.5 py-2.5 font-mono text-xs leading-relaxed text-fg-2">
                {WEBHOOK_PAYLOAD_EXAMPLE}
              </pre>
            </div>
          )}
        </div>
      </FormStack>
      <DialogFooter left={<EnableSwitch value={status} onChange={setStatus} tt={tt} />}>
        <SaveButton saving={saving} disabled={!canSet} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}

/* -------------------------------- 转发规则 -------------------------------- */

export function ForwardRulesForm({ setting, saving, onSave, tt, canSet }: BaseProps) {
  const [ruleType, setRuleType] = useState(setting.ruleType ?? 0)
  const [emails, setEmails] = useState(splitList(setting.ruleEmail))
  const submit = () => onSave({ ruleEmail: emails.join(','), ruleType })
  return (
    <>
      <Field label={tt('ruleUsers')}>
        <TagInput value={emails} onChange={setEmails} validate={isEmail} tt={tt} tone="amber" placeholder={tt('ruleUsersInputDesc')} />
      </Field>
      <DialogFooter
        left={
          <Segmented
            value={ruleType}
            onChange={setRuleType}
            options={[
              { value: 0, label: tt('forwardAll') },
              { value: 1, label: tt('rules') },
            ]}
          />
        }
      >
        <SaveButton saving={saving} disabled={!canSet} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}

/* -------------------------------- S3 -------------------------------- */

export function S3Form({ setting, saving, onSave, tt, canSet, onClear }: BaseProps & { onClear: () => Promise<boolean> }) {
  const [bucket, setBucket] = useState(setting.bucket || '')
  const [endpoint, setEndpoint] = useState(setting.endpoint || '')
  const [region, setRegion] = useState(setting.region || '')
  const [accessKey, setAccessKey] = useState('')
  const [secretKey, setSecretKey] = useState('')
  const [forcePathStyle, setForcePathStyle] = useState(setting.forcePathStyle ?? 1)
  const [clearing, setClearing] = useState(false)

  const submit = () => {
    const form: Record<string, unknown> = { bucket, endpoint, region, forcePathStyle }
    if (accessKey) form.s3AccessKey = accessKey
    if (secretKey) form.s3SecretKey = secretKey
    onSave(form)
  }

  const enter = (e: KeyboardEvent) => {
    if (e.key === 'Enter') submit()
  }

  return (
    <>
      <FormStack>
        <Field label="Bucket">
          <Input value={bucket} placeholder="Bucket" onChange={(e) => setBucket(e.target.value)} onKeyDown={enter} />
        </Field>
        <Field label="Endpoint">
          <Input value={endpoint} placeholder="https://" onChange={(e) => setEndpoint(e.target.value)} onKeyDown={enter} />
        </Field>
        <Field label="Region">
          <Input value={region} placeholder="auto" onChange={(e) => setRegion(e.target.value)} onKeyDown={enter} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Access key" hint={setting.s3AccessKey ? tt('keepUnchanged') : undefined}>
            <Input value={accessKey} placeholder={setting.s3AccessKey || 'Access key'} onChange={(e) => setAccessKey(e.target.value)} onKeyDown={enter} />
          </Field>
          <Field label="Secret key" hint={setting.s3SecretKey ? tt('keepUnchanged') : undefined}>
            <Input value={secretKey} placeholder={setting.s3SecretKey || 'Secret key'} onChange={(e) => setSecretKey(e.target.value)} onKeyDown={enter} />
          </Field>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-xl bg-surface-2 px-3.5 py-3">
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-fg">ForcePathStyle</div>
            <div className="mt-0.5 text-xs text-fg-3">{tt('forcePathStyleDesc')}</div>
          </div>
          <Switch checked={forcePathStyle === 0} onChange={(on) => setForcePathStyle(on ? 0 : 1)} />
        </div>
      </FormStack>
      <DialogFooter>
        <Button
          variant="danger"
          disabled={saving || !canSet}
          onClick={async () => {
            setClearing(true)
            await onClear()
            setClearing(false)
          }}
        >
          {clearing && <Loader2 className="h-4 w-4 animate-spin" />}
          {tt('clear')}
        </Button>
        <SaveButton saving={saving} disabled={!canSet} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}

/* ------------------------------ 人机验证次数 ------------------------------ */

export type VerifyCountField = 'regVerifyCount' | 'loginVerifyCount' | 'addVerifyCount'

export function VerifyCountForm({ setting, saving, onSave, tt, canSet, field }: BaseProps & { field: VerifyCountField }) {
  const [count, setCount] = useState(Math.max(1, setting[field] || 1))
  const submit = () => onSave({ [field]: count || 1 })
  return (
    <>
      <Field label={tt('verifyCountLabel')} hint={fmt(tt('rulesVerifyTitle'), { count })}>
        <NumberField value={count} onChange={setCount} min={1} onEnter={submit} className="w-40" />
      </Field>
      <DialogFooter>
        <SaveButton saving={saving} disabled={!canSet} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}

/* -------------------------------- Turnstile -------------------------------- */

export function TurnstileForm({ setting, saving, onSave, tt, canSet }: BaseProps) {
  const [siteKey, setSiteKey] = useState(setting.siteKey || '')
  const [secretKey, setSecretKey] = useState('')
  const submit = () => onSave({ siteKey, secretKey })
  const enter = (e: KeyboardEvent) => {
    if (e.key === 'Enter') submit()
  }
  return (
    <>
      <FormStack>
        <Field label="Site key">
          <Input autoFocus value={siteKey} placeholder="Site key" onChange={(e) => setSiteKey(e.target.value)} onKeyDown={enter} />
        </Field>
        <Field label="Secret key" hint={tt('turnstileSecretHint')}>
          <Input value={secretKey} placeholder={setting.secretKey || 'Secret key'} onChange={(e) => setSecretKey(e.target.value)} onKeyDown={enter} />
        </Field>
      </FormStack>
      <DialogFooter>
        <SaveButton saving={saving} disabled={!canSet} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}

/* -------------------------------- 公告弹窗 -------------------------------- */

export function NoticeForm({ setting, saving, onSave, tt, canSet, onPreview }: BaseProps & { onPreview: (data: NoticeData) => void }) {
  const [form, setForm] = useState<NoticeData>({
    notice: setting.notice,
    noticeContent: setting.noticeContent || '',
    noticeDuration: setting.noticeDuration ?? 0,
    noticeTitle: setting.noticeTitle || '',
    noticePosition: setting.noticePosition || '',
    noticeType: setting.noticeType || '',
    noticeOffset: setting.noticeOffset ?? 0,
    noticeWidth: setting.noticeWidth ?? 0,
  })
  const set = <K extends keyof NoticeData>(key: K, value: NoticeData[K]) => setForm((f) => ({ ...f, [key]: value }))

  const normalized = (): NoticeData => ({
    ...form,
    noticeOffset: form.noticeOffset || 0,
    noticeWidth: form.noticeWidth || 0,
    noticeDuration: form.noticeDuration || 0,
  })

  return (
    <>
      <div className="max-h-[62vh] space-y-4 overflow-y-auto pr-1">
        <Field label={tt('titleDesc')}>
          <Input value={form.noticeTitle} placeholder={tt('titleDesc')} onChange={(e) => set('noticeTitle', e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={tt('icon')}>
            <Select
              value={form.noticeType}
              onChange={(v) => set('noticeType', v)}
              className="w-full"
              placeholder="—"
              options={[
                { value: 'none', label: 'None' },
                { value: 'primary', label: 'Primary' },
                { value: 'success', label: 'Success' },
                { value: 'warning', label: 'Warning' },
                { value: 'info', label: 'Info' },
              ]}
            />
          </Field>
          <Field label={tt('position')}>
            <Select
              value={form.noticePosition}
              onChange={(v) => set('noticePosition', v)}
              className="w-full"
              placeholder="—"
              options={[
                { value: 'top-left', label: tt('topLeft') },
                { value: 'top-right', label: tt('topRight') },
                { value: 'bottom-left', label: tt('bottomLeft') },
                { value: 'bottom-right', label: tt('bottomRight') },
              ]}
            />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={tt('width')}>
            <NumberField value={form.noticeWidth} onChange={(v) => set('noticeWidth', v)} min={0} suffix="px" />
          </Field>
          <Field label={tt('offset')}>
            <NumberField value={form.noticeOffset} onChange={(v) => set('noticeOffset', v)} suffix="px" />
          </Field>
          <Field label={tt('duration')} hint={tt('durationHint')}>
            <NumberField value={form.noticeDuration} onChange={(v) => set('noticeDuration', v)} min={0} suffix="ms" />
          </Field>
        </div>
        <Field label={tt('noticeContent')}>
          <Textarea
            value={form.noticeContent}
            rows={12}
            placeholder={tt('noticeContentDesc')}
            onChange={(e) => set('noticeContent', e.target.value)}
            className="font-mono text-[13px]"
          />
        </Field>
      </div>
      <DialogFooter left={<EnableSwitch value={form.notice} onChange={(v) => set('notice', v)} tt={tt} />}>
        <Button variant="secondary" onClick={() => onPreview(normalized())}>
          {tt('preview')}
        </Button>
        <SaveButton saving={saving} disabled={!canSet} onClick={() => onSave({ ...normalized() })} tt={tt} />
      </DialogFooter>
    </>
  )
}

/* -------------------------------- 邮件翻译 -------------------------------- */

interface TranslateTestResp {
  provider: string
  model: string
  output: string
  ms: number
}

export function TranslateForm({ setting, saving, onSave, tt, canSet, onClear }: BaseProps & { onClear: () => Promise<boolean> }) {
  const [baseUrl, setBaseUrl] = useState(setting.translateBaseUrl || '')
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState(setting.translateModel || '')
  const [testing, setTesting] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string; ms?: number } | null>(null)
  const [models, setModels] = useState<string[] | null>(null)
  const [loadingModels, setLoadingModels] = useState(false)
  const [modelListOpen, setModelListOpen] = useState(false)

  // 密钥留空表示沿用已保存的
  const form = () => {
    const f: Record<string, unknown> = { translateBaseUrl: baseUrl.trim(), translateModel: model.trim() }
    if (apiKey.trim()) f.translateApiKey = apiKey.trim()
    return f
  }

  const submit = () => onSave(form())

  const test = async () => {
    setTesting(true)
    setResult(null)
    try {
      const r = await http.post<TranslateTestResp>('/setting/translateTest', form())
      setResult({ ok: true, text: r.output, ms: r.ms })
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : String(err) })
    } finally {
      setTesting(false)
    }
  }

  const fetchModels = async () => {
    setLoadingModels(true)
    try {
      const list = await http.post<string[]>('/setting/translateModels', {
        translateBaseUrl: baseUrl.trim(),
        ...(apiKey.trim() ? { translateApiKey: apiKey.trim() } : {}),
      })
      setModels(list)
      setModelListOpen(true)
      if (list.length === 0) toast.info(tt('noModels'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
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
    if (e.key === 'Enter') submit()
  }

  return (
    <>
      <FormStack>
        <Field label={tt('translateBaseUrl')} hint={tt('translateBaseUrlHint')}>
          <Input autoFocus value={baseUrl} placeholder="https://api.openai.com/v1" onChange={(e) => setBaseUrl(e.target.value)} onKeyDown={enter} />
        </Field>
        <Field label="API Key" hint={setting.translateApiKey ? tt('keepUnchanged') : undefined}>
          <Input value={apiKey} placeholder={setting.translateApiKey || 'sk-...'} onChange={(e) => setApiKey(e.target.value)} onKeyDown={enter} />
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
                <div className="mt-1 whitespace-pre-wrap break-words text-fg-2">{result.text}</div>
              </>
            ) : (
              <div className="whitespace-pre-wrap break-words">{result.text}</div>
            )}
          </div>
        )}
      </FormStack>
      <DialogFooter
        left={
          <Button variant="secondary" disabled={testing || !canSet} onClick={test}>
            {testing && <Loader2 className="h-4 w-4 animate-spin" />}
            {tt('testConnection')}
          </Button>
        }
      >
        <Button
          variant="danger"
          disabled={saving || !canSet}
          onClick={async () => {
            setClearing(true)
            await onClear()
            setClearing(false)
          }}
        >
          {clearing && <Loader2 className="h-4 w-4 animate-spin" />}
          {tt('clear')}
        </Button>
        <SaveButton saving={saving} disabled={!canSet} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}

export function TranslateLimitForm({ setting, saving, onSave, tt, canSet }: BaseProps) {
  const [limit, setLimit] = useState(setting.translateDailyLimit ?? 50)
  const submit = () => onSave({ translateDailyLimit: Math.max(0, limit || 0) })
  return (
    <>
      <Field label={tt('translateLimit')} hint={tt('translateLimitHint')}>
        <NumberField value={limit} onChange={setLimit} min={0} onEnter={submit} className="w-40" />
      </Field>
      <DialogFooter>
        <SaveButton saving={saving} disabled={!canSet} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}

/* -------------------------------- OAuth -------------------------------- */

export type OAuthKey = 'google' | 'github' | 'linuxdo'

export function OAuthForm({ setting, saving, onSave, tt, canSet, platform }: BaseProps & { platform: OAuthKey }) {
  const [clientId, setClientId] = useState(setting[`${platform}ClientId`] || '')
  const [clientSecret, setClientSecret] = useState(setting[`${platform}ClientSecret`] || '')
  const [enabled, setEnabled] = useState(setting[`${platform}Switch`] ?? 1)
  const submit = () =>
    onSave({
      [`${platform}ClientId`]: clientId,
      [`${platform}ClientSecret`]: clientSecret,
      [`${platform}Switch`]: enabled,
    })
  return (
    <>
      <FormStack>
        <Field label={tt('clientId')}>
          <Input autoFocus value={clientId} placeholder={tt('clientId')} onChange={(e) => setClientId(e.target.value)} />
        </Field>
        <Field label={tt('clientSecret')}>
          <Input value={clientSecret} placeholder={tt('clientSecret')} onChange={(e) => setClientSecret(e.target.value)} />
        </Field>
      </FormStack>
      <DialogFooter left={<EnableSwitch value={enabled} onChange={setEnabled} tt={tt} />}>
        <SaveButton saving={saving} disabled={!canSet} onClick={submit} tt={tt} />
      </DialogFooter>
    </>
  )
}
