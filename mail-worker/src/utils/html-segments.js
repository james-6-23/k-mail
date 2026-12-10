import { parseHTML } from 'linkedom';

/*
 * 把 HTML 邮件切成可翻译的段落。前端 mail-web/src/lib/html-segments.ts 用同样的规则在渲染后的 DOM 上
 * 重新切分，按 src 字符串配对后替换成译文，两边规则改动时要同步。
 *
 * 一个段落 = 块级元素里一串相邻的行内节点。段内的行内元素换成编号占位符：
 *   有文字的元素 → <n>…</n>，没有文字或不翻译的元素 → <n/>（原样保留）
 * 文字里的 & < > 转义，占位符才不会和正文混淆。
 */

const BLOCK_TAGS = new Set([
	'address', 'article', 'aside', 'blockquote', 'body', 'caption', 'center', 'dd', 'details', 'dialog', 'div',
	'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header',
	'hr', 'html', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'tbody', 'td', 'tfoot',
	'th', 'thead', 'tr', 'ul'
]);
const BLOCK_SELECTOR = [...BLOCK_TAGS].join(',');
// 看不见的内容：跳过，但不打断段落
const IGNORE_TAGS = new Set(['script', 'style', 'noscript', 'template', 'head', 'title', 'meta', 'link', 'base', 'iframe', 'object', 'embed']);
// 原样保留、不翻译的行内元素
const KEEP_TAGS = new Set(['code', 'kbd', 'samp', 'var', 'svg', 'math']);
// 前端渲染前会被 DOMPurify 去掉标签、保留内容的元素，这里也只看内容
const TRANSPARENT_TAGS = new Set(['form']);

const tagOf = node => String(node.localName || node.nodeName || '').toLowerCase();
const isTransparent = tag => TRANSPARENT_TAGS.has(tag) || tag.includes(':') || tag.includes('-');
const noTranslate = el => el.getAttribute?.('translate') === 'no' || /\bnotranslate\b/.test(el.getAttribute?.('class') || '');
const hasBlock = el => !!el.querySelector?.(BLOCK_SELECTOR);
const escapeText = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function unescapeText(text) {
	return text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

export function collectRuns(root) {
	const runs = [];
	const visit = parent => {
		let run = [];
		const flush = () => {
			if (run.length) runs.push(run);
			run = [];
		};
		const walk = nodes => {
			for (const node of Array.from(nodes)) {
				if (node.nodeType === 3) {
					run.push(node);
					continue;
				}
				if (node.nodeType !== 1) continue;
				const tag = tagOf(node);
				if (IGNORE_TAGS.has(tag)) continue;
				if (isTransparent(tag)) {
					walk(node.childNodes);
					continue;
				}
				if (BLOCK_TAGS.has(tag) || hasBlock(node)) {
					flush();
					if (tag !== 'pre' && !noTranslate(node)) visit(node);
					continue;
				}
				run.push(node);
			}
		};
		walk(parent.childNodes);
		flush();
	};
	visit(root);
	return runs;
}

/** 返回 { src, elements }；elements[n] 是占位符 n 对应的元素 */
export function serializeRun(run) {
	const elements = [null];
	const ser = node => {
		if (node.nodeType === 3) return escapeText(String(node.nodeValue || '').replace(/\s+/g, ' '));
		if (node.nodeType !== 1) return '';
		const tag = tagOf(node);
		if (IGNORE_TAGS.has(tag)) return '';
		if (isTransparent(tag)) return Array.from(node.childNodes).map(ser).join('');
		const index = elements.push(node) - 1;
		if (KEEP_TAGS.has(tag) || noTranslate(node) || !String(node.textContent || '').trim()) return `<${index}/>`;
		return `<${index}>${Array.from(node.childNodes).map(ser).join('')}</${index}>`;
	};
	return { src: run.map(ser).join('').trim(), elements };
}

const PLACEHOLDER_RE = /<(\/?)(\d+)(\/?)>/g;

/** 去掉占位符后的纯文字 */
export function plainOf(src) {
	return unescapeText(src.replace(PLACEHOLDER_RE, ''));
}

/** 值得翻译：去掉链接和邮箱后还有字母 */
export function isTranslatable(src) {
	const text = plainOf(src).replace(/https?:\/\/\S+/g, ' ').replace(/\S+@\S+/g, ' ');
	return /\p{L}/u.test(text);
}

/** 占位符结构签名：同样的占位符各出现一次、成对的正确嵌套，才视为结构一致 */
export function placeholderSignature(text) {
	const tokens = [];
	const stack = [];
	for (const [, close, index, self] of text.matchAll(PLACEHOLDER_RE)) {
		if (self) {
			tokens.push(`s${index}`);
		} else if (close) {
			if (stack.pop() !== index) return null;
			tokens.push(`c${index}`);
		} else {
			stack.push(index);
			tokens.push(`o${index}`);
		}
	}
	if (stack.length) return null;
	return tokens.sort().join(',');
}

export function sameStructure(src, dst) {
	const a = placeholderSignature(src);
	return a !== null && a === placeholderSignature(dst);
}

/** 从邮件 HTML 中按顺序提取去重后的段落，累计超过 maxChars 后的部分不再提取 */
export function extractSegments(html, maxChars) {
	if (!html) return { segments: [], truncated: false };
	const wrapped = /<body[\s>]/i.test(html) ? html : `<!DOCTYPE html><html><body>${html}</body></html>`;
	const { document } = parseHTML(wrapped);
	const root = document.body || document.documentElement;
	if (!root) return { segments: [], truncated: false };

	const seen = new Set();
	const segments = [];
	let total = 0;
	let truncated = false;
	for (const run of collectRuns(root)) {
		const { src } = serializeRun(run);
		if (!src || seen.has(src) || !isTranslatable(src)) continue;
		if (total + src.length > maxChars) {
			truncated = true;
			break;
		}
		seen.add(src);
		segments.push(src);
		total += src.length;
	}
	return { segments, truncated };
}

/** 按总长和条数分批 */
export function batchSegments(segments, maxChars, maxCount) {
	const batches = [];
	let current = [];
	let size = 0;
	for (const src of segments) {
		if (current.length && (size + src.length > maxChars || current.length >= maxCount)) {
			batches.push(current);
			current = [];
			size = 0;
		}
		current.push(src);
		size += src.length;
	}
	if (current.length) batches.push(current);
	return batches;
}

/** 解析模型返回的 JSON 数组；长度不符或格式不对返回 null */
export function parseJsonArray(content, length) {
	const text = String(content ?? '');
	const start = text.indexOf('[');
	const end = text.lastIndexOf(']');
	if (start === -1 || end <= start) return null;
	try {
		const arr = JSON.parse(text.slice(start, end + 1));
		if (!Array.isArray(arr) || arr.length !== length || !arr.every(item => typeof item === 'string')) return null;
		return arr;
	} catch {
		return null;
	}
}
