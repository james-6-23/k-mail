import { siTelegram } from 'simple-icons'

export function TelegramIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path d={siTelegram.path} fill="currentColor" />
    </svg>
  )
}
