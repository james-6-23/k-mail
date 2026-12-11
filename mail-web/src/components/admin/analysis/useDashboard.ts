import { useCallback, useEffect, useRef, useState } from 'react'
import { http } from '@/lib/api'
import { ranges, type Dashboard, type Range } from './report'

const RANGE_KEY = 'kmail_analysis_range'
const REFRESH_KEY = 'kmail_analysis_auto_refresh'
export type AutoRefresh = 0 | 60 | 300

export function useDashboard() {
  const [initial] = useState(() => ranges.find(r => r === localStorage.getItem(RANGE_KEY)) ?? '7')
  const [timeZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
  const [report, setReport] = useState<Dashboard>()
  const [pending, setPending] = useState<Range | null>(null)
  const [failed, setFailed] = useState<Range | null>(null)
  const [auto, setAuto] = useState<AutoRefresh>(() => {
    const saved = Number(localStorage.getItem(REFRESH_KEY))
    return saved === 60 || saved === 300 ? saved : 0
  })
  const [cooling, setCooling] = useState(false)
  const lastCheck = useRef(0)
  const request = useRef<AbortController | null>(null)
  // 范围和数据一起提交。切换失败时仍选中上一个有效范围，可重试失败的请求。
  const range = report?.range ?? initial
  const load = useCallback(async (target: Range, force = false) => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setPending(target)
    setFailed(null)
    if (force) setCooling(true)
    try {
      const data = await http.get<Dashboard>('/analysis/echarts', {
        view: 'dashboard', timeZone, range: target, refresh: force ? 1 : undefined,
      }, AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]))
      if (controller.signal.aborted) return
      if (data.range !== target || !data.series?.length) throw new Error('Unexpected analytics response')
      setReport(prev => prev?.generatedAt === data.generatedAt && prev.range === target
        ? { ...prev, cached: data.cached } : data)
      localStorage.setItem(RANGE_KEY, target)
      lastCheck.current = Date.now()
    } catch {
      if (!controller.signal.aborted) setFailed(target)
    } finally {
      if (request.current === controller) {
        request.current = null
        setPending(null)
      }
    }
  }, [timeZone])

  useEffect(() => {
    const frame = requestAnimationFrame(() => void load(initial))
    return () => {
      cancelAnimationFrame(frame)
      request.current?.abort()
    }
  }, [initial, load])

  useEffect(() => {
    if (!cooling) return
    const id = window.setTimeout(() => setCooling(false), 3000)
    return () => window.clearTimeout(id)
  }, [cooling])

  useEffect(() => {
    localStorage.setItem(REFRESH_KEY, String(auto))
    if (!auto || (failed && failed !== range)) return
    const check = () => {
      if (!document.hidden && !request.current && Date.now() - lastCheck.current >= auto * 1000) void load(range)
    }
    const id = window.setInterval(check, auto * 1000)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', check)
    }
  }, [auto, failed, load, range])

  return { report, range, timeZone, auto, setAuto, load, pending, failed, cooling }
}
