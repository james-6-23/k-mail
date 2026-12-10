import { describe, it, expect, vi } from 'vitest';
import aiService from '../src/service/ai-service';
import tempMailUtils from '../src/utils/temp-mail-utils';
import { settingConst } from '../src/const/entity-const';

describe('aiService verification code extraction', () => {
	it('extracts Chinese verification code via regex without invoking AI', async () => {
		const run = vi.fn();
		const code = await aiService.extractCode(
			{ env: { ai: { run } } },
			{ subject: '登录提醒', text: '您的登录验证码为：492817，5分钟内有效。', html: '' },
			{ aiCode: settingConst.aiCode.OPEN }
		);
		expect(code).toBe('492817');
		expect(run).not.toHaveBeenCalled();
	});

	it('extracts English OTP and hyphenated codes', () => {
		expect(aiService.extractCodeByRegex('Verify your email', 'Your verification code is 839201.')).toBe('839201');
		expect(aiService.extractCodeByRegex('Sign in', '741290 is your security code for GitHub.')).toBe('741290');
		expect(aiService.extractCodeByRegex('OTP', 'Use passcode 482-910 to continue.')).toBe('482910');
	});

	it('does not treat years or plain English stop words as codes', () => {
		expect(aiService.extractCodeByRegex('Welcome 2026', 'Copyright 2026 Example Corp.')).toBe('');
		expect(aiService.extractCodeByRegex('Security code', 'Please click VERIFY to confirm.')).toBe('');
	});

	it('falls back to Workers AI and parses markdown-wrapped JSON safely', async () => {
		const run = vi.fn().mockResolvedValue({
			response: '```json\n{"code":"A9K3B2"}\n```'
		});
		const code = await aiService.extractCode(
			{ env: { ai: { run } } },
			{ subject: 'Magic access', text: 'Enter A9K3B2 on the login screen.', html: '', from: { address: 'noreply@app.io' } },
			{ aiCode: settingConst.aiCode.OPEN, aiCodeFilter: '' }
		);
		expect(run).toHaveBeenCalledTimes(1);
		expect(code).toBe('A9K3B2');
	});

	it('works with regex even when AI setting is closed', async () => {
		const code = await aiService.extractCode(
			{ env: {} },
			{ subject: '注册验证', text: '本次注册验证码 605128，请勿泄露。', html: '' },
			{ aiCode: settingConst.aiCode.CLOSE }
		);
		expect(code).toBe('605128');
	});
});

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
