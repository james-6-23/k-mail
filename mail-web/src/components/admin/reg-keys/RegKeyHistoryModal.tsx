import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { History } from 'lucide-react'
import { http } from '@/lib/api'
import type { Lang } from '@/lib/i18n'
import { Modal } from '@/components/ui'
import { cn, getAvatarTone, getInitials } from '@/lib/utils'
import { LoadingBlock, pick } from '../kit'
import { formatDateTime } from './format'

interface HistoryRow {
  email: string
  createTime: string
}

const DICT = {
  zh: {
    title: '使用记录',
    desc: '注册码「{code}」的注册用户',
    user: '用户',
    date: '注册时间',
    empty: '暂无使用记录',
    total: '共 {n} 人使用',
  },
  en: {
    title: 'Usage history',
    desc: 'Users who registered with "{code}"',
    user: 'User',
    date: 'Registered',
    empty: 'No usage yet',
    total: 'Used by {n}',
  },
}

export function RegKeyHistoryModal({
  regKey,
  onClose,
  lang,
}: {
  regKey: { regKeyId: number; code: string } | null
  onClose: () => void
  lang: Lang
}) {
  const tt = pick(lang, DICT)
  const [list, setList] = useState<HistoryRow[]>([])
  const [loading, setLoading] = useState(false)
  const [lastCode, setLastCode] = useState('')
  const reqId = useRef(0)

  const regKeyId = regKey?.regKeyId

  useEffect(() => {
    if (regKeyId === undefined) return
    const id = ++reqId.current
    setList([])
    setLoading(true)
    http
      .get<HistoryRow[]>('/regKey/history', { regKeyId })
      .then((data) => {
        if (id === reqId.current) setList(Array.isArray(data) ? data : [])
      })
      .catch((err: unknown) => {
        if (id === reqId.current) toast.error(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (id === reqId.current) setLoading(false)
      })
  }, [regKeyId])

  useEffect(() => {
    if (regKey) setLastCode(regKey.code)
  }, [regKey])

  return (
    <Modal
      open={Boolean(regKey)}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={tt('title')}
      description={tt('desc').replace('{code}', regKey?.code ?? lastCode)}
      icon={<History className="h-5 w-5" />}
      maxWidth="max-w-lg"
    >
      {loading ? (
        <LoadingBlock className="py-14" />
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-fg-3">
          <History className="h-6 w-6" strokeWidth={1.6} />
          <span className="text-[13px]">{tt('empty')}</span>
        </div>
      ) : (
        <div>
          <div className="mb-2 flex items-center justify-between px-1 text-xs text-fg-3">
            <span>{tt('user')}</span>
            <span>{tt('date')}</span>
          </div>
          <div className="max-h-[55vh] overflow-y-auto rounded-2xl border border-line">
            <ul className="divide-y divide-line">
              {list.map((row, i) => (
                <li key={`${row.email}-${i}`} className="flex items-center gap-3 px-4 py-2.5">
                  <div
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                      getAvatarTone(row.email)
                    )}
                  >
                    {getInitials(null, row.email)}
                  </div>
                  <span className="min-w-0 flex-1 truncate text-[13px] text-fg" title={row.email}>
                    {row.email}
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-xs text-fg-3">
                    {formatDateTime(row.createTime, lang)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-2 px-1 text-xs text-fg-3">{tt('total').replace('{n}', String(list.length))}</p>
        </div>
      )}
    </Modal>
  )
}
