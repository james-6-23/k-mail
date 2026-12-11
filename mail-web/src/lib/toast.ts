import { toast } from 'sonner'

const COPY_TOAST_ID = 'kmail-copy'
export const COPY_TOAST_DURATION = 1500

/** 复制成功提示：固定 id，连续复制只替换上一条、不堆叠，1.5 秒后消失 */
export function toastCopied(message: string) {
  toast.success(message, { id: COPY_TOAST_ID, duration: COPY_TOAST_DURATION })
}

/** 新邮件卡片单独放在一个 Toaster 里，不和操作提示挤在一起 */
export const MAIL_TOASTER_ID = 'mail'
