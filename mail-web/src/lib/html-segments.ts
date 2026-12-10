/*
 * 在渲染后的邮件 DOM 上把段落换成译文。切分规则与后端 mail-worker/src/utils/html-segments.js 一致，
 * 两边按 src 字符串配对；改动规则时两边要同步。
 */

const BLOCK_TAGS = new Set([
  'address', 'article', 'aside', 'blockquote', 'body', 'caption', 'center', 'dd', 'details', 'dialog', 'div',
  'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header',
  'hr', 'html', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'tbody', 'td', 'tfoot',
  'th', 'thead', 'tr', 'ul',
])
const BLOCK_SELECTOR = [...BLOCK_TAGS].join(',')
const IGNORE_TAGS = new Set(['script', 'style', 'noscript', 'template', 'head', 'title', 'meta', 'link', 'base', 'iframe', 'object', 'embed'])
const KEEP_TAGS = new Set(['code', 'kbd', 'samp', 'var', 'svg', 'math'])
const TRANSPARENT_TAGS = new Set(['form'])

export type TranslateMode = 'replace' | 'bilingual'

/** 双语对照时插入的译文块 class，样式由 ShadowHtml 提供 */
export const BILINGUAL_CLASS = 'kmail-tr'

const tagOf = (node: Node) => ((node as Element).localName || node.nodeName || '').toLowerCase()
const isTransparent = (tag: string) => TRANSPARENT_TAGS.has(tag) || tag.includes(':') || tag.includes('-')
const noTranslate = (el: Element) =>
  el.getAttribute('translate') === 'no' || /\bnotranslate\b/.test(el.getAttribute('class') || '')
const hasBlock = (el: Element) => Boolean(el.querySelector(BLOCK_SELECTOR))
const escapeText = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const unescapeText = (text: string) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

function collectRuns(root: Node): Node[][] {
  const runs: Node[][] = []
  const visit = (parent: Node) => {
    let run: Node[] = []
    const flush = () => {
      if (run.length) runs.push(run)
      run = []
    }
    const walk = (nodes: NodeListOf<ChildNode>) => {
      for (const node of Array.from(nodes)) {
        if (node.nodeType === Node.TEXT_NODE) {
          run.push(node)
          continue
        }
        if (node.nodeType !== Node.ELEMENT_NODE) continue
        const el = node as Element
        const tag = tagOf(el)
        if (IGNORE_TAGS.has(tag)) continue
        if (isTransparent(tag)) {
          walk(el.childNodes)
          continue
        }
        if (BLOCK_TAGS.has(tag) || hasBlock(el)) {
          flush()
          if (tag !== 'pre' && !noTranslate(el) && !el.classList.contains(BILINGUAL_CLASS)) visit(el)
          continue
        }
        run.push(node)
      }
    }
    walk(parent.childNodes)
    flush()
  }
  visit(root)
  return runs
}

function serializeRun(run: Node[]) {
  const elements: (Element | null)[] = [null]
  const ser = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return escapeText((node.nodeValue || '').replace(/\s+/g, ' '))
    if (node.nodeType !== Node.ELEMENT_NODE) return ''
    const el = node as Element
    const tag = tagOf(el)
    if (IGNORE_TAGS.has(tag)) return ''
    if (isTransparent(tag)) return Array.from(el.childNodes).map(ser).join('')
    const index = elements.push(el) - 1
    if (KEEP_TAGS.has(tag) || noTranslate(el) || !(el.textContent || '').trim()) return `<${index}/>`
    return `<${index}>${Array.from(el.childNodes).map(ser).join('')}</${index}>`
  }
  return { src: run.map(ser).join('').trim(), elements }
}

/** 按占位符把译文还原成 DOM：成对的克隆原元素（不含子节点）后填入译文，自闭合的整个克隆 */
function buildFragment(doc: Document, dst: string, elements: (Element | null)[]): DocumentFragment | null {
  const fragment = doc.createDocumentFragment()
  const stack: { index: string; node: Node }[] = [{ index: '', node: fragment }]
  const re = /<(\/?)(\d+)(\/?)>/g
  let last = 0
  const pushText = (text: string) => {
    if (text) stack[stack.length - 1].node.appendChild(doc.createTextNode(unescapeText(text)))
  }
  for (const match of dst.matchAll(re)) {
    pushText(dst.slice(last, match.index))
    last = (match.index ?? 0) + match[0].length
    const [, close, index, self] = match
    const source = elements[Number(index)]
    if (!source) return null
    if (self) {
      stack[stack.length - 1].node.appendChild(source.cloneNode(true))
    } else if (close) {
      if (stack.length < 2 || stack[stack.length - 1].index !== index) return null
      stack.pop()
    } else {
      const clone = source.cloneNode(false)
      stack[stack.length - 1].node.appendChild(clone)
      stack.push({ index, node: clone })
    }
  }
  pushText(dst.slice(last))
  return stack.length === 1 ? fragment : null
}

/**
 * 把译文应用到 root 下的邮件内容，返回 { applied, total }：
 * total 是可配对的段落数，applied 是实际替换成功的段落数。
 */
export function applyTranslations(root: Element, translations: Map<string, string>, mode: TranslateMode) {
  const doc = root.ownerDocument
  let applied = 0
  let total = 0
  for (const run of collectRuns(root)) {
    const { src, elements } = serializeRun(run)
    const dst = src ? translations.get(src) : undefined
    if (dst === undefined) continue
    total++
    const fragment = buildFragment(doc, dst, elements)
    if (!fragment) continue
    const first = run[0]
    const parent = first.parentNode
    if (!parent) continue
    if (mode === 'bilingual') {
      const wrap = doc.createElement('span')
      wrap.className = BILINGUAL_CLASS
      wrap.appendChild(fragment)
      const lastNode = run[run.length - 1]
      lastNode.parentNode?.insertBefore(wrap, lastNode.nextSibling)
    } else {
      parent.insertBefore(fragment, first)
      run.forEach((node) => node.parentNode?.removeChild(node))
    }
    applied++
  }
  return { applied, total }
}
