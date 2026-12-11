import { describe, it, expect } from 'vitest';
import tempMailUtils from '../src/utils/temp-mail-utils';

describe('tempMailUtils', () => {
	it('generates readable and random prefixes respecting minLength and forbidden list', () => {
		const readable = tempMailUtils.generatePrefix({ style: 'readable', minLength: 10, forbidden: ['admin'] });
		expect(readable.length).toBeGreaterThanOrEqual(10);
		expect(readable).not.toContain('admin');

		const random = tempMailUtils.generatePrefix({ style: 'random', minLength: 12 });
		expect(random.length).toBeGreaterThanOrEqual(12);
		expect(/^[a-z0-9]+$/.test(random)).toBe(true);
	});

	it('normalizes TTL minutes and evaluates expiration accurately', () => {
		expect(tempMailUtils.normalizeTtlMinutes(0)).toBe(0);
		expect(tempMailUtils.normalizeTtlMinutes(5)).toBe(10);
		expect(tempMailUtils.normalizeTtlMinutes(60)).toBe(60);
		expect(tempMailUtils.normalizeTtlMinutes(999999)).toBe(43200);

		expect(tempMailUtils.calcExpireTime(0)).toBeNull();
		const future = tempMailUtils.calcExpireTime(60, '2026-12-10T00:00:00Z');
		expect(future).toBe('2026-12-10 01:00:00');
		expect(tempMailUtils.isExpired(future, '2026-12-10T00:30:00Z')).toBe(false);
		expect(tempMailUtils.isExpired(future, '2026-12-10T01:00:00Z')).toBe(true);
	});

	it('parses domain env from array or JSON string', () => {
		expect(tempMailUtils.parseEnvDomains(['a.com', 'b.com'])).toEqual(['a.com', 'b.com']);
		expect(tempMailUtils.parseEnvDomains('["example.com"]')).toEqual(['example.com']);
		expect(tempMailUtils.parseEnvDomains('invalid')).toEqual([]);
	});

	it('picks random items across the whole list', () => {
		const list = ['a.com', 'b.com', 'c.com'];
		const seen = new Set();
		for (let i = 0; i < 200; i++) seen.add(tempMailUtils.pickRandom(list));
		expect([...seen].sort()).toEqual(list);
		expect(tempMailUtils.pickRandom([])).toBeUndefined();
	});
});

describe('emailUtils.decodeEntities', () => {
	it('还原纯文本里的 HTML 转义字符，不换行空格按普通空格处理', async () => {
		const { default: emailUtils } = await import('../src/utils/email-utils');
		expect(emailUtils.decodeEntities('A&#160;&amp;&nbsp;B &#x4F60;&#22909;')).toBe('A & B 你好');
		expect(emailUtils.decodeEntities('keep &unknown; &#99999999;')).toBe('keep &unknown; &#99999999;');
		expect(emailUtils.formatText(emailUtils.decodeEntities('&#160; &#160;&#160; 你还有 30 天'))).toBe('你还有 30 天');
	});
});
