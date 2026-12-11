import { useRef, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { Button, Modal } from '../ui'
import type { Lang } from '@/lib/i18n'

export function SearchTools({ lang, value, history, onApply, onClear }: {
  lang: Lang
  value: string
  history: string[]
  onApply: (query: string) => void
  onClear: () => void
}) {
  const zh = lang === 'zh'
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const title = zh ? '高级搜索' : 'Advanced search'
  const add = (term: string) => {
    setDraft(prev => `${prev.trim()} ${term}`.trim())
    input.current?.focus()
  }
  return <>
    <button type="button" title={title} aria-label={title} onClick={() => { setDraft(value); setOpen(true) }}
      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-fg-3 hover:bg-surface-2 hover:text-accent">
      <SlidersHorizontal className="size-3.5" />
    </button>
    <Modal open={open} onOpenChange={setOpen} title={title}
      description={zh ? '组合条件以空格分隔，短语用双引号。日期按 UTC，包含起始日，不含结束日。' : 'Separate filters with spaces. Quote phrases. UTC dates include the start and exclude the end.'}>
      <form className="space-y-4 text-sm text-fg" onSubmit={event => {
        event.preventDefault()
        onApply(draft.trim())
        setOpen(false)
      }}>
        <input ref={input} aria-label={title} className="rc-search-input h-10 w-full px-3" maxLength={512}
          placeholder={'from:example.org subject:"Your order"'} value={draft} onChange={event => setDraft(event.target.value)} />
        <div className="flex flex-wrap gap-1.5">
          {['from:', 'to:', 'subject:', 'body:', 'code:', 'is:unread', 'is:read', 'has:code', 'has:attachment'].map(term =>
            <button type="button" key={term} className="rc-pill-btn px-2.5 py-1 font-mono text-xs" onClick={() => add(term)}>{term}</button>)}
        </div>
        <div className="flex gap-3">
          {['after', 'before'].map((field, i) => <label key={field} className="min-w-0 flex-1 text-xs text-fg-2">
            {zh ? (i ? '结束日期' : '起始日期') : field}
            <input type="date" className="rc-search-input mt-1 block h-9 w-full px-2"
              value={draft.match(new RegExp(`(?:^|\\s)${field}:(\\d{4}-\\d{2}-\\d{2})`))?.[1] ?? ''}
              onChange={event => setDraft(`${draft.replace(new RegExp(`(?:^|\\s)${field}:\\S+`, 'g'), '').trim()} ${event.target.value ? field + ':' + event.target.value : ''}`.trim())} />
          </label>)}
        </div>
        {!!history.length && <div className="space-y-1">
          <div className="flex justify-between text-xs text-fg-3">{zh ? '本次会话的搜索' : 'Recent searches'}
            <button type="button" onClick={onClear}>{zh ? '清空' : 'Clear'}</button>
          </div>
          {history.map(q => <button key={q} className="block w-full truncate text-left text-xs hover:text-accent" type="button" onClick={() => setDraft(q)}>{q}</button>)}
        </div>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => setDraft('')}>{zh ? '重置' : 'Reset'}</Button>
          <Button type="submit">{zh ? '搜索' : 'Search'}</Button>
        </div>
      </form>
    </Modal>
  </>
}
