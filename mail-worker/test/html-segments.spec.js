import { describe, it, expect } from 'vitest';
import {
	batchSegments,
	extractSegments,
	parseJsonArray,
	placeholderSignature,
	sameStructure
} from '../src/utils/html-segments';

const segs = html => extractSegments(html, 100000).segments;

describe('extractSegments', () => {
	it('块级元素各成一段，行内标签换成占位符', () => {
		expect(segs('<p>Hello <b>world</b></p><p>Click <a href="https://x.com">here</a> to verify.</p>')).toEqual([
			'Hello <1>world</1>',
			'Click <1>here</1> to verify.',
		]);
	});

	it('表格单元格、列表项分别切开', () => {
		expect(segs('<table><tr><td>Order</td><td>Shipped today</td></tr></table><ul><li>First item</li><li>Second</li></ul>')).toEqual([
			'Order', 'Shipped today', 'First item', 'Second',
		]);
	});

	it('块级元素里混排的文字按块级子元素分段', () => {
		expect(segs('<div>Intro text<p>Inner paragraph</p>Outro <i>text</i></div>')).toEqual([
			'Intro text', 'Inner paragraph', 'Outro <1>text</1>',
		]);
	});

	it('行内元素里包着块级元素时当作容器处理', () => {
		expect(segs('<a href="#"><div>Open the app</div></a>')).toEqual(['Open the app']);
	});

	it('换行、图片、代码和 translate="no" 原样保留为自闭合占位符', () => {
		expect(segs('<p>Line one<br>Line two <img src="x.png"> use <code>npm i</code> and <span translate="no">ACME</span> now</p>')).toEqual([
			'Line one<1/>Line two <2/> use <3/> and <4/> now',
		]);
	});

	it('跳过脚本、样式、pre、纯数字和纯链接，并去重', () => {
		expect(segs(`<style>p{color:red}</style><p>Same text</p><p>Same text</p>
			<pre>keep this code</pre><p>123 456</p><p>https://example.com/a</p><div class="notranslate">Brand</div>`)).toEqual(['Same text']);
	});

	it('转义尖括号，占位符不会和正文混淆', () => {
		expect(segs('<p>If a &lt; b &amp; c</p>')).toEqual(['If a &lt; b &amp; c']);
	});

	it('Outlook 的 o:p 等带冒号的标签只看内容', () => {
		expect(segs('<p>Hello<o:p> there</o:p></p>')).toEqual(['Hello there']);
	});

	it('超出总长的段落不再提取', () => {
		const { segments, truncated } = extractSegments('<p>aaaa aaaa</p><p>bbbb bbbb</p><p>cc</p><p>d</p>', 19);
		expect(segments).toEqual(['aaaa aaaa', 'bbbb bbbb']);
		expect(truncated).toBe(true);
	});

	it('完整 HTML 文档只取 body', () => {
		expect(segs('<!DOCTYPE html><html><head><title>Title</title></head><body><p>Body text</p></body></html>')).toEqual(['Body text']);
	});
});

describe('占位符校验', () => {
	it('结构一致才通过', () => {
		expect(sameStructure('Click <1>here</1> now<2/>', '点击<1>这里</1><2/>')).toBe(true);
		expect(sameStructure('Click <1>here</1>', '点击这里')).toBe(false);
		expect(sameStructure('<1>a</1><2>b</2>', '<2>乙</2><1>甲</1>')).toBe(true);
		expect(sameStructure('<1><2>a</2></1>', '<1><2>a</1></2>')).toBe(false);
		expect(sameStructure('<1/>', '<1/><1/>')).toBe(false);
		expect(placeholderSignature('<1>open')).toBeNull();
	});
});

describe('批量与解析', () => {
	it('按总长和条数分批', () => {
		expect(batchSegments(['aaaa', 'bbbb', 'cc', 'd'], 8, 3)).toEqual([['aaaa', 'bbbb'], ['cc', 'd']]);
		expect(batchSegments(['a', 'b', 'c'], 100, 2)).toEqual([['a', 'b'], ['c']]);
	});

	it('解析 JSON 数组，容忍前后多余文字，长度不符返回 null', () => {
		expect(parseJsonArray('Here:\n["甲","乙"]\nDone', 2)).toEqual(['甲', '乙']);
		expect(parseJsonArray('["甲"]', 2)).toBeNull();
		expect(parseJsonArray('not json', 1)).toBeNull();
		expect(parseJsonArray('[1, 2]', 2)).toBeNull();
	});
});
