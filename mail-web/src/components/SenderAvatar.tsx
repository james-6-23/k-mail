import { useSyncExternalStore, type CSSProperties } from 'react'
import { cn, getAvatarTone, getInitials } from '@/lib/utils'

// 品牌图标数据较大，单独分包、启动后异步加载；加载完成前先显示首字母头像
type BrandModule = typeof import('@/lib/brand-icons')
let brandModule: BrandModule | null = null
const listeners = new Set<() => void>()
void import('@/lib/brand-icons')
  .then((mod) => {
    brandModule = mod
    for (const listener of listeners) listener()
  })
  .catch(() => {
    /* 加载失败时保持首字母头像 */
  })

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function useBrandModule() {
  return useSyncExternalStore(subscribe, () => brandModule, () => null)
}

/**
 * 发件人头像：知名公司显示品牌 Logo，其余显示首字母。
 * className 只传尺寸、圆角与字号，底色由组件决定。
 */
export function SenderAvatar({
  name,
  email,
  toneSeed,
  className,
}: {
  name?: string | null
  /** 发件地址，用于匹配品牌 */
  email?: string | null
  /** 首字母头像的配色种子，默认用发件地址 */
  toneSeed?: string | null
  className?: string
}) {
  const brands = useBrandModule()
  const brand = brands?.getBrandIcon(email) ?? null

  if (!brand) {
    return (
      <div
        className={cn('flex shrink-0 items-center justify-center', getAvatarTone(toneSeed ?? email), className)}
      >
        {getInitials(name, email)}
      </div>
    )
  }

  let tileStyle: CSSProperties | undefined
  let iconStyle: CSSProperties | undefined
  let iconClass = 'text-fg'
  if (brand.kind === 'path') {
    const lum = brands!.brandLuminance(brand.hex)
    if (lum > 0.7) {
      // 很浅的品牌色（如 Snapchat 黄）做底色，图形用黑色
      tileStyle = { backgroundColor: brand.hex }
      iconStyle = { color: '#111111' }
      iconClass = ''
    } else if (lum < 0.05) {
      // 黑色 / 深藏青等品牌色：浅色界面照原色，深色界面改用前景色以免看不见
      iconStyle = { '--brand-color': brand.hex } as CSSProperties
      iconClass = 'text-[color:var(--brand-color)] dark:text-fg'
    } else {
      iconStyle = { color: brand.hex }
      iconClass = ''
    }
  }

  return (
    <div
      title={brand.title}
      aria-label={brand.title}
      style={tileStyle}
      className={cn(
        'flex shrink-0 items-center justify-center bg-white ring-1 ring-inset ring-black/[0.06] dark:bg-white/[0.08] dark:ring-white/[0.08]',
        className
      )}
    >
      {brand.kind === 'path' ? (
        <svg viewBox="0 0 24 24" aria-hidden className={cn('h-[56%] w-[56%]', iconClass)} style={iconStyle}>
          <path d={brand.path} fill="currentColor" />
        </svg>
      ) : (
        <svg
          viewBox={brand.viewBox}
          aria-hidden
          fill={brand.fill}
          fillRule={brand.fillRule}
          className={cn('h-[56%] w-[56%]', iconClass)}
          dangerouslySetInnerHTML={{ __html: brand.body }}
        />
      )}
    </div>
  )
}
