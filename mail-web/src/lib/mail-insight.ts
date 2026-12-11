import type { EmailItem } from '@/lib/api'
import type { MessageKey } from '@/lib/i18n'
import { stripHtmlSummary } from '@/lib/utils'

export type ActionLinkKind = 'verify' | 'login' | 'reset' | 'invite' | 'security'

export interface ActionLink {
  url: string
  hostname: string
  kind: ActionLinkKind
}

export const ACTION_LINK_LABEL_KEY: Record<ActionLinkKind, MessageKey> = {
  verify: 'verifyLinkLabel',
  login: 'loginLinkLabel',
  reset: 'resetLinkLabel',
  invite: 'inviteLinkLabel',
  security: 'securityLinkLabel',
}

export interface MailInsight {
  summary: string
  link: ActionLink | null
}

/**
 * 判定顺序即优先级：“Confirm password reset” 归为重置，“Verify and sign in” 归为验证，
 * “验证你的身份”“Unusual sign-in activity” 归为账户安全
 */
const KIND_ORDER: ActionLinkKind[] = ['reset', 'security', 'verify', 'login', 'invite']

const KIND_WORDING: Record<ActionLinkKind, RegExp> = {
  reset:
    /reset|(?:change|set|create|choose|update)\s+(?:your\s+|a\s+)?(?:new\s+)?password|recover\s+(?:your\s+)?password|重置|重設|重设|(?:修改|设置|設定|找回)(?:密码|密碼)|パスワード.{0,6}(?:再設定|リセット|変更)|비밀번호.{0,6}(?:재설정|변경)|restablecer|r[ée]initialiser|zur[üu]cksetzen|redefinir|сбро[сш]/i,
  verify:
    /verif|confirm|activat|validat|authenticat|complete\s+(?:your\s+)?(?:registration|sign[\s-]?up)|验证|驗證|确认|確認|激活|啟用|启用|认证|認證|認証|有効化|인증|확인|best[äa]tig|v[ée]rifi|подтверд/i,
  login:
    /sign[\s-]?in|log[\s-]?in|(?:magic|secure|one[\s-]?time)\s+(?:sign[\s-]?in\s+|log[\s-]?in\s+)?link|登录|登入|登錄|ログイン|로그인|iniciar\s+sesi[oó]n|se\s+connecter|anmelden|войти/i,
  invite:
    /accept|\bjoin\b|invitation|invite|加入|接受邀|邀请|邀請|招待|초대|rejoindre|beitreten|unirse/i,
  // 身份核验、账户找回、异常活动审查：不是改密码，也不是普通的邮箱验证
  security:
    /verify\s+(?:your\s+|that\s+it['’]?s\s+)?identity|identity\s+(?:verification|check|confirmation)|confirm\s+(?:it['’]?s|it\s+is|that\s+it['’]?s)\s+you|prove\s+(?:you|that\s+you)|you['’]?re\s+(?:a\s+)?(?:real\s+)?(?:human|person)|real\s+person|not\s+a\s+robot|unusual|suspicious|unrecogni[sz]ed|unauthori[sz]ed|unlock\s+(?:your\s+)?account|account\s+(?:is\s+)?(?:locked|suspended|disabled|restricted)|recover\s+(?:your\s+)?account|account\s+recovery|restore\s+(?:access|your\s+account)|security\s+(?:check(?:up)?|alert|review)|review\s+(?:the\s+|this\s+|recent\s+)?(?:activity|sign[\s-]?in|login)|身份|真人|人机验证|(?:账户|账号|帐户|帳戶|帳號)(?:安全|异常|異常|已被?(?:锁定|鎖定|停用|限制|冻结|凍結))|异常(?:活动|登录|登入)|異常(?:活動|登入)|可疑|解锁|解鎖|解封|(?:找回|恢复|恢復)(?:你的|您的)?(?:账户|账号|帐户|帳戶|帳號)|本人確認|不正なアクセス|본인\s?확인|비정상/i,
}

const KIND_URL: Record<ActionLinkKind, RegExp> = {
  // 单独的 recover 多是账户找回（如 Meta 的身份核验），只有带 password 才算重置密码
  reset: /reset|forgot|passw(?:or)?d/i,
  verify: /verif|confirm|activat|validat|opt-?in/i,
  login: /magic|sign-?in|log-?in|passwordless|authenticate|\/auth\b|\bsso\b|\botp\b|callback/i,
  invite: /invit|accept|\/join\b/i,
  security: /checkpoint|unlock|\/recover(?:y)?(?:[/?#]|$)|account-?recovery|\/security\b|secure-?account|identity|\/challenge\b/i,
}

const NEGATIVE_LABEL =
  /unsubscribe|opt[\s-]?out|退订|退訂|取消订阅|取消訂閱|manage\s+(?:your\s+)?(?:preferences|notifications|subscription)|privacy|terms|\bhelp\b|support|contact|faq|view\s+(?:in|this|it)\s+(?:in\s+)?(?:your\s+)?(?:browser|email|online)|在浏览器中|download|app\s+store|google\s+play|learn\s+more|了解更多|report|举报|舉報|didn['’]?t\s+(?:request|sign|create|make|ask)|wasn['’]?t\s+(?:you|me)|not\s+you|secure\s+your\s+account|不是您|不是你|非本人|(?:没有|沒有|并未|並未|未曾)(?:申请|申請|请求|請求|进行|進行|操作)|block|disable|deactivate|cancel|revoke|decline|reject|拒绝|拒絕|sign[\s-]?out|log[\s-]?out|登出|退出登录|退出登錄/i

/** 真正的邀请邮件会说明“谁邀请了你加入什么”；营销邮件里的 “Accept the invite”、问卷里的“诚挚邀请你”不算 */
const INVITE_EVIDENCE =
  /invited\s+you|invites?\s+you\s+to|you['’]?(?:ve|\s+have)\s+been\s+invited|you['’]?re\s+invited|you\s+are\s+invited|has\s+invited|invitation\s+to\s+(?:join|collaborate)|邀请(?:你|您)(?:加入|成为|协作|協作)|邀請(?:你|您)(?:加入|成為)|招待されました|초대(?:했|되었)/i

const GENERIC_CTA =
  /click\s+here|tap\s+here|\bcontinue\b|get\s+started|\bhere\b|\bgo\b|\bopen\b|this\s+link|点击这里|點擊這裡|点此|點此|继续|繼續|立即|开始|開始|こちら|여기/i

const CONTEXT_CTA =
  /click|tap|button|link|below|following|点击|點擊|按钮|按鈕|链接|連結|以下|下方|クリック|リンク|버튼|링크/i

const EXCLUDED_URL =
  /unsubscribe|unsub[/?=]|opt-?out|list-manage|email-?preferences|notification-?settings|apps\.apple\.com|itunes\.apple\.com|play\.google\.com|\.(?:png|jpe?g|gif|svg|webp|ico|css|js|woff2?)(?:[?#]|$)/i

const SOCIAL_HOST =
  /(?:^|\.)(?:twitter\.com|x\.com|facebook\.com|fb\.com|instagram\.com|linkedin\.com|youtube\.com|youtu\.be|tiktok\.com|t\.me|weibo\.com|pinterest\.com|medium\.com|discord\.gg)$/i

const SUPPORT_PATH = /\/(?:help|support|faq|docs?|privacy|terms|legal|polic(?:y|ies)|about|blog|status|contact)(?:[/?#.]|$)/i

/** 路径段或参数值里的长随机串，是一次性链接的典型特征 */
const OPAQUE_TOKEN = /[A-Za-z0-9_\-.~%]{20,}/

const ACCEPT_HTML = 7
const ACCEPT_TEXT = 5

function squash(text: string | null | undefined): string {
  return (text || '').replace(/\s+/g, ' ').trim()
}

/** 链接前紧挨着的最后一句话 */
function lastClause(text: string): string {
  const parts = text.split(/[。！？!?]|\.\s/).map((part) => part.trim()).filter(Boolean)
  return (parts[parts.length - 1] || '').slice(-80)
}

function parseHttpUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim())
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

function matchKind(table: Record<ActionLinkKind, RegExp>, text: string): ActionLinkKind | null {
  if (!text) return null
  return KIND_ORDER.find((kind) => table[kind].test(text)) ?? null
}

/** 向上逐层找锚点之前的说明文字：按钮常被包在多层表格里（MJML 等模板可达十层以上），提示语在上一个单元格或上一行 */
function precedingText(anchor: Element): string {
  let node: Element | null = anchor
  for (let depth = 0; depth < 14 && node && node.tagName !== 'BODY'; depth++) {
    let text = ''
    let sibling = node.previousSibling
    while (sibling && text.length < 240) {
      text = `${sibling.textContent || ''} ${text}`
      sibling = sibling.previousSibling
    }
    text = squash(text)
    if (text.length >= 12) return text.slice(-240)
    node = node.parentElement
  }
  return ''
}

function looksLikeButton(anchor: Element): boolean {
  if (anchor.getAttribute('role') === 'button') return true
  if (/\b(?:btn|button|cta)\b/i.test(anchor.getAttribute('class') || '')) return true
  const style = anchor.getAttribute('style') || ''
  if (/background(?:-color)?\s*:\s*(?!transparent|none)/i.test(style)) return true
  if (/padding/i.test(style) && /border-radius|border\s*:/i.test(style)) return true
  // “防弹按钮”：带底色的单元格里只有这一个链接
  const cell = anchor.closest('td, th')
  if (cell && squash(cell.textContent) === squash(anchor.textContent)) {
    const cellStyle = cell.getAttribute('style') || ''
    if (cell.hasAttribute('bgcolor') || /background(?:-color)?\s*:\s*(?!transparent|none)/i.test(cellStyle)) {
      return true
    }
  }
  return false
}

interface Scored {
  url: URL
  kind: ActionLinkKind
  score: number
}

function pickBest(candidates: Scored[], threshold: number): ActionLink | null {
  let best: Scored | null = null
  for (const candidate of candidates) {
    if (candidate.score >= threshold && (!best || candidate.score > best.score)) best = candidate
  }
  if (!best) return null
  return {
    url: best.url.toString(),
    hostname: best.url.hostname.replace(/^www\./, ''),
    kind: best.kind,
  }
}

function urlSignals(url: URL) {
  const pathAndQuery = `${url.pathname}${url.search}`
  let decoded = pathAndQuery
  try {
    decoded = decodeURIComponent(pathAndQuery)
  } catch {
    /* 保留原样 */
  }
  return {
    kind: matchKind(KIND_URL, decoded),
    // 魔法链接常把一次性令牌放在 # 片段里
    opaque: OPAQUE_TOKEN.test(pathAndQuery) || OPAQUE_TOKEN.test(url.hash),
    homepage: url.pathname.replace(/\/+$/, '') === '' && !url.search && !url.hash,
    supportPage: SUPPORT_PATH.test(url.pathname),
  }
}

/** 正文标题（如 “Sign in to Claude”）和主题一样能说明整封邮件的意图；只看标题和开头几行，页脚里的“登录”不算 */
function headlineText(doc: Document): string {
  const heading = doc.querySelector('h1, h2, h3')
  const headingText = squash(heading?.textContent)
  if (headingText) return headingText.slice(0, 160)
  const body = doc.body.cloneNode(true) as HTMLElement
  body.querySelectorAll('style, script').forEach((el) => el.remove())
  body.querySelectorAll<HTMLElement>('[style]').forEach((el) => {
    if (/display\s*:\s*none|mso-hide\s*:\s*all/i.test(el.getAttribute('style') || '')) el.remove()
  })
  return squash(body.textContent).slice(0, 160)
}

function fromAnchors(html: string, subject: string, subjectKind: ActionLinkKind | null): ActionLink | null {
  if (!/<a\s/i.test(html)) return null
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const headlineKind = matchKind(KIND_WORDING, headlineText(doc))
  const inviteEvident = INVITE_EVIDENCE.test(`${subject} ${squash(doc.body.textContent).slice(0, 2000)}`)
  const candidates: Scored[] = []

  for (const anchor of Array.from(doc.querySelectorAll('a[href]'))) {
    const url = parseHttpUrl(anchor.getAttribute('href') || '')
    if (!url || EXCLUDED_URL.test(url.href) || SOCIAL_HOST.test(url.hostname)) continue

    const image = anchor.querySelector('img')
    const visibleText = squash(anchor.textContent)
    const label =
      visibleText ||
      squash(image?.getAttribute('alt')) ||
      squash(anchor.getAttribute('title')) ||
      squash(anchor.getAttribute('aria-label'))
    // 链接文字就是网址本身时，文字不携带意图，只能靠上下文
    const labelIsUrl = /^https?:\/\//i.test(label)
    const context = precedingText(anchor)
    const signals = urlSignals(url)

    const labelKind = labelIsUrl ? null : matchKind(KIND_WORDING, label)
    const contextKind = matchKind(KIND_WORDING, context)
    const isButton = looksLikeButton(anchor)
    // “继续”“Open”这类通用按钮本身不说明意图，交给整封邮件的标题 / 主题判断
    const genericButton = !labelIsUrl && !labelKind && isButton && GENERIC_CTA.test(label)
    // 文字说明比网址路径可靠：Meta 的身份核验走 /recover/，邮箱验证也常落到 /auth/callback
    const kind =
      labelKind || contextKind || signals.kind || (genericButton ? headlineKind || subjectKind : null)
    if (!kind) continue
    if (kind === 'invite' && !inviteEvident) continue
    // 仅凭上文判断意图时，上文必须明确在引导点击，否则验证码邮件里的任何链接都会被误认
    if (!labelKind && !signals.kind && !genericButton && !CONTEXT_CTA.test(context)) continue

    let score = 0
    if (labelKind) score += 5
    else if (!labelIsUrl && GENERIC_CTA.test(label)) score += 2
    if (signals.kind === kind) score += 3
    else if (signals.kind) score += 1
    if (signals.opaque) score += 2
    // 裸网址没有按钮文字可看，上文的引导语就是主要依据
    if (contextKind === kind) score += labelIsUrl ? 6 : 2
    if (CONTEXT_CTA.test(context)) score += 1
    if (isButton) score += 2
    if (subjectKind === kind) score += 3
    else if (headlineKind === kind) score += 2

    if (!labelIsUrl && NEGATIVE_LABEL.test(label)) score -= 8
    // “如果不是你本人操作，请点这里”之类紧挨着链接的否定说明；只看链接前的最后一句
    if (NEGATIVE_LABEL.test(lastClause(context))) score -= 6
    if (signals.homepage || signals.supportPage) score -= 4
    if (!visibleText && image) score -= 3
    // “登录 / 加入”在页眉页脚里随处可见，没有主题或上文佐证就不算一次性链接；
    // 但按钮文字和网址都指向同一意图、且带一次性令牌时，本身就足以说明
    const selfEvident = labelKind === kind && signals.kind === kind && signals.opaque
    const corroborated = subjectKind === kind || headlineKind === kind || contextKind === kind
    if ((kind === 'login' || kind === 'invite') && !corroborated && !selfEvident) {
      score -= 4
    }

    candidates.push({ url, kind, score })
  }

  return pickBest(candidates, ACCEPT_HTML)
}

function fromPlainText(text: string, subject: string, subjectKind: ActionLinkKind | null): ActionLink | null {
  const inviteEvident = INVITE_EVIDENCE.test(`${subject} ${text.slice(0, 2000)}`)
  const candidates: Scored[] = []
  for (const match of text.matchAll(/https?:\/\/[^\s<>"'）】]+/gi)) {
    const url = parseHttpUrl(match[0].replace(/[.,;:!?)\]}>。，；！？]+$/, ''))
    if (!url || EXCLUDED_URL.test(url.href) || SOCIAL_HOST.test(url.hostname)) continue

    const context = squash(text.slice(Math.max(0, match.index - 240), match.index))
    const signals = urlSignals(url)
    const contextKind = matchKind(KIND_WORDING, context)
    const kind = contextKind || signals.kind
    if (!kind) continue
    if (kind === 'invite' && !inviteEvident) continue
    if (!signals.kind && !CONTEXT_CTA.test(context)) continue

    let score = 0
    if (signals.kind === kind) score += 3
    else if (signals.kind) score += 1
    if (signals.opaque) score += 2
    if (contextKind === kind) score += 4
    if (CONTEXT_CTA.test(context)) score += 1
    if (subjectKind === kind) score += 3
    if (signals.homepage || signals.supportPage) score -= 4
    if (NEGATIVE_LABEL.test(context.slice(-60))) score -= 6

    candidates.push({ url, kind, score })
  }
  return pickBest(candidates, ACCEPT_TEXT)
}

/** 从邮件中找出最可能需要用户点击的验证 / 登录 / 重置密码 / 邀请链接 */
export function extractActionLink(
  html?: string | null,
  text?: string | null,
  subject?: string | null
): ActionLink | null {
  const subjectKind = matchKind(KIND_WORDING, subject || '')
  if (html) {
    const found = fromAnchors(html, subject || '', subjectKind)
    if (found) return found
  }
  return text ? fromPlainText(text, subject || '', subjectKind) : null
}

const INSIGHT_CACHE_LIMIT = 800
const insightCache = new Map<number, MailInsight>()

/** 列表每次渲染都会用到摘要与链接，按 emailId 缓存，避免反复解析整封 HTML */
export function getMailInsight(email: EmailItem): MailInsight {
  const cached = insightCache.get(email.emailId)
  if (cached) return cached

  const insight: MailInsight = {
    summary: stripHtmlSummary(email.content, email.text),
    link: email.type === 1 ? null : extractActionLink(email.content, email.text, email.subject),
  }
  if (insightCache.size >= INSIGHT_CACHE_LIMIT) {
    const oldest = insightCache.keys().next().value
    if (oldest !== undefined) insightCache.delete(oldest)
  }
  insightCache.set(email.emailId, insight)
  return insight
}
