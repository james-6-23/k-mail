/**
 * 发件人品牌图标：按发件域名匹配知名公司的 Logo。
 * 只认域名、不认显示名，避免伪造的“ChatGPT”“PayPal”发件人借用官方图标。
 * 图标来自 simple-icons（CC0）与 @lobehub/icons（MIT，补充 OpenAI、Microsoft 等）。
 */
import {
  si1password,
  siAirbnb,
  siAlibabacloud,
  siAlipay,
  siAliexpress,
  siAnthropic,
  siApple,
  siAsana,
  siAtlassian,
  siAuth0,
  siBaidu,
  siBattledotnet,
  siBilibili,
  siBinance,
  siBitwarden,
  siBytedance,
  siCalendly,
  siClaude,
  siClickup,
  siCloudflare,
  siCoinbase,
  siCoursera,
  siCrunchyroll,
  siCursor,
  siDatadog,
  siDeepseek,
  siDigitalocean,
  siDiscord,
  siDocker,
  siDoordash,
  siDouban,
  siDropbox,
  siDuolingo,
  siEa,
  siEbay,
  siElevenlabs,
  siEpicgames,
  siEtsy,
  siEvernote,
  siExpedia,
  siFacebook,
  siFigma,
  siFirebase,
  siFlydotio,
  siFramer,
  siGhost,
  siGithub,
  siGitlab,
  siGodaddy,
  siGrab,
  siGrafana,
  siHetzner,
  siHuawei,
  siHubspot,
  siHuggingface,
  siIcloud,
  siIkea,
  siInstagram,
  siIntercom,
  siJetbrains,
  siKaggle,
  siKimi,
  siKofi,
  siLeetcode,
  siLine,
  siLinear,
  siMailchimp,
  siMailgun,
  siMedium,
  siMeta,
  siMinimax,
  siMistralai,
  siNamecheap,
  siNetflix,
  siNetlify,
  siNotion,
  siNpm,
  siNvidia,
  siOkta,
  siOllama,
  siOpenrouter,
  siPatreon,
  siPaypal,
  siPerplexity,
  siPinterest,
  siPlaystation,
  siPoe,
  siPorkbun,
  siPostman,
  siProtonmail,
  siQuora,
  siRailway,
  siReddit,
  siRender,
  siReplicate,
  siReplit,
  siResend,
  siRevolut,
  siRiotgames,
  siRoblox,
  siSamsung,
  siSentry,
  siShopify,
  siSignal,
  siSinaweibo,
  siSnapchat,
  siSony,
  siSoundcloud,
  siSpotify,
  siStackoverflow,
  siSteam,
  siStripe,
  siSubstack,
  siSuno,
  siSupabase,
  siTailscale,
  siTelegram,
  siTesla,
  siTiktok,
  siTodoist,
  siTrello,
  siTwitch,
  siTypeform,
  siUber,
  siUbisoft,
  siUdemy,
  siUnity,
  siVercel,
  siVimeo,
  siWechat,
  siWeightsandbiases,
  siWhatsapp,
  siWise,
  siWordpress,
  siX,
  siXiaohongshu,
  siXiaomi,
  siYoutube,
  siZendesk,
  siZhihu,
  siZoho,
  siZoom,
} from 'simple-icons'
import openaiSvg from '@lobehub/icons-static-svg/icons/openai.svg?raw'
import microsoftSvg from '@lobehub/icons-static-svg/icons/microsoft-color.svg?raw'
import awsSvg from '@lobehub/icons-static-svg/icons/aws-color.svg?raw'
import googleSvg from '@lobehub/icons-static-svg/icons/google-color.svg?raw'
import geminiSvg from '@lobehub/icons-static-svg/icons/gemini-color.svg?raw'
import xaiSvg from '@lobehub/icons-static-svg/icons/xai.svg?raw'
import groqSvg from '@lobehub/icons-static-svg/icons/groq.svg?raw'
import cohereSvg from '@lobehub/icons-static-svg/icons/cohere.svg?raw'
import zhipuSvg from '@lobehub/icons-static-svg/icons/zhipu-color.svg?raw'
import doubaoSvg from '@lobehub/icons-static-svg/icons/doubao-color.svg?raw'
import qwenSvg from '@lobehub/icons-static-svg/icons/qwen-color.svg?raw'
import siliconcloudSvg from '@lobehub/icons-static-svg/icons/siliconcloud-color.svg?raw'

export type BrandIcon =
  /** 单色路径：按品牌色上色 */
  | { kind: 'path'; title: string; hex: string; path: string }
  /** 完整 SVG：自带配色（或用 currentColor 跟随文字色） */
  | { kind: 'svg'; title: string; viewBox: string; body: string; fill?: string; fillRule?: 'evenodd' | 'nonzero' }

interface SimpleIcon {
  title: string
  hex: string
  path: string
}

function fromSimple(icon: SimpleIcon): BrandIcon {
  return { kind: 'path', title: icon.title, hex: `#${icon.hex}`, path: icon.path }
}

/** 取出 SVG 的 viewBox 与内部图形，去掉 <title> 与固定尺寸 */
function fromSvg(title: string, raw: string): BrandIcon {
  const root = /<svg[^>]*>/.exec(raw)?.[0] || ''
  const viewBox = /viewBox="([^"]+)"/.exec(root)?.[1] || '0 0 24 24'
  const fill = /\sfill="([^"]+)"/.exec(root)?.[1]
  const fillRule = /fill-rule="(evenodd|nonzero)"/.exec(root)?.[1] as 'evenodd' | 'nonzero' | undefined
  const body = raw
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/<title>[\s\S]*?<\/title>/, '')
  return { kind: 'svg', title, viewBox, body, fill, fillRule }
}

/** [图标, 发件域名]：域名按后缀匹配，mail.github.com 也会命中 github.com */
const BRANDS: Array<[BrandIcon, string[]]> = [
  // AI
  [fromSvg('OpenAI', openaiSvg), ['openai.com', 'chatgpt.com', 'sora.com']],
  [fromSimple(siAnthropic), ['anthropic.com']],
  [fromSimple(siClaude), ['claude.ai', 'claude.com']],
  [fromSvg('Google', googleSvg), ['google.com', 'googlemail.com']],
  [fromSvg('Gemini', geminiSvg), ['gemini.google.com', 'gemini.google']],
  [fromSimple(siMistralai), ['mistral.ai']],
  [fromSimple(siPerplexity), ['perplexity.ai']],
  [fromSimple(siDeepseek), ['deepseek.com']],
  [fromSimple(siOpenrouter), ['openrouter.ai']],
  [fromSimple(siHuggingface), ['huggingface.co']],
  [fromSimple(siWeightsandbiases), ['wandb.ai', 'wandb.com']],
  [fromSimple(siCursor), ['cursor.com', 'cursor.sh', 'anysphere.inc']],
  [fromSimple(siOllama), ['ollama.com']],
  [fromSimple(siReplicate), ['replicate.com']],
  [fromSimple(siPoe), ['poe.com']],
  [fromSimple(siElevenlabs), ['elevenlabs.io']],
  [fromSimple(siSuno), ['suno.com', 'suno.ai']],
  [fromSimple(siKimi), ['kimi.com', 'moonshot.cn', 'moonshot.ai']],
  [fromSimple(siMinimax), ['minimax.io', 'minimaxi.com']],
  [fromSvg('xAI', xaiSvg), ['x.ai']],
  [fromSvg('Groq', groqSvg), ['groq.com']],
  [fromSvg('Cohere', cohereSvg), ['cohere.com', 'cohere.ai']],
  [fromSvg('智谱', zhipuSvg), ['zhipuai.cn', 'bigmodel.cn', 'z.ai']],
  [fromSvg('豆包', doubaoSvg), ['doubao.com', 'volcengine.com']],
  [fromSvg('通义千问', qwenSvg), ['qwen.ai', 'tongyi.aliyun.com']],
  [fromSvg('SiliconFlow', siliconcloudSvg), ['siliconflow.cn', 'siliconflow.com']],

  // 科技公司与开发者服务
  [fromSvg('Microsoft', microsoftSvg), ['microsoft.com', 'microsoftonline.com', 'live.com', 'outlook.com', 'office.com', 'office365.com', 'xbox.com', 'skype.com', 'bing.com']],
  [fromSvg('AWS', awsSvg), ['aws.amazon.com', 'amazonaws.com', 'aws.com']],
  [fromSimple(siApple), ['apple.com', 'apple.com.cn', 'appleid.com']],
  [fromSimple(siIcloud), ['icloud.com']],
  [fromSimple(siMeta), ['meta.com', 'metamail.com', 'atmeta.com']],
  [fromSimple(siFacebook), ['facebook.com', 'facebookmail.com', 'fb.com']],
  [fromSimple(siInstagram), ['instagram.com']],
  [fromSimple(siWhatsapp), ['whatsapp.com']],
  [fromSimple(siGithub), ['github.com', 'githubapp.com']],
  [fromSimple(siGitlab), ['gitlab.com']],
  [fromSimple(siVercel), ['vercel.com']],
  [fromSimple(siNetlify), ['netlify.com', 'netlify.app']],
  [fromSimple(siCloudflare), ['cloudflare.com']],
  [fromSimple(siSupabase), ['supabase.com', 'supabase.io']],
  [fromSimple(siFirebase), ['firebase.com', 'firebaseapp.com']],
  [fromSimple(siRender), ['render.com']],
  [fromSimple(siRailway), ['railway.app', 'railway.com']],
  [fromSimple(siFlydotio), ['fly.io']],
  [fromSimple(siDigitalocean), ['digitalocean.com']],
  [fromSimple(siHetzner), ['hetzner.com', 'hetzner.de']],
  [fromSimple(siDocker), ['docker.com']],
  [fromSimple(siNpm), ['npmjs.com']],
  [fromSimple(siJetbrains), ['jetbrains.com']],
  [fromSimple(siPostman), ['postman.com', 'getpostman.com']],
  [fromSimple(siSentry), ['sentry.io']],
  [fromSimple(siDatadog), ['datadoghq.com']],
  [fromSimple(siGrafana), ['grafana.com']],
  [fromSimple(siReplit), ['replit.com']],
  [fromSimple(siStackoverflow), ['stackoverflow.com', 'stackexchange.com']],
  [fromSimple(siLeetcode), ['leetcode.com', 'leetcode.cn']],
  [fromSimple(siKaggle), ['kaggle.com']],
  [fromSimple(siTailscale), ['tailscale.com']],
  [fromSimple(siAuth0), ['auth0.com']],
  [fromSimple(siOkta), ['okta.com']],
  [fromSimple(si1password), ['1password.com']],
  [fromSimple(siBitwarden), ['bitwarden.com']],
  [fromSimple(siNvidia), ['nvidia.com']],
  [fromSimple(siSamsung), ['samsung.com']],
  [fromSimple(siSony), ['sony.com']],
  [fromSimple(siTesla), ['tesla.com']],
  [fromSimple(siHuawei), ['huawei.com', 'huaweicloud.com']],
  [fromSimple(siXiaomi), ['xiaomi.com', 'mi.com']],
  [fromSimple(siAlibabacloud), ['aliyun.com', 'alibabacloud.com']],
  [fromSimple(siBytedance), ['bytedance.com']],

  // 协作与办公
  [fromSimple(siNotion), ['notion.so', 'notion.com', 'makenotion.com']],
  [fromSimple(siLinear), ['linear.app']],
  [fromSimple(siFigma), ['figma.com']],
  [fromSimple(siFramer), ['framer.com']],
  [fromSimple(siAtlassian), ['atlassian.com', 'atlassian.net']],
  [fromSimple(siTrello), ['trello.com']],
  [fromSimple(siAsana), ['asana.com']],
  [fromSimple(siClickup), ['clickup.com']],
  [fromSimple(siTodoist), ['todoist.com']],
  [fromSimple(siEvernote), ['evernote.com']],
  [fromSimple(siDropbox), ['dropbox.com', 'dropboxmail.com']],
  [fromSimple(siZoom), ['zoom.us', 'zoom.com']],
  [fromSimple(siCalendly), ['calendly.com']],
  [fromSimple(siTypeform), ['typeform.com']],
  [fromSimple(siZoho), ['zoho.com', 'zoho.com.cn']],
  [fromSimple(siProtonmail), ['proton.me', 'protonmail.com']],
  [fromSimple(siHubspot), ['hubspot.com', 'hubspotemail.net']],
  [fromSimple(siMailchimp), ['mailchimp.com', 'mcsv.net']],
  [fromSimple(siIntercom), ['intercom.io', 'intercom-mail.com']],
  [fromSimple(siZendesk), ['zendesk.com']],
  [fromSimple(siResend), ['resend.com', 'resend.dev']],
  [fromSimple(siMailgun), ['mailgun.com', 'mailgun.org']],
  [fromSimple(siWordpress), ['wordpress.com']],
  [fromSimple(siGhost), ['ghost.org', 'ghost.io']],
  [fromSimple(siMedium), ['medium.com']],
  [fromSimple(siSubstack), ['substack.com']],
  [fromSimple(siPatreon), ['patreon.com']],
  [fromSimple(siKofi), ['ko-fi.com']],

  // 社交与通讯
  [fromSimple(siX), ['x.com', 'twitter.com']],
  [fromSimple(siDiscord), ['discord.com', 'discordapp.com']],
  [fromSimple(siTelegram), ['telegram.org']],
  [fromSimple(siSignal), ['signal.org']],
  [fromSimple(siReddit), ['reddit.com', 'redditmail.com']],
  [fromSimple(siTiktok), ['tiktok.com']],
  [fromSimple(siSnapchat), ['snapchat.com']],
  [fromSimple(siPinterest), ['pinterest.com']],
  [fromSimple(siQuora), ['quora.com']],
  [fromSimple(siLine), ['line.me']],
  [fromSimple(siYoutube), ['youtube.com']],
  [fromSimple(siTwitch), ['twitch.tv']],
  [fromSimple(siVimeo), ['vimeo.com']],
  [fromSimple(siSoundcloud), ['soundcloud.com']],
  [fromSimple(siWechat), ['wechat.com', 'weixin.qq.com']],
  [fromSimple(siSinaweibo), ['weibo.com', 'weibo.cn']],
  [fromSimple(siZhihu), ['zhihu.com']],
  [fromSimple(siDouban), ['douban.com']],
  [fromSimple(siXiaohongshu), ['xiaohongshu.com', 'xhs.cn']],
  [fromSimple(siBilibili), ['bilibili.com']],
  [fromSimple(siBaidu), ['baidu.com']],

  // 娱乐与游戏
  [fromSimple(siNetflix), ['netflix.com']],
  [fromSimple(siSpotify), ['spotify.com']],
  [fromSimple(siCrunchyroll), ['crunchyroll.com']],
  [fromSimple(siSteam), ['steampowered.com', 'steamcommunity.com']],
  [fromSimple(siEpicgames), ['epicgames.com']],
  [fromSimple(siPlaystation), ['playstation.com']],
  [fromSimple(siEa), ['ea.com']],
  [fromSimple(siUbisoft), ['ubisoft.com']],
  [fromSimple(siRiotgames), ['riotgames.com']],
  [fromSimple(siBattledotnet), ['battle.net', 'blizzard.com']],
  [fromSimple(siRoblox), ['roblox.com']],
  [fromSimple(siUnity), ['unity.com', 'unity3d.com']],
  [fromSimple(siDuolingo), ['duolingo.com']],
  [fromSimple(siCoursera), ['coursera.org']],
  [fromSimple(siUdemy), ['udemy.com']],

  // 支付、购物与出行
  [fromSimple(siPaypal), ['paypal.com', 'paypal.cn']],
  [fromSimple(siStripe), ['stripe.com']],
  [fromSimple(siAlipay), ['alipay.com']],
  [fromSimple(siWise), ['wise.com', 'transferwise.com']],
  [fromSimple(siRevolut), ['revolut.com']],
  [fromSimple(siBinance), ['binance.com']],
  [fromSimple(siCoinbase), ['coinbase.com']],
  [fromSimple(siShopify), ['shopify.com']],
  [fromSimple(siEbay), ['ebay.com']],
  [fromSimple(siEtsy), ['etsy.com']],
  [fromSimple(siAliexpress), ['aliexpress.com']],
  [fromSimple(siIkea), ['ikea.com']],
  [fromSimple(siAirbnb), ['airbnb.com']],
  [fromSimple(siUber), ['uber.com']],
  [fromSimple(siDoordash), ['doordash.com']],
  [fromSimple(siGrab), ['grab.com']],
  [fromSimple(siExpedia), ['expedia.com']],
  [fromSimple(siNamecheap), ['namecheap.com']],
  [fromSimple(siGodaddy), ['godaddy.com']],
  [fromSimple(siPorkbun), ['porkbun.com']],
]

const BY_DOMAIN = new Map<string, BrandIcon>()
for (const [icon, domains] of BRANDS) {
  for (const domain of domains) BY_DOMAIN.set(domain, icon)
}

const cache = new Map<string, BrandIcon | null>()

/** 按发件地址找品牌图标：从完整域名逐级去掉子域名匹配，如 email.meta.com → meta.com */
export function getBrandIcon(address?: string | null): BrandIcon | null {
  const at = (address || '').lastIndexOf('@')
  const domain = (at >= 0 ? address!.slice(at + 1) : address || '').trim().toLowerCase().replace(/>$/, '')
  if (!domain) return null
  const cached = cache.get(domain)
  if (cached !== undefined) return cached

  let found: BrandIcon | null = null
  const labels = domain.split('.')
  for (let i = 0; i < labels.length - 1 && !found; i++) {
    found = BY_DOMAIN.get(labels.slice(i).join('.')) ?? null
  }
  cache.set(domain, found)
  return found
}

/** 品牌色的相对亮度（0 黑 ~ 1 白），用来决定深色 / 浅色界面里怎么上色 */
export function brandLuminance(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16)
  const channel = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}
