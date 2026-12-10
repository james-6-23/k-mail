import type { CSSProperties } from 'react'

/** 低于这个不透明度时，照片会透出太多、卡片文字看不清 */
export const LOGIN_OPACITY_MIN = 0.4
export const LOGIN_OPACITY_DEFAULT = 0.88

export function normalizeLoginOpacity(value: unknown): number {
  if (value === null || value === undefined || value === '') return LOGIN_OPACITY_DEFAULT
  const n = Number(value)
  if (!Number.isFinite(n)) return LOGIN_OPACITY_DEFAULT
  return Math.min(1, Math.max(LOGIN_OPACITY_MIN, n))
}

/**
 * 有登录背景时卡片的底色与磨砂效果。越透明，模糊越强，背后的照片只留下柔和的色彩，
 * 文字始终清楚。scale 用于缩小的预览，让模糊程度与实际页面看起来一致。
 */
export function loginCardStyle(opacity: unknown, isDark: boolean, scale = 1): CSSProperties {
  const alpha = normalizeLoginOpacity(opacity)
  const clarity = 1 - alpha
  const blur = Math.round((20 + clarity * 32) * scale)
  // 浅色把背后提亮成乳白，深色把背后压暗，越透明调整越多，避免卡片发灰
  const brightness = isDark ? 1 - clarity * 0.35 : 1 + clarity * 0.55
  const filter = `blur(${blur}px) saturate(${(1.25 + clarity * 0.6).toFixed(2)}) brightness(${brightness.toFixed(2)})`
  return {
    backgroundColor: isDark ? `rgba(20, 23, 38, ${alpha})` : `rgba(255, 255, 255, ${alpha})`,
    backdropFilter: filter,
    WebkitBackdropFilter: filter,
  }
}
