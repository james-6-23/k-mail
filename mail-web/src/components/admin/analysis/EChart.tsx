import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { ComposeOption } from 'echarts/core'
import type { BarSeriesOption, LineSeriesOption, PieSeriesOption } from 'echarts/charts'
import type { GridComponentOption, LegendComponentOption, TooltipComponentOption } from 'echarts/components'
import { cn } from '@/lib/utils'

echarts.use([BarChart, LineChart, PieChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer])

export type ChartOption = ComposeOption<
  | BarSeriesOption
  | LineSeriesOption
  | PieSeriesOption
  | GridComponentOption
  | LegendComponentOption
  | TooltipComponentOption
>

export interface ChartClickParams {
  seriesName?: string
  seriesIndex?: number
  dataIndex: number
  name: string
  value: unknown
}

export interface ChartSize {
  width: number
  height: number
}

export const graphic = echarts.graphic

/**
 * echarts 容器：挂载时初始化，option 变化时整体重绘，
 * 容器尺寸变化时 resize 并按新尺寸重新生成 option，卸载时 dispose。
 */
export function EChart({
  build,
  className,
  onClick,
}: {
  build: (size: ChartSize) => ChartOption
  className?: string
  /** 点击数据项（扇区、柱子、折线点）时触发 */
  onClick?: (params: ChartClickParams) => void
}) {
  const elRef = useRef<HTMLDivElement>(null)
  const onClickRef = useRef(onClick)
  onClickRef.current = onClick
  const chartRef = useRef<echarts.ECharts | null>(null)
  const buildRef = useRef(build)
  const appliedRef = useRef<typeof build | null>(null)
  buildRef.current = build

  useEffect(() => {
    const el = elRef.current
    if (!el) return
    const chart = echarts.init(el)
    chartRef.current = chart
    appliedRef.current = buildRef.current
    chart.setOption(buildRef.current({ width: el.clientWidth, height: el.clientHeight }), true)
    chart.on('click', (params) => onClickRef.current?.(params as unknown as ChartClickParams))

    let frame = 0
    let lastWidth = el.clientWidth
    let lastHeight = el.clientHeight
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const width = el.clientWidth
        const height = el.clientHeight
        if (width === lastWidth && height === lastHeight) return
        lastWidth = width
        lastHeight = height
        chart.resize()
        chart.setOption(buildRef.current({ width, height }), { notMerge: true, lazyUpdate: true })
      })
    })
    ro.observe(el)

    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
      chart.dispose()
      chartRef.current = null
    }
  }, [])

  useEffect(() => {
    const el = elRef.current
    const chart = chartRef.current
    if (!el || !chart || appliedRef.current === build) return
    appliedRef.current = build
    chart.setOption(build({ width: el.clientWidth, height: el.clientHeight }), true)
  }, [build])

  return <div ref={elRef} className={cn('h-full w-full', className)} />
}
