/** 后台与内嵌登录页预览之间的 postMessage 类型 */
export const LOGIN_PREVIEW_MESSAGE = 'kmail-login-preview'

export interface LoginPreviewState {
  theme: 'light' | 'dark'
  lang: 'zh' | 'en'
  opacity?: number
  /** 背景的存储 key 或完整地址，空字符串表示不使用背景 */
  background?: string | null
}
