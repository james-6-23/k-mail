import { useEffect, useMemo, useRef } from 'react'
import { graphic, init, use, type ECharts, type ComposeOption } from 'echarts/core'
import { BarChart, LineChart, type BarSeriesOption, type LineSeriesOption } from 'echarts/charts'
import {
  GridComponent, TooltipComponent, DataZoomSliderComponent,
  type GridComponentOption, type TooltipComponentOption, type DataZoomComponentOption,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useTheme } from '@/lib/theme'
import { hourly, local, num, type Interval, type Range } from './report'

use([BarChart, LineChart, GridComponent, TooltipComponent, DataZoomSliderComponent, CanvasRenderer])

type Option = ComposeOption<BarSeriesOption | LineSeriesOption | GridComponentOption | TooltipComponentOption | DataZoomComponentOption>
export type Series = {
  id: string
  name: string
  values: (number | null)[]
  color: string
  style: 'area' | 'bar' | 'line' | 'dash'
  secondary?: boolean
}

interface Props {
  title: string
  range: Range
  points: Interval[]
  series: Series[]
  onPick?: (index: number, id: string) => void
}

function plot(s: Series, count: number, enabled: boolean): BarSeriesOption | LineSeriesOption {
  const common = {
    id: s.id, name: s.name, color: s.color, data: s.values,
    yAxisIndex: s.secondary ? 1 : 0,
    cursor: enabled && s.id !== 'average' ? 'pointer' : 'default',
  }
  if (s.style === 'bar') return {
    ...common, type: 'bar', barMaxWidth: 24, barGap: '15%',
    itemStyle: { color: s.color, borderRadius: [3, 3, 0, 0] },
  }
  const dashed = s.style === 'dash'
  return {
    ...common,
    type: 'line', smooth: 0.23, smoothMonotone: 'x', symbol: 'circle',
    showSymbol: count <= 15 && !dashed, symbolSize: 6,
    lineStyle: { width: dashed ? 1.5 : 2.4, type: dashed ? 'dashed' : 'solid', opacity: dashed ? 0.68 : 1 },
    areaStyle: s.style === 'area' ? {
      color: new graphic.LinearGradient(0, 0, 0, 1, [
        { offset: 0, color: s.color + '42' }, { offset: 1, color: s.color + '02' },
      ]),
    } : undefined,
  }
}

/** ECharts 只在首张图表进入视口后加载。尺寸变化交给 resize，刷新时仅替换数据系列。 */
export default function EChart({ title, range, points, series, onPick }: Props) {
  const { isDark } = useTheme()
  const el = useRef<HTMLDivElement>(null)
  const chart = useRef<ECharts | null>(null)
  const action = useRef(onPick)
  const focus = useRef(0)
  action.current = onPick
  const enabled = Boolean(onPick)
  const option = useMemo<Option>(() => {
    const secondary = series.some(s => s.secondary)
    const zoom = points.length >= 60
    const line = isDark ? '#ffffff19' : '#0f172a15'
    const text = isDark ? '#aab6c9' : '#677587'
    const axis = {
      type: 'value' as const, minInterval: 1, splitNumber: 4,
      axisLabel: { color: text, fontSize: 10.5, formatter: (v: number) => num(v) },
      splitLine: { lineStyle: { type: 'dashed' as const, color: line } },
    }
    const bars = series.some(s => s.style === 'bar')
    return {
      animationDuration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300,
      animationDurationUpdate: 0,
      textStyle: { fontFamily: getComputedStyle(document.body).fontFamily },
      grid: { left: 1, right: secondary ? 2 : 12, top: 12, bottom: zoom ? 30 : 2, containLabel: true },
      tooltip: {
        renderMode: 'richText', trigger: 'axis', confine: true,
        axisPointer: { type: bars ? 'shadow' : 'line', shadowStyle: { color: line } },
        backgroundColor: isDark ? '#242938' : '#ffffff', borderColor: line, borderWidth: 1,
        textStyle: { fontSize: 12, color: isDark ? '#eceef4' : '#1f2937' },
      },
      xAxis: {
        type: 'category', boundaryGap: bars || points.length === 1,
        data: points.map(p => local(p.from).format(hourly(range) ? 'MM/DD HH:mm' : 'YYYY/MM/DD')),
        axisLine: { show: false }, axisTick: { show: false },
        axisLabel: { color: text, fontSize: 10.5, margin: 12, hideOverlap: true,
          formatter: (label: string) => label.slice(-5) },
      },
      yAxis: [axis, { ...axis, show: secondary, scale: true, splitLine: { show: false } }],
      dataZoom: zoom ? [{
        type: 'slider', height: 14, bottom: 0, showDetail: false, brushSelect: false,
        borderColor: 'transparent', fillerColor: series[0].color + '22', backgroundColor: line,
      }] : [],
      series: series.map(s => plot(s, points.length, enabled)),
    }
  }, [isDark, points, range, series, enabled])

  useEffect(() => {
    const node = el.current!
    const instance = init(node)
    chart.current = instance
    instance.on('click', params => {
      if (params.componentType === 'series' && params.dataIndex >= 0) {
        action.current?.(params.dataIndex, String(params.seriesId))
      }
    })
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (node.clientWidth && node.clientHeight) instance.resize()
      })
    })
    observer.observe(node)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      instance.dispose()
      chart.current = null
    }
  }, [])

  useEffect(() => {
    chart.current?.setOption(option, { replaceMerge: ['series', 'dataZoom'], lazyUpdate: true })
    focus.current = Math.min(focus.current, points.length - 1)
  }, [option, points.length])

  return <div ref={el} role="img" aria-label={title} tabIndex={0}
    className="h-full w-full rounded-lg focus-visible:outline-2 focus-visible:outline-accent"
    onBlur={() => chart.current?.dispatchAction({ type: 'hideTip' })}
    onKeyDown={event => {
      if (event.key === 'Enter') onPick?.(focus.current, series[0].id)
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
      event.preventDefault()
      focus.current = (points.length + focus.current + (event.key === 'ArrowRight' ? 1 : -1)) % points.length
      chart.current?.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: focus.current })
    }}
  />
}
