import { useEffect, useRef } from 'react'
import DOMPurify from 'dompurify'

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:'])

export function ShadowHtml({ html }: { html: string }) {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' })

    const clean = DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'base', 'meta'],
      ADD_ATTR: ['target'],
    })

    shadow.innerHTML = `
      <style>
        :host {
          display: block;
          width: 100%;
          color: #18181b;
          font-family: "Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
          font-size: 13.5px;
          line-height: 1.68;
          word-break: break-word;
          overflow-wrap: anywhere;
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
        }
        *, *::before, *::after {
          box-sizing: border-box;
        }
        .mail-body {
          min-width: 0;
          max-width: 100%;
        }
        .mail-body > :first-child {
          margin-top: 0;
        }
        .mail-body > :last-child {
          margin-bottom: 0;
        }
        h1, h2, h3, h4 {
          color: #09090b;
          letter-spacing: -0.015em;
          line-height: 1.32;
        }
        p {
          margin: 0.75em 0;
        }
        img, svg, video {
          max-width: 100%;
          height: auto;
        }
        a {
          color: #2563eb;
          text-decoration-thickness: 1px;
          text-underline-offset: 2px;
          transition: color 120ms ease;
        }
        a:hover {
          color: #1d4ed8;
        }
        hr {
          border: 0;
          border-top: 1px solid #e4e4e7;
          margin: 1.25em 0;
        }
        blockquote {
          margin: 1em 0;
          padding: 0.25em 1em;
          border-left: 3px solid #d4d4d8;
          color: #52525b;
        }
        pre {
          background: #f4f4f5;
          border: 1px solid #e4e4e7;
          border-radius: 8px;
          padding: 12px 14px;
          overflow-x: auto;
          font-size: 13px;
          line-height: 1.55;
        }
        code {
          font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        }
        pre, code {
          white-space: pre-wrap;
          word-break: break-word;
        }
        table {
          max-width: 100% !important;
          border-collapse: collapse;
        }
        td, th {
          word-break: break-word;
        }
      </style>
      <div class="mail-body">${clean}</div>
    `

    // 确保所有链接在新标签页安全打开，并拦截非法协议
    shadow.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
      const rawHref = a.getAttribute('href')?.trim() || ''
      if (!rawHref || rawHref.startsWith('#')) return
      try {
        const parsed = new URL(rawHref, window.location.origin)
        if (!SAFE_PROTOCOLS.has(parsed.protocol)) {
          a.removeAttribute('href')
          return
        }
        a.setAttribute('target', '_blank')
        a.setAttribute('rel', 'noopener noreferrer nofollow')
        if (!a.getAttribute('title') && (parsed.protocol === 'http:' || parsed.protocol === 'https:')) {
          a.setAttribute('title', parsed.hostname)
        }
      } catch {
        a.removeAttribute('href')
      }
    })
  }, [html])

  return (
    // 邮件 HTML 通常假定白色背景：浅色主题下无缝融入，深色主题下放进白色卡片
    <div className="overflow-hidden rounded-2xl bg-white text-zinc-900 dark:ring-1 dark:ring-white/10">
      <div className="overflow-x-auto dark:p-6">
        <div ref={hostRef} />
      </div>
    </div>
  )
}
