import { cn } from '@/lib/utils'

export function BrandLogo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 overflow-hidden bg-[#3B82F6] ring-1 ring-white/25 shadow-[0_4px_14px_-3px_rgba(59,130,246,0.5)]',
        className
      )}
    >
      <img
        src="/logo.png?v=3"
        alt="K-Mail"
        draggable={false}
        className="h-full w-full select-none object-cover"
      />
    </span>
  )
}
