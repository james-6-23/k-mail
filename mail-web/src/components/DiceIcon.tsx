import { cn } from '@/lib/utils'

/**
 * 随机邮箱专用骰子图标：圆角骰面 + 对角三点。
 * 放在带 group 的按钮里悬停会轻转；rolling 时持续翻滚，代替加载转圈。
 */
export function DiceIcon({ className, rolling = false }: { className?: string; rolling?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={cn(
        'shrink-0 transition-transform duration-300 ease-out',
        rolling ? 'dice-rolling' : 'group-hover:-rotate-[14deg] group-hover:scale-110 group-active:rotate-[200deg]',
        className
      )}
    >
      <rect
        x="3.25"
        y="3.25"
        width="17.5"
        height="17.5"
        rx="5"
        fill="currentColor"
        fillOpacity={0.12}
        stroke="currentColor"
        strokeWidth={1.9}
      />
      <circle cx="8.6" cy="8.6" r="1.55" fill="currentColor" />
      <circle cx="12" cy="12" r="1.55" fill="currentColor" />
      <circle cx="15.4" cy="15.4" r="1.55" fill="currentColor" />
    </svg>
  )
}
