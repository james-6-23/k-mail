import { useState } from 'react'
import { Eraser, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { http } from '@/lib/api'
import { Button, Input, Modal } from '@/components/ui'
import { Field, Select } from '../kit'
import type { AllEmailT } from '../AllEmailPage'
import { localDateToUtc } from './shared'

type MatchType = 'eq' | 'left' | 'include'

const EMPTY = { sendName: '', subject: '', sendEmail: '', toEmail: '', startDate: '', endDate: '' }

export function ClearEmailModal({
  open,
  onOpenChange,
  tt,
  confirm,
  onCleared,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  tt: AllEmailT
  confirm: (opts: { title: string; description?: string; confirmText?: string; danger?: boolean }) => Promise<boolean>
  onCleared: () => void
}) {
  const [form, setForm] = useState(EMPTY)
  const [type, setType] = useState<MatchType>('eq')
  const [loading, setLoading] = useState(false)

  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setForm(EMPTY)
      setType('eq')
    }
    onOpenChange(next)
  }

  const submit = async () => {
    if (loading) return
    const hasTime = Boolean(form.startDate && form.endDate)
    const sendName = form.sendName.trim()
    const subject = form.subject.trim()
    const sendEmail = form.sendEmail.trim()
    const toEmail = form.toEmail.trim()

    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      toast.error(tt('rangeInvalid'))
      return
    }

    if (!sendName && !subject && !sendEmail && !toEmail && !hasTime) {
      if (form.startDate || form.endDate) {
        toast.error(tt('rangeIncomplete'))
        return
      }
      handleOpenChange(false)
      return
    }

    const ok = await confirm({
      title: tt('cleanConfirm'),
      description: tt('delDesc'),
      confirmText: tt('cSubmit'),
      danger: true,
    })
    if (!ok) return

    setLoading(true)
    try {
      await http.delete('/allEmail/batchDelete', {
        sendName,
        subject,
        sendEmail,
        toEmail,
        startTime: hasTime ? localDateToUtc(form.startDate) : '',
        endTime: hasTime ? localDateToUtc(form.endDate, false, 1) : '',
        type,
      })
      toast.success(tt('cleanSuccess'))
      setForm(EMPTY)
      onCleared()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') void submit()
  }

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      title={tt('cleanTitle')}
      description={tt('cleanDesc')}
      icon={<Eraser className="h-5 w-5" />}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4" onKeyDown={onKeyDown}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={tt('cSendName')}>
            <Input value={form.sendName} onChange={set('sendName')} placeholder={tt('cSendName')} />
          </Field>
          <Field label={tt('cSendEmail')}>
            <Input value={form.sendEmail} onChange={set('sendEmail')} placeholder="sender@example.com" />
          </Field>
          <Field label={tt('cToEmail')}>
            <Input value={form.toEmail} onChange={set('toEmail')} placeholder="user@example.com" />
          </Field>
          <Field label={tt('cSubject')}>
            <Input value={form.subject} onChange={set('subject')} placeholder={tt('cSubject')} />
          </Field>
        </div>

        <Field label={tt('cRange')} hint={tt('cRangeHint')}>
          <div className="flex items-center gap-2">
            <Input type="date" value={form.startDate} onChange={set('startDate')} className="min-w-0 flex-1" />
            <span className="shrink-0 text-xs text-fg-3">{tt('rangeTo')}</span>
            <Input
              type="date"
              value={form.endDate}
              min={form.startDate || undefined}
              onChange={set('endDate')}
              className="min-w-0 flex-1"
            />
          </div>
        </Field>

        <Field label={tt('cMatch')} hint={tt('cMatchHint')}>
          <Select<MatchType>
            value={type}
            onChange={setType}
            className="w-full"
            options={[
              { value: 'eq', label: tt('mEq') },
              { value: 'left', label: tt('mLeft') },
              { value: 'include', label: tt('mInclude') },
            ]}
          />
        </Field>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={() => handleOpenChange(false)}>
            {tt('cancel')}
          </Button>
          <Button
            variant="danger"
            className="bg-red-600 text-white hover:bg-red-700 dark:bg-red-600 dark:text-white dark:hover:bg-red-500"
            disabled={loading}
            onClick={() => void submit()}
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {tt('cSubmit')}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
