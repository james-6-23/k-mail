import { useState } from 'react'
import dayjs from 'dayjs'
import { AlertCircle, BarChart3, CircleHelp, RefreshCw } from 'lucide-react'
import { Button, Modal, Select } from '@/components/ui'
import { cn } from '@/lib/utils'
import { EmptyState, type AdminPageProps } from './kit'
import { AddressStats, DeliveryQuality, Inventory, Sources, TopAddresses } from './analysis/Breakdowns'
import { Domains } from './analysis/Domains'
import { Heatmap } from './analysis/Heatmap'
import { InView, Metrics, Placeholder, Segments } from './analysis/parts'
import { openMail, rangeName, ranges, windowLabel, type Range } from './analysis/report'
import { Growth, Traffic } from './analysis/Trends'
import { useDashboard, type AutoRefresh } from './analysis/useDashboard'

export default function AnalysisPage({ lang, config, hasPerm }: AdminPageProps) {
  const zh = lang === 'zh'
  const { report, range, timeZone, auto, setAuto, load, pending, failed, cooling } = useDashboard()
  const [help, setHelp] = useState(false)
  const drill = hasPerm('all-email:query') ? openMail : undefined
  const panels = report && { data: report, lang, drill }
  const retry = zh ? '重试' : 'Retry'
  const refresh = zh ? '刷新' : 'Refresh'
  const definitions = zh ? '统计说明' : 'About the metrics'
  const stamp = report && <span className="text-[11px] whitespace-nowrap text-fg-3 tabular-nums">
    {report.cached ? (zh ? '缓存' : 'Cached') : (zh ? '更新于' : 'Updated')} {dayjs(report.generatedAt).format('HH:mm:ss')}
  </span>
  const error = failed && (zh ? `${rangeName(failed, lang)}数据加载失败` : `Could not load ${rangeName(failed, lang)} data`)
  return (
    <div className="@container flex min-w-0 flex-1 flex-col">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-b border-line bg-surface/40 px-3.5 py-3 @lg:px-6 @lg:py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="text-[16px] font-semibold tracking-tight text-fg">{zh ? '数据分析' : 'Analytics'}</h1>
            <button type="button" onClick={() => setHelp(true)} aria-label={definitions} title={definitions}
              className="cursor-pointer rounded-full p-0.5 text-fg-3 hover:text-accent-ink">
              <CircleHelp className="size-3.5" />
            </button>
            <span className="hidden @min-[348px]:inline @5xl:hidden">{stamp}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-fg-2 tabular-nums">
            {report && windowLabel(report, range)}
            <span className="hidden text-fg-3 @lg:inline">{report && ' · '}{timeZone}</span>
          </div>
        </div>
        <div className="order-3 w-full @4xl:order-none @4xl:w-auto">
          <Segments<Range> stretch value={range} onChange={next => { if (next !== range || pending || failed) void load(next) }}
            label={zh ? '统计范围' : 'Range'} items={ranges.map(value => ({ value, label: rangeName(value, lang) }))} />
        </div>
        <div className="flex items-center gap-1.5 @lg:gap-2.5">
          <span className="hidden @5xl:inline">{stamp}</span>
          <Select<AutoRefresh> value={auto} onChange={setAuto} align="end" className="h-8 gap-1.5 rounded-[10px] px-2 text-xs"
            options={[
              { value: 0, label: zh ? '不自动刷新' : 'Manual' },
              { value: 60, label: zh ? '每分钟' : '1 min' },
              { value: 300, label: zh ? '每 5 分钟' : '5 min' },
            ]} />
          <Button size="sm" title={refresh} aria-label={refresh} className="h-8 rounded-[10px] px-2.5"
            onClick={() => void load(range, true)} disabled={!!pending || cooling}>
            <RefreshCw className={cn('size-3.5', !!pending && 'animate-spin')} />
            <span className="hidden @lg:inline">{refresh}</span>
          </Button>
        </div>
      </header>

      <div aria-busy={!!pending} className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3.5 @lg:px-6 @lg:py-5">
        {failed && report && <div role="alert" className="mb-3 flex items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
          <AlertCircle className="size-4 shrink-0" />
          <span className="flex-1">{error}{zh ? '，保留上次成功的数据。' : '. Showing the last available data.'}</span>
          <Button size="sm" variant="ghost" onClick={() => void load(failed, true)}>{retry}</Button>
        </div>}
        {!panels || !report ? failed ? (
          <EmptyState icon={<BarChart3 className="size-6" />} title={error || ''} description={zh ? '请检查网络并重试' : 'Check your connection and try again.'}
            action={<Button size="sm" onClick={() => void load(failed, true)}>{retry}</Button>} />
        ) : (
          <div className="grid grid-cols-2 gap-4 @3xl:grid-cols-4">
            {[0, 1, 2, 3].map(i => <div key={i} className="h-[120px]"><Placeholder /></div>)}
            <div className="col-span-full h-[344px]"><Placeholder /></div>
          </div>
        ) : (
          <div className={cn('mx-auto max-w-[1720px] space-y-3 transition-opacity @lg:space-y-4', pending && pending !== range && 'opacity-60')}>
            <Metrics {...panels} />
            <div className="grid min-w-0 gap-3 @lg:gap-4 @4xl:grid-cols-[minmax(0,1.95fr)_minmax(308px,1fr)]">
              <Traffic {...panels} />
              <DeliveryQuality {...panels} enabled={config.send === 0} />
            </div>
            <div className="grid min-w-0 gap-3 @lg:gap-4 @4xl:grid-cols-[minmax(0,1.95fr)_minmax(308px,1fr)]">
              <Domains {...panels} />
              <AddressStats {...panels} />
            </div>
            <div className="grid min-w-0 gap-3 @lg:gap-4 @3xl:grid-cols-2">
              <Sources {...panels} />
              <TopAddresses {...panels} />
              <InView className="flex min-h-[300px] min-w-0 flex-col [&>section]:flex-1">
                <Heatmap {...panels} />
              </InView>
              <Growth {...panels} canView={hasPerm('user:query')} />
            </div>
            <Inventory {...panels} />
            <div className="flex justify-between text-[11px] text-fg-3 @min-[348px]:hidden">{timeZone}{stamp}</div>
          </div>
        )}
      </div>

      <Modal open={help} onOpenChange={setHelp} title={definitions} description={timeZone} icon={<CircleHelp className="size-5" />}>
        <div className="space-y-3 text-sm leading-relaxed text-fg-2">
          <p>{zh ? '今日截至快照生成时，对比昨天同时段。24 小时为滚动窗口。多日趋势统计截至昨天的完整自然日，对比此前等长的一段时间。'
            : 'Today is compared with the same time yesterday. The 24h window rolls. Longer ranges cover full days through yesterday and compare with the preceding period.'}</p>
          <p>{zh ? '收件量包含无人收件。有效发件只统计已提交与已投递，每条记录计一次，不按收件人数计算。退信、延迟、失败与投诉单独列出。'
            : 'Received includes unassigned mail. Sent counts submitted and delivered records, not individual recipients. Bounces, delays, failures and complaints are listed separately.'}</p>
          <p>{zh ? '活跃邮箱是当前有效且在所选时段收到邮件的邮箱，两个时段使用同一批有效邮箱。邮箱概况按当前有效期划分临时与永久。'
            : 'Active addresses are currently valid and received mail during the period. Both periods use the same address population. Temporary status depends on the current expiration date.'}</p>
          <p>{zh ? '统计依据仍保留的记录，包含标记删除的邮件。永久清理会改变历史数量。点击刷新可重新计算快照。'
            : 'Counts include mail marked deleted, but purged data cannot be counted. Refresh to recompute the snapshot.'}</p>
        </div>
      </Modal>
    </div>
  )
}
