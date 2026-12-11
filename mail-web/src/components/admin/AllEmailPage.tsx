import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dayjs from 'dayjs'
import {
  ArrowDownWideNarrow,
  AtSign,
  CircleUser,
  Copy,
  Eraser,
  Loader2,
  MoreHorizontal,
  RotateCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { toastCopied } from '@/lib/toast'
import { ApiError, http } from '@/lib/api'
import { Button, Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from '@/components/ui'
import { cn, copyToClipboard, formatEmailTime, formatFullDate } from '@/lib/utils'
import {
  Checkbox,
  EmptyState,
  IconAction,
  LoadingBlock,
  PageShell,
  Select,
  TBody,
  TD,
  TH,
  THead,
  Table,
  TableState,
  pick,
  useConfirm,
  type AdminPageProps,
} from './kit'
import { createAllEmailRealtime } from './all-email/realtime'
import { Highlight, StatusBadges, localDateToUtc, type AdminEmail, type AllEmailListResp } from './all-email/shared'
import { ClearEmailModal } from './all-email/ClearEmailModal'
import { EmailDrawer } from './all-email/EmailDrawer'
import { translateAnyEmail } from '@/lib/translate'
import { getMailInsight } from '@/lib/mail-insight'
import { linkSourceOf } from '@/lib/link-guard'
import { LinkChip } from '@/components/MailTable'
import { WindowedRows } from '../workspace/WindowedRows'
import { shareRealtime } from '@/lib/tab-sync'
import { metricLabels, type Metric } from './analysis/report'

const DICT = {
  zh: {
    title: '全部邮件',
    desc: '查看与管理全站所有用户收发的邮件',
    refresh: '刷新',
    clean: '批量清理',
    live: '实时更新',
    connecting: '正在连接',
    liveOff: '自动刷新已关闭',
    searchBy: '按{field}搜索',
    fSubject: '主题',
    fSender: '发件人',
    fSenderAddress: '发件地址',
    fUser: '用户',
    fAccount: '邮箱',
    sAll: '全部',
    sReceive: '已接收',
    sSend: '已发送',
    sDelete: '已删除',
    sNoone: '无人收件',
    sortDesc: '最新在前',
    sortAsc: '最早在前',
    dateFrom: '开始日期',
    dateTo: '结束日期',
    rangeTo: '至',
    reset: '重置',
    count: '共 {n} 封',
    selected: '已选 {n} 封',
    maxSelect: '单次最多选择 95 封',
    deleteSelected: '删除',
    clearSelection: '取消选择',
    colStatus: '状态',
    colFrom: '发件人',
    colSubject: '主题',
    colTo: '收件人',
    colUser: '所属用户',
    colTime: '时间',
    noSubject: '(无主题)',
    codeTag: '验证码',
    copied: '已复制',
    copyFail: '复制失败',
    copyCode: '复制验证码',
    searchUser: '搜索该用户',
    searchAccount: '搜索该邮箱',
    searchSender: '搜索该发件人',
    more: '更多操作',
    delete: '删除',
    delOneConfirm: '确定要永久删除这封邮件吗？',
    delManyConfirm: '确定要永久删除选中的 {n} 封邮件吗？',
    delDesc: '邮件及其附件将被永久删除，无法恢复。',
    delSuccess: '删除成功',
    empty: '没有找到邮件',
    loadFailed: '邮件列表加载失败',
    retry: '重新加载',
    noMore: '没有更多了',
    loadMore: '加载更多',
    stReceived: '已接收',
    stSent: '已发送',
    stDelivered: '已送达',
    stBounced: '已退回',
    stComplained: '被投诉',
    stDelayed: '延迟',
    stSaving: '保存中',
    stNoone: '无人收件',
    stFailed: '发送失败',
    stDeleted: '已删除',
    noUser: '无归属用户',
    cleanTitle: '批量清理邮件',
    cleanDesc: '按条件永久删除全站匹配的邮件，多个条件同时满足才会删除。',
    cSendName: '发件人名称',
    cSubject: '主题',
    cSendEmail: '发件地址',
    cToEmail: '收件地址',
    cRange: '接收时间',
    cRangeHint: '按本地日期，包含起止两天',
    cMatch: '匹配方式',
    cMatchHint: '作用于上方的文本条件',
    mEq: '完全相等',
    mLeft: '前缀匹配',
    mInclude: '包含',
    cSubmit: '清理',
    cancel: '取消',
    cleanConfirm: '确定要删除所有符合条件的邮件吗？',
    cleanSuccess: '清理完成',
    rangeInvalid: '结束日期不能早于开始日期',
    rangeIncomplete: '请同时选择开始与结束日期',
    detailTitle: '邮件详情',
    close: '关闭',
    notFound: '邮件不存在或已被删除',
  },
  en: {
    title: 'All mail',
    desc: 'Browse and manage every message sent or received across the site',
    refresh: 'Refresh',
    clean: 'Bulk cleanup',
    live: 'Live',
    connecting: 'Connecting',
    liveOff: 'Auto refresh off',
    searchBy: 'Search by {field}',
    fSubject: 'Subject',
    fSender: 'Sender',
    fSenderAddress: 'Sender address',
    fUser: 'User',
    fAccount: 'Mailbox',
    sAll: 'All',
    sReceive: 'Received',
    sSend: 'Sent',
    sDelete: 'Deleted',
    sNoone: 'No recipient',
    sortDesc: 'Newest first',
    sortAsc: 'Oldest first',
    dateFrom: 'Start date',
    dateTo: 'End date',
    rangeTo: 'to',
    reset: 'Reset',
    count: '{n} messages',
    selected: '{n} selected',
    maxSelect: 'You can select up to 95 at a time',
    deleteSelected: 'Delete',
    clearSelection: 'Clear selection',
    colStatus: 'Status',
    colFrom: 'From',
    colSubject: 'Subject',
    colTo: 'To',
    colUser: 'Owner',
    colTime: 'Time',
    noSubject: '(No subject)',
    codeTag: 'Code',
    copied: 'Copied',
    copyFail: 'Copy failed',
    copyCode: 'Copy code',
    searchUser: 'Search this user',
    searchAccount: 'Search this mailbox',
    searchSender: 'Search this sender',
    more: 'More actions',
    delete: 'Delete',
    delOneConfirm: 'Permanently delete this message?',
    delManyConfirm: 'Permanently delete {n} selected messages?',
    delDesc: 'The messages and their attachments will be removed permanently.',
    delSuccess: 'Deleted',
    empty: 'No messages found',
    loadFailed: 'Could not load messages',
    retry: 'Retry',
    noMore: 'No more messages',
    loadMore: 'Load more',
    stReceived: 'Received',
    stSent: 'Sent',
    stDelivered: 'Delivered',
    stBounced: 'Bounced',
    stComplained: 'Complained',
    stDelayed: 'Delayed',
    stSaving: 'Saving',
    stNoone: 'No recipient',
    stFailed: 'Failed',
    stDeleted: 'Deleted',
    noUser: 'No owner',
    cleanTitle: 'Bulk cleanup',
    cleanDesc: 'Permanently delete messages site-wide that match all of the conditions below.',
    cSendName: 'Sender name',
    cSubject: 'Subject',
    cSendEmail: 'Sender address',
    cToEmail: 'Recipient address',
    cRange: 'Received between',
    cRangeHint: 'Local dates, both days inclusive',
    cMatch: 'Match mode',
    cMatchHint: 'Applies to the text conditions above',
    mEq: 'Exact',
    mLeft: 'Starts with',
    mInclude: 'Contains',
    cSubmit: 'Clean up',
    cancel: 'Cancel',
    cleanConfirm: 'Delete every message matching these conditions?',
    cleanSuccess: 'Cleanup finished',
    rangeInvalid: 'End date cannot be earlier than start date',
    rangeIncomplete: 'Pick both a start and an end date',
    detailTitle: 'Message details',
    close: 'Close',
    notFound: 'This message no longer exists',
  },
}

export type AllEmailT = (key: keyof typeof DICT.zh) => string

type SearchType = 'subject' | 'sender' | 'senderAddress' | 'user' | 'account'
type MailStatus = 'all' | 'receive' | 'send' | 'delete' | 'noone'

interface ReportFilters {
  metric?: Metric
  match?: string
  label?: string
  since?: number
  through?: number
}

interface SearchParams extends ReportFilters {
  text: string
  type: SearchType
  status: MailStatus
  /** UTC 'YYYY-MM-DD HH:mm:ss' */
  startDate: string
  endDate: string
}

// 跨用户汇总时 HTML 模板占比高，缩小首屏和滚动分页；实时补拉仍按服务端 50 封的游标协议。
const PAGE_SIZE = 25
const MAX_SELECT = 95
const DEFAULT_SEARCH: SearchParams = { text: '', type: 'subject', status: 'all', startDate: '', endDate: '' }

const SEARCH_TYPES: readonly SearchType[] = ['subject', 'sender', 'senderAddress', 'user', 'account']
const MAIL_STATUSES: readonly MailStatus[] = ['all', 'receive', 'send', 'delete', 'noone']
const LOCAL_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

interface HashFilters extends ReportFilters {
  text: string
  type: SearchType
  status: MailStatus
  /** 本地日期 YYYY-MM-DD */
  from: string
  to: string
  timeSort: 0 | 1
}

/**
 * 筛选条件保存在地址里，刷新后保留：#/all-email?q=GitHub&field=sender&status=receive&from=2026-12-01&to=2026-12-09&sort=1。
 * 也兼容其他页面跳转用的旧写法：sender / senderAddress / account=关键字，date=某一天。
 */
function readFiltersFromHash(): HashFilters {
  const params = new URLSearchParams(window.location.hash.split('?')[1] || '')
  const date = (key: string) => {
    const value = params.get(key) || ''
    return LOCAL_DATE_RE.test(value) ? value : ''
  }
  const rawField = params.get('field') as SearchType | null
  let type: SearchType = rawField && SEARCH_TYPES.includes(rawField) ? rawField : 'subject'
  let text = (params.get('q') || '').trim()
  if (!text) {
    const legacy = (['sender', 'senderAddress', 'account'] as const).find((key) => (params.get(key) || '').trim())
    if (legacy) {
      type = legacy
      text = (params.get(legacy) || '').trim()
    }
  }
  const rawStatus = params.get('status') as MailStatus | null
  let from = date('from')
  let to = date('to')
  if (!from && !to) from = to = date('date')
  if (from && to && to < from) to = ''
  const metric = params.get('metric') || ''
  const since = Number(params.get('since'))
  const through = Number(params.get('through'))
  const precise = since > 0 && through >= since && Number.isFinite(new Date(through).valueOf())
  return {
    text,
    type,
    status: rawStatus && MAIL_STATUSES.includes(rawStatus) ? rawStatus : 'all',
    from,
    to,
    ...(Object.hasOwn(metricLabels.zh, metric) && {
      metric: metric as Metric, match: params.get('match') || undefined, label: params.get('label') || undefined,
    }),
    ...(precise && { since, through }),
    timeSort: params.get('sort') === '1' ? 1 : 0,
  }
}

function writeFiltersToHash(f: HashFilters) {
  const params = new URLSearchParams()
  if (f.text) {
    params.set('q', f.text)
    if (f.type !== 'subject') params.set('field', f.type)
  }
  if (f.status !== 'all') params.set('status', f.status)
  if (f.from) params.set('from', f.from)
  if (f.to) params.set('to', f.to)
  if (f.metric) params.set('metric', f.metric)
  if (f.match) params.set('match', f.match)
  if (f.label) params.set('label', f.label)
  if (f.since && f.through) {
    params.set('since', String(f.since))
    params.set('through', String(f.through))
  }
  if (f.timeSort === 1) params.set('sort', '1')
  const query = params.toString()
  const hash = `#/all-email${query ? `?${query}` : ''}`
  if (window.location.hash === hash) return
  history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hash}`)
}

export default function AllEmailPage({ lang, config, hasPerm, user }: AdminPageProps) {
  const tt = useMemo(() => pick(lang, DICT), [lang]) as AllEmailT
  const { confirm, confirmElement } = useConfirm(lang)
  const canDelete = hasPerm('all-email:delete')

  const [initial] = useState(readFiltersFromHash)

  // 已生效的筛选条件
  const [search, setSearch] = useState<SearchParams>(() => ({
    text: initial.text,
    type: initial.text ? initial.type : 'subject',
    status: initial.status,
    startDate: initial.since ? new Date(initial.since).toISOString().slice(0, 19).replace('T', ' ') : localDateToUtc(initial.from),
    endDate: initial.through ? new Date(initial.through).toISOString().slice(0, 19).replace('T', ' ') : localDateToUtc(initial.to, true),
    since: initial.since, through: initial.through,
    metric: initial.metric, match: initial.match, label: initial.label,
  }))
  const [timeSort, setTimeSort] = useState<0 | 1>(initial.timeSort)
  // 输入中的草稿
  const [textDraft, setTextDraft] = useState(initial.text)
  const [typeDraft, setTypeDraft] = useState<SearchType>(initial.type)
  const [startLocal, setStartLocal] = useState(initial.from)
  const [endLocal, setEndLocal] = useState(initial.to)

  // 已生效的筛选写回地址，刷新后保留
  useEffect(() => {
    writeFiltersToHash({
      ...search,
      from: search.startDate ? startLocal : '',
      to: search.endDate ? endLocal : '',
      timeSort,
    })
  }, [search, startLocal, endLocal, timeSort])

  const [items, setItems] = useState<AdminEmail[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [freshIds, setFreshIds] = useState<Set<number>>(new Set())
  const [menuFor, setMenuFor] = useState<number | null>(null)
  const [clearOpen, setClearOpen] = useState(false)
  const [wsConnected, setWsConnected] = useState(false)

  // 详情抽屉
  const [openRow, setOpenRow] = useState<AdminEmail | null>(null)
  const [detail, setDetail] = useState<AdminEmail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const fullCache = useRef(new Map<number, AdminEmail>())
  const detailReq = useRef(0)
  const detailController = useRef<AbortController | null>(null)
  const listController = useRef<AbortController | null>(null)
  const pulling = useRef(false)
  const pullPending = useRef(false)
  const scheduleRef = useRef<() => void>(() => {})

  const itemsRef = useRef(items)
  itemsRef.current = items
  const searchRef = useRef(search)
  searchRef.current = search
  const timeSortRef = useRef(timeSort)
  timeSortRef.current = timeSort
  const hasMoreRef = useRef(hasMore)
  hasMoreRef.current = hasMore
  const loadingRef = useRef(loading)
  loadingRef.current = loading
  const seqRef = useRef(0)
  const loadingMoreRef = useRef(false)
  const firstLoadRef = useRef(true)
  const latestIdRef = useRef<number | null>(null)
  const realtimeRef = useRef<ReturnType<typeof createAllEmailRealtime> | null>(null)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  /* ---------------------------- 列表加载 ---------------------------- */

  const load = useCallback(async (reset: boolean) => {
    if (!reset && (loadingMoreRef.current || !hasMoreRef.current || firstLoadRef.current || loadingRef.current)) return
    const seq = reset ? ++seqRef.current : seqRef.current
    const s = searchRef.current
    const cursor = reset ? 0 : itemsRef.current[itemsRef.current.length - 1]?.emailId ?? 0

    if (reset) {
      listController.current?.abort()
      listController.current = new AbortController()
      fullCache.current.clear()
      setLoadError(null)
      setLoading(true)
      loadingRef.current = true
    } else {
      loadingMoreRef.current = true
      setLoadingMore(true)
    }

    try {
      const data = await http.get<AllEmailListResp>('/allEmail/list', {
        emailId: cursor,
        size: PAGE_SIZE,
        summary: 1,
        skipMeta: reset ? undefined : 1,
        timeSort: timeSortRef.current,
        type: s.status || 'all',
        text: s.text,
        searchType: s.type,
        startDate: s.startDate,
        endDate: s.endDate,
        metric: s.metric,
        match: s.match,
      }, listController.current?.signal)
      if (seq !== seqRef.current) return
      const list = data?.list || []
      if (reset) {
        setItems(list)
        setSelected(new Set())
      } else {
        setItems((prev) => {
          const ids = new Set(prev.map((e) => e.emailId))
          return [...prev, ...list.filter((e) => !ids.has(e.emailId))]
        })
      }
      setHasMore(list.length >= PAGE_SIZE)
      hasMoreRef.current = list.length >= PAGE_SIZE
      if (reset) {
        setTotal(Number(data?.total) || 0)
        latestIdRef.current = !timeSortRef.current && !s.text && !s.startDate && !s.endDate && ['all', 'receive'].includes(s.status)
          ? list[0]?.emailId ?? 0 : data.latestEmail?.emailId ?? 0
      }
      firstLoadRef.current = false
    } catch (err) {
      if (seq !== seqRef.current || listController.current?.signal.aborted) return
      const message = (err as Error).message
      if (reset && firstLoadRef.current) {
        // 新筛选失败时不能展示旧范围的邮件，也不能误报为空收件箱。
        setLoadError(message)
        setItems([])
        setTotal(0)
        setSelected(new Set())
        setHasMore(false)
        hasMoreRef.current = false
        latestIdRef.current = null
      } else {
        toast.error(message)
      }
    } finally {
      if (reset) {
        if (seq === seqRef.current) {
          setLoading(false)
          loadingRef.current = false
          if (pullPending.current) scheduleRef.current()
        }
      } else {
        loadingMoreRef.current = false
        setLoadingMore(false)
      }
    }
  }, [])

  useEffect(() => {
    firstLoadRef.current = true
    void load(true)
    return () => {
      seqRef.current++
      listController.current?.abort()
    }
  }, [search, timeSort, load])
  useEffect(() => () => detailController.current?.abort(), [])

  // 滚动到底部自动加载更多
  useEffect(() => {
    const el = sentinelRef.current
    if (!el || !hasMore || loading) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void load(false)
      },
      { rootMargin: '0px 0px 400px 0px' }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [items.length, hasMore, loading, load])

  // 删除后列表不足一页时补齐
  const refillIfNeeded = useCallback(() => {
    window.setTimeout(() => {
      if (itemsRef.current.length < PAGE_SIZE && hasMoreRef.current) void load(false)
    }, 0)
  }, [load])

  /* ---------------------------- 实时新邮件 ---------------------------- */

  const pullLatest = useCallback(async () => {
    const latestId = latestIdRef.current
    if (pulling.current || firstLoadRef.current || loadingRef.current) {
      pullPending.current = true
      return
    }
    pullPending.current = false
    if (latestId === null) return
    const s = searchRef.current
    if (s.text || s.metric || s.startDate || s.endDate || (s.status && s.status !== 'all' && s.status !== 'receive')) return

    const curSort = timeSortRef.current
    const curSeq = seqRef.current
    pulling.current = true
    try {
      const list = await http.get<AdminEmail[]>('/allEmail/latest', {
        emailId: latestId, forward: 1, summary: 1,
      }, listController.current?.signal)
      if (!list?.length) return
      if (timeSortRef.current !== curSort || seqRef.current !== curSeq) return

      const cursor = Math.max(...list.map(e => e.emailId))
      if (cursor <= latestId) return
      latestIdRef.current = cursor
      if (list.length === 50) pullPending.current = true

      const existing = new Set(itemsRef.current.map((e) => e.emailId))
      const incoming = list.filter((e) => !existing.has(e.emailId))
      if (!incoming.length) return

      const canAppend = !hasMoreRef.current
      setItems((prev) => {
        const next = [...prev]
        if (curSort) {
          if (canAppend) {
            next.push(...[...incoming].sort((a, b) => a.emailId - b.emailId))
          }
          return next
        }
        for (const e of [...incoming].sort((a, b) => b.emailId - a.emailId)) {
          if (next.some((x) => x.emailId === e.emailId)) continue
          const idx = next.findIndex((x) => x.emailId < e.emailId)
          if (idx !== -1) next.splice(idx, 0, e)
          else if (canAppend) next.push(e)
        }
        return next
      })
      setTotal((n) => n + incoming.length)

      const ids = incoming.map((e) => e.emailId)
      setFreshIds((prev) => new Set([...prev, ...ids]))
      window.setTimeout(() => {
        setFreshIds((prev) => {
          const next = new Set(prev)
          ids.forEach((id) => next.delete(id))
          return next
        })
      }, 2500)
    } catch (err) {
      if (seqRef.current !== curSeq) return
      if (err instanceof ApiError && (err.code === 401 || err.code === 403)) {
        realtimeRef.current?.stop()
      }
      console.error(err)
    } finally {
      pulling.current = false
      if (pullPending.current) scheduleRef.current()
    }
  }, [])

  const autoRefresh = Number(config.autoRefresh) !== 1

  useEffect(() => {
    if (!autoRefresh) {
      setWsConnected(false)
      return
    }
    let pullTimer: number | null = null
    // 短时间内多条推送合并成一次补拉
    const schedulePull = () => {
      if (pullTimer) return
      pullTimer = window.setTimeout(() => {
        pullTimer = null
        void pullLatest()
      }, 150)
    }
    scheduleRef.current = schedulePull
    const client = createAllEmailRealtime()
    const stop = shareRealtime(`admin:${user.userId}`, {
      enabled: true, onMail: schedulePull, onResume: schedulePull, onStatusChange: setWsConnected,
    }, options => {
      realtimeRef.current = client
      client.start({ onMessage: () => options.onMail({}), onReconnect: () => options.onResume?.(), onStatusChange: options.onStatusChange })
      return client.stop
    })
    return () => {
      scheduleRef.current = () => {}
      if (pullTimer) window.clearTimeout(pullTimer)
      stop()
      realtimeRef.current = null
    }
  }, [autoRefresh, pullLatest, user.userId])

  /* ---------------------------- 筛选 ---------------------------- */

  // 清除按钮会在同一事件里先清空再提交，用 ref 读取最新输入
  const textDraftRef = useRef(textDraft)
  const changeTextDraft = (value: string) => {
    textDraftRef.current = value
    setTextDraft(value)
  }

  const applyText = () => {
    const text = textDraftRef.current.trim()
    if (text === search.text && typeDraft === search.type) return
    setSearch((s) => ({ ...s, text, type: typeDraft }))
  }

  // 只有存在关键字时切换搜索字段才需要重新查询
  const changeSearchType = (type: SearchType) => {
    setTypeDraft(type)
    const text = textDraft.trim()
    if (text || search.text) setSearch((s) => ({ ...s, type, text }))
  }

  const changeDates = (start: string, end: string) => {
    setSearch(s => ({
      ...s, since: undefined, through: undefined,
      ...(s.metric === 'hour' && { metric: undefined, match: undefined, label: undefined }),
      startDate: localDateToUtc(start), endDate: localDateToUtc(end, true),
    }))
  }
  const changeStart = (value: string) => {
    setStartLocal(value)
    let end = endLocal
    if (value && end && end < value) {
      end = ''
      setEndLocal('')
    }
    changeDates(value, end)
  }

  const changeEnd = (value: string) => {
    setEndLocal(value)
    changeDates(startLocal, value)
  }

  const isFiltered =
    Boolean(search.metric) ||
    Boolean(search.text) ||
    Boolean(textDraft) ||
    search.status !== 'all' ||
    Boolean(search.startDate) ||
    Boolean(search.endDate) ||
    typeDraft !== 'subject'

  const resetFilters = () => {
    changeTextDraft('')
    setTypeDraft('subject')
    setStartLocal('')
    setEndLocal('')
    setSearch(DEFAULT_SEARCH)
  }

  // 行内快捷搜索：与旧版 rightSearch 一致，清空日期、保留状态
  const quickSearch = (kind: 'name' | 'user' | 'account', value?: string | null) => {
    const typeMap = { name: 'sender', user: 'user', account: 'account' } as const
    const text = (value || '').trim()
    changeTextDraft(text)
    setTypeDraft(typeMap[kind])
    setStartLocal('')
    setEndLocal('')
    setSearch((s) => ({ ...DEFAULT_SEARCH, status: s.status, text, type: typeMap[kind] }))
  }

  const refresh = () => {
    void load(true)
    realtimeRef.current?.retryNow()
  }

  /* ---------------------------- 选择 ---------------------------- */

  const toggleOne = (id: number) => {
    if (!selected.has(id) && selected.size >= MAX_SELECT) {
      toast.info(tt('maxSelect'))
      return
    }
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const visibleSelectedCount = items.filter((e) => selected.has(e.emailId)).length
  const allChecked = items.length > 0 && (visibleSelectedCount === items.length || visibleSelectedCount >= MAX_SELECT)
  const someChecked = visibleSelectedCount > 0 && !allChecked

  const toggleAll = (next: boolean) => {
    if (!next) {
      setSelected(new Set())
      return
    }
    setSelected(new Set(items.slice(0, MAX_SELECT).map((e) => e.emailId)))
  }

  /* ---------------------------- 删除 ---------------------------- */

  const removeLocal = (ids: number[]) => {
    const set = new Set(ids)
    setItems((prev) => prev.filter((e) => !set.has(e.emailId)))
    setSelected((prev) => {
      const next = new Set(prev)
      ids.forEach((id) => next.delete(id))
      return next
    })
    setTotal((n) => Math.max(0, n - ids.length))
    ids.forEach((id) => fullCache.current.delete(id))
    refillIfNeeded()
  }

  const deleteEmails = async (ids: number[]) => {
    if (!ids.length) return false
    const ok = await confirm({
      title: ids.length === 1 ? tt('delOneConfirm') : tt('delManyConfirm').replace('{n}', String(ids.length)),
      description: tt('delDesc'),
      confirmText: tt('delete'),
      danger: true,
    })
    if (!ok) return false
    try {
      await http.delete('/allEmail/delete', { emailIds: ids.join(',') })
      toast.success(tt('delSuccess'))
      removeLocal(ids)
      return true
    } catch (err) {
      toast.error((err as Error).message)
      return false
    }
  }

  /* ---------------------------- 详情 ---------------------------- */

  const openEmail = async (row: AdminEmail) => {
    const id = row.emailId
    detailController.current?.abort()
    const req = ++detailReq.current
    setOpenRow(row)
    const cached = fullCache.current.get(id)
    if (cached) {
      setDetail({ ...row, ...cached })
      setDetailLoading(false)
      return
    }
    setDetail(null)
    setDetailLoading(true)
    try {
      detailController.current = new AbortController()
      const data = await http.get<AllEmailListResp>('/allEmail/list', {
        detailId: id,
        skipMeta: 1,
        size: 1,
        full: 1,
        timeSort: 0,
        type: 'all',
      }, detailController.current.signal)
      if (req !== detailReq.current) return
      const full = data?.list?.[0]
      if (full && full.emailId === id) {
        const merged = { ...row, ...full, summaryOnly: false, attList: full.attList || [] }
        if (fullCache.current.size >= 12) fullCache.current.delete(fullCache.current.keys().next().value!)
        fullCache.current.set(id, merged)
        setDetail(merged)
      } else {
        setDetail(null)
      }
    } catch (err) {
      if (req === detailReq.current) toast.error((err as Error).message)
    } finally {
      if (req === detailReq.current) setDetailLoading(false)
    }
  }

  const closeDetail = () => {
    detailReq.current++
    detailController.current?.abort()
    setOpenRow(null)
    setDetail(null)
    setDetailLoading(false)
  }

  const onRowClick = (row: AdminEmail) => {
    const sel = window.getSelection()
    if (sel && sel.toString().trim()) return
    // 已有勾选时，点击行切换勾选（与旧版一致）
    if (selected.size > 0) {
      toggleOne(row.emailId)
      return
    }
    void openEmail(row)
  }

  const copyCode = async (code: string) => {
    const ok = await copyToClipboard(code)
    if (ok) toastCopied(`${tt('copied')}: ${code}`)
    else toast.error(tt('copyFail'))
  }

  /* ---------------------------- 渲染 ---------------------------- */

  const searchOptions: Array<{ value: SearchType; label: string }> = [
    { value: 'subject', label: tt('fSubject') },
    { value: 'sender', label: tt('fSender') },
    { value: 'senderAddress', label: tt('fSenderAddress') },
    { value: 'user', label: tt('fUser') },
    { value: 'account', label: tt('fAccount') },
  ]
  const statusOptions: Array<{ value: MailStatus; label: string }> = [
    { value: 'all', label: tt('sAll') },
    { value: 'receive', label: tt('sReceive') },
    { value: 'send', label: tt('sSend') },
    { value: 'delete', label: tt('sDelete') },
    { value: 'noone', label: tt('sNoone') },
  ]
  const fieldLabel = searchOptions.find((o) => o.value === typeDraft)?.label || tt('fSubject')
  const activeFieldLabel = searchOptions.find((o) => o.value === search.type)?.label || tt('fSubject')
  const kw = search.text
  const colCount = 7

  const liveBadge = autoRefresh ? (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
        wsConnected ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' : 'bg-surface-2 text-fg-3'
      )}
    >
      <span className="relative flex h-2 w-2">
        {wsConnected && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />}
        <span className={cn('relative inline-flex h-2 w-2 rounded-full', wsConnected ? 'bg-emerald-500' : 'bg-fg-3')} />
      </span>
      {wsConnected ? tt('live') : tt('connecting')}
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full bg-surface-2 px-2.5 py-1 text-xs text-fg-3">{tt('liveOff')}</span>
  )

  const toolbar = (
    <>
      <div className="flex h-9 w-full min-w-0 items-center rounded-xl border border-line-strong bg-surface transition-[border-color,box-shadow] hover:border-fg-3/50 focus-within:border-accent focus-within:ring-3 focus-within:ring-accent/15 sm:w-[22rem]">
        <Select<SearchType>
          value={typeDraft}
          onChange={changeSearchType}
          options={searchOptions}
          className="h-full w-[6.75rem] shrink-0 rounded-l-xl rounded-r-none border-0 bg-transparent shadow-none hover:bg-surface-2/70 focus-visible:ring-0 data-[state=open]:ring-0"
        />
        <span className="h-4 w-px shrink-0 bg-line-strong" />
        <div className="relative h-full min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-3" />
          <input
            value={textDraft}
            onChange={(e) => changeTextDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applyText()
            }}
            placeholder={tt('searchBy').replace('{field}', fieldLabel)}
            className="h-full w-full rounded-r-xl bg-transparent pl-8 pr-8 text-[13px] text-fg placeholder:text-fg-3 focus:outline-none"
          />
          {textDraft && (
            <button
              type="button"
              onClick={() => {
                changeTextDraft('')
                applyText()
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-fg-3 hover:bg-surface-3 hover:text-fg cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
      <Select<MailStatus>
        value={search.status}
        onChange={(status) => setSearch((s) => ({ ...s, status, metric: undefined, match: undefined, label: undefined }))}
        options={statusOptions}
        className="w-[calc(50%-4px)] shrink-0 sm:w-32"
      />
      <Select<'0' | '1'>
        value={String(timeSort) as '0' | '1'}
        onChange={(v) => setTimeSort(v === '1' ? 1 : 0)}
        options={[
          { value: '0', label: tt('sortDesc') },
          { value: '1', label: tt('sortAsc') },
        ]}
        className="w-[calc(50%-4px)] shrink-0 sm:w-32"
      />
      <div className="flex h-9 w-full shrink-0 items-center rounded-xl border border-line-strong bg-surface sm:w-auto transition-[border-color,box-shadow] hover:border-fg-3/50 focus-within:border-accent focus-within:ring-3 focus-within:ring-accent/15">
        <input
          type="date"
          value={startLocal}
          onChange={(e) => changeStart(e.target.value)}
          title={tt('dateFrom')}
          aria-label={tt('dateFrom')}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-[13px] sm:w-[8.5rem] sm:flex-none text-fg tabular-nums focus:outline-none"
        />
        <span className="text-xs text-fg-3">{tt('rangeTo')}</span>
        <input
          type="date"
          value={endLocal}
          min={startLocal || undefined}
          onChange={(e) => changeEnd(e.target.value)}
          title={tt('dateTo')}
          aria-label={tt('dateTo')}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-[13px] sm:w-[8.5rem] sm:flex-none text-fg tabular-nums focus:outline-none"
        />
      </div>
      {search.since && search.through && (
        <span className="text-xs tabular-nums text-fg-2">
          {dayjs(search.since).format('MM/DD HH:mm:ss')} – {dayjs(search.through).format('MM/DD HH:mm:ss')}
        </span>
      )}
      {search.metric && (
        <button type="button" className="inline-flex max-w-full items-center gap-1 rounded-full bg-accent-soft px-3 py-1.5 text-xs text-accent-ink"
          onClick={() => setSearch(s => ({ ...s, metric: undefined, match: undefined, label: undefined }))}>
          <span className="truncate">{metricLabels[lang][search.metric]}{search.match && ` · ${search.label || search.match}`}</span>
          <X className="size-3 shrink-0" />
        </button>
      )}
      {isFiltered && (
        <Button variant="ghost" size="sm" onClick={resetFilters}>
          <X className="h-3.5 w-3.5" />
          {tt('reset')}
        </Button>
      )}
    </>
  )

  const failure = loadError && (
    <EmptyState title={tt('loadFailed')} description={loadError}
      action={<Button size="sm" onClick={refresh}><RotateCw className="size-3.5" />{tt('retry')}</Button>} />
  )

  return (
    <PageShell
      title={tt('title')}
      description={tt('desc')}
      actions={
        <>
          {liveBadge}
          <Button variant="secondary" size="sm" onClick={refresh} disabled={loading}>
            <RotateCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            {tt('refresh')}
          </Button>
          {canDelete && (
            <Button variant="secondary" size="sm" onClick={() => setClearOpen(true)}>
              <Eraser className="h-3.5 w-3.5" />
              {tt('clean')}
            </Button>
          )}
        </>
      }
      toolbar={toolbar}
    >
      <div className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-2">
        {visibleSelectedCount > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-full bg-accent-soft py-1 pl-3.5 pr-1 text-[13px] text-accent-ink">
            <span className="font-medium">{tt('selected').replace('{n}', String(visibleSelectedCount))}</span>
            {canDelete && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                onClick={() => void deleteEmails(items.filter((e) => selected.has(e.emailId)).map((e) => e.emailId))}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {tt('deleteSelected')}
              </Button>
            )}
            <Button variant="ghost" size="sm" className="h-7" onClick={() => setSelected(new Set())}>
              {tt('clearSelection')}
            </Button>
          </div>
        ) : (
          <span className="text-xs text-fg-3">{!loading && total > 0 ? tt('count').replace('{n}', String(total)) : ''}</span>
        )}
        {kw && (
          <span className="inline-flex items-center gap-1 text-xs text-fg-3">
            <Search className="h-3.5 w-3.5" />
            {activeFieldLabel}: <span className="font-medium text-fg-2">{kw}</span>
          </span>
        )}
      </div>

      <Table className="hidden md:block" tableClassName="table-fixed min-w-[960px]">
        <colgroup>
          <col className="w-[52px]" />
          <col className="w-[112px]" />
          <col className="w-[18%]" />
          <col />
          <col className="w-[20%]" />
          <col className="w-[104px]" />
          <col className="w-[88px]" />
        </colgroup>
        <THead>
          <TH>
            <Checkbox checked={allChecked} indeterminate={someChecked} disabled={!items.length || loading} onChange={toggleAll} />
          </TH>
          <TH>{tt('colStatus')}</TH>
          <TH>{tt('colFrom')}</TH>
          <TH>{tt('colSubject')}</TH>
          <TH>{tt('colTo')}</TH>
          <TH className="text-right">
            <span className="inline-flex items-center gap-1">
              {tt('colTime')}
              {timeSort === 1 && <ArrowDownWideNarrow className="h-3 w-3 rotate-180" />}
            </span>
          </TH>
          <TH />
        </THead>
        <TBody>
          {failure ? <tr><TD colSpan={colCount}>{failure}</TD></tr>
            : <TableState colSpan={colCount} loading={loading} empty={!loading && items.length === 0} emptyText={tt('empty')} />}
        </TBody>
        {!loading && <WindowedRows items={items} columns={colCount} estimate={69}>{(row) => {
              const isSelected = selected.has(row.emailId)
              const accountEmail = Number(row.type) === 0 ? row.toEmail : row.sendEmail
              const { link } = getMailInsight(row)
              return (
                <tr
                  key={row.emailId}
                  onClick={() => onRowClick(row)}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    setMenuFor(row.emailId)
                  }}
                  className={cn(
                    'group cursor-pointer transition-colors duration-500',
                    isSelected || menuFor === row.emailId || openRow?.emailId === row.emailId
                      ? 'bg-accent-soft'
                      : freshIds.has(row.emailId)
                        ? 'bg-accent-tint'
                        : 'hover:bg-surface-2/70'
                  )}
                >
                  <TD>
                    <span onClick={(e) => e.stopPropagation()}>
                      <Checkbox checked={isSelected} onChange={() => toggleOne(row.emailId)} />
                    </span>
                  </TD>
                  <TD>
                    <StatusBadges email={row} tt={tt} />
                  </TD>
                  <TD>
                    <div className="truncate font-medium text-fg">
                      <Highlight text={row.name || row.sendEmail} keyword={kw} />
                    </div>
                    <div className="truncate text-xs text-fg-3">
                      <Highlight text={row.sendEmail} keyword={kw} />
                    </div>
                  </TD>
                  <TD>
                    <div className="flex min-w-0 items-center gap-1.5">
                      {row.code && (
                        <button
                          type="button"
                          title={tt('copyCode')}
                          onClick={(e) => {
                            e.stopPropagation()
                            void copyCode(row.code)
                          }}
                          className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-ink transition-colors hover:bg-accent-tint cursor-pointer"
                        >
                          {tt('codeTag')} {row.code}
                        </button>
                      )}
                      {link && (
                        <span className="flex min-w-0 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <LinkChip link={link} lang={lang} source={linkSourceOf(row)} />
                        </span>
                      )}
                      <span className={cn('truncate font-medium', row.subject ? 'text-fg' : 'text-fg-3')}>
                        {row.subject ? <Highlight text={row.subject} keyword={kw} /> : tt('noSubject')}
                      </span>
                    </div>
                    {(row.listText || row.text) && (
                      <div className="mt-0.5 truncate text-xs text-fg-3">
                        <Highlight text={row.listText || row.text} keyword={kw} />
                      </div>
                    )}
                  </TD>
                  <TD>
                    <div className="flex min-w-0 items-center gap-1 text-fg-2">
                      <AtSign className="h-3.5 w-3.5 shrink-0 text-fg-3" />
                      <span className="truncate">
                        <Highlight text={accountEmail} keyword={kw} />
                      </span>
                    </div>
                    <div className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-fg-3">
                      <CircleUser className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {row.userEmail ? <Highlight text={row.userEmail} keyword={kw} /> : tt('noUser')}
                      </span>
                    </div>
                  </TD>
                  <TD className="truncate whitespace-nowrap text-right text-xs tabular-nums text-fg-3">
                    <span title={formatFullDate(row.createTime)}>{formatEmailTime(row.createTime, lang)}</span>
                  </TD>
                  <TD>
                    <div className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
                      {canDelete && (
                        <span className="opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <IconAction title={tt('delete')} danger onClick={() => void deleteEmails([row.emailId])}>
                            <Trash2 className="h-4 w-4" />
                          </IconAction>
                        </span>
                      )}
                      <Dropdown open={menuFor === row.emailId} onOpenChange={(o) => setMenuFor(o ? row.emailId : null)}>
                        <DropdownTrigger asChild>
                          <button
                            type="button"
                            title={tt('more')}
                            className="rounded-full p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg cursor-pointer"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </DropdownTrigger>
                        <DropdownContent>
                          {row.code && (
                            <>
                              <DropdownItem onSelect={() => void copyCode(row.code)}>
                                <Copy className="h-4 w-4 text-fg-3" />
                                {tt('copyCode')}
                              </DropdownItem>
                              <DropdownSeparator />
                            </>
                          )}
                          <DropdownItem onSelect={() => quickSearch('user', row.userEmail)}>
                            <CircleUser className="h-4 w-4 text-fg-3" />
                            {tt('searchUser')}
                          </DropdownItem>
                          <DropdownItem onSelect={() => quickSearch('account', row.toEmail)}>
                            <AtSign className="h-4 w-4 text-fg-3" />
                            {tt('searchAccount')}
                          </DropdownItem>
                          <DropdownItem onSelect={() => quickSearch('name', row.name)}>
                            <Search className="h-4 w-4 text-fg-3" />
                            {tt('searchSender')}
                          </DropdownItem>
                          {canDelete && (
                            <>
                              <DropdownSeparator />
                              <DropdownItem danger onSelect={() => void deleteEmails([row.emailId])}>
                                <Trash2 className="h-4 w-4" />
                                {tt('delete')}
                              </DropdownItem>
                            </>
                          )}
                        </DropdownContent>
                      </Dropdown>
                    </div>
                  </TD>
                </tr>
              )
            }}</WindowedRows>}
      </Table>

      {/* 小屏幕用卡片列表代替表格 */}
      <div className="space-y-2.5 md:hidden">
        {loading ? (
          <LoadingBlock />
        ) : failure || (items.length === 0 ? (
          <div className="rc-group py-10 text-center text-[13px] text-fg-3">{tt('empty')}</div>
        ) : (
          <WindowedRows items={items} estimate={147} gap="space-y-2.5">{(row) => {
            const isSelected = selected.has(row.emailId)
            const accountEmail = Number(row.type) === 0 ? row.toEmail : row.sendEmail
            const { link } = getMailInsight(row)
            return (
              <div
                key={row.emailId}
                onClick={() => onRowClick(row)}
                className={cn(
                  'rc-group cursor-pointer p-4 transition-colors active:bg-surface-2/70',
                  (isSelected || openRow?.emailId === row.emailId) && 'ring-1 ring-accent/40',
                  freshIds.has(row.emailId) && 'bg-accent-tint'
                )}
              >
                <div className="flex items-start gap-3">
                  <span className="pt-0.5" onClick={(e) => e.stopPropagation()}>
                    <Checkbox checked={isSelected} onChange={() => toggleOne(row.emailId)} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-medium text-fg">
                        <Highlight text={row.name || row.sendEmail} keyword={kw} />
                      </span>
                      <span className="shrink-0 text-[11px] tabular-nums text-fg-3" title={formatFullDate(row.createTime)}>
                        {formatEmailTime(row.createTime, lang)}
                      </span>
                    </div>
                    <div className="mt-1 flex min-w-0 items-center gap-1.5">
                      {row.code && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void copyCode(row.code)
                          }}
                          className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-ink cursor-pointer"
                        >
                          {row.code}
                        </button>
                      )}
                      {link && (
                        <span className="flex min-w-0 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <LinkChip link={link} lang={lang} source={linkSourceOf(row)} />
                        </span>
                      )}
                      <span className={cn('truncate text-[13px]', row.subject ? 'text-fg' : 'text-fg-3')}>
                        {row.subject ? <Highlight text={row.subject} keyword={kw} /> : tt('noSubject')}
                      </span>
                    </div>
                    {(row.listText || row.text) && (
                      <div className="mt-0.5 line-clamp-2 text-xs text-fg-3">
                        <Highlight text={row.listText || row.text} keyword={kw} />
                      </div>
                    )}
                    <div className="mt-2.5 flex min-w-0 items-center gap-2">
                      <StatusBadges email={row} tt={tt} />
                      <span className="flex min-w-0 items-center gap-1 text-[11px] text-fg-3">
                        <AtSign className="h-3 w-3 shrink-0" />
                        <span className="truncate">{accountEmail}</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )
          }}</WindowedRows>
        ))}
      </div>

      {!loading && items.length > 0 && (
        <div ref={sentinelRef} className="flex items-center justify-center py-5 text-xs text-fg-3">
          {hasMore ? (
            loadingMore ? (
              <Loader2 className="h-4 w-4 animate-spin text-fg-3" />
            ) : (
              <Button variant="ghost" size="sm" onClick={() => void load(false)}>
                {tt('loadMore')}
              </Button>
            )
          ) : (
            <span>{tt('noMore')}</span>
          )}
        </div>
      )}

      <EmailDrawer
        open={Boolean(openRow)}
        onOpenChange={(o) => {
          if (!o) closeDetail()
        }}
        row={openRow}
        email={detail}
        loading={detailLoading}
        lang={lang}
        tt={tt}
        canDelete={canDelete}
        onDelete={async (email) => {
          if (await deleteEmails([email.emailId])) closeDetail()
        }}
        onTranslate={config.translate ? translateAnyEmail : undefined}
      />

      {canDelete && (
        <ClearEmailModal open={clearOpen} onOpenChange={setClearOpen} tt={tt} confirm={confirm} onCleared={() => {
          setClearOpen(false)
          void load(true)
        }} />
      )}

      {confirmElement}
    </PageShell>
  )
}
