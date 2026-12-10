import { describe, it, expect } from 'vitest';
import { extractVerificationCode, htmlToStructuredText } from '../src/utils/code-extractor';

const code = (subject, text, html = '') => extractVerificationCode({ subject, text, html });

describe('extractVerificationCode: 命中', () => {
	it.each([
		['登录提醒', '您的登录验证码为：492817，5分钟内有效。', '492817'],
		['注册验证', '本次注册验证码 605128，请勿泄露。', '605128'],
		['【示例】驗證碼', '您的驗證碼是 7741，請於 10 分鐘內輸入。', '7741'],
		['安全提醒', '１２３４５６ 是您的验证码，请勿告知他人。', '123456'],
		['Verify your email', 'Your verification code is 839201.', '839201'],
		['Sign in', '741290 is your security code for GitHub.', '741290'],
		['OTP', 'Use passcode 482-910 to continue.', '482910'],
		['Your code', 'Your one-time code: 123 456', '123456'],
		['Google', 'G-481516 is your Google verification code.', '481516'],
		['Confirm', 'Your confirmation code is X7K-9QP', 'X7K9QP'],
		['[TikTok] 583920 is your verification code', '', '583920'],
		['認証コードのお知らせ', '認証コード: 204817\nこのコードは10分間有効です。', '204817'],
		['인증번호 안내', '인증번호는 [392017] 입니다.', '392017'],
		['Tu código', 'Tu código de verificación es 558201', '558201'],
		['Votre code', 'Votre code de vérification : 771204', '771204'],
		['Bestätigung', 'Ihr Bestätigungscode lautet 660913.', '660913'],
		['Код', 'Ваш код подтверждения: 118834', '118834']
	])('%s / %s', (subject, text, expected) => {
		expect(code(subject, text)).toBe(expected);
	});

	it('验证码独占一行、与提示语相隔较远', () => {
		expect(code(
			'Please verify your email address for your account',
			'Thank you for signing up. To ensure the security of your account, enter this code to verify your email address:\n\n261952\n\nThis code expires in 15 minutes.'
		)).toBe('261952');
	});

	it('仅主题说明是验证码，正文只有孤立数字', () => {
		expect(code(
			'[GitHub] Your sign-in verification code',
			'Hi there,\n\n482913\n\nThis is valid for 10 minutes. If this was not you, ignore this email.'
		)).toBe('482913');
	});

	it('字母数字混合码', () => {
		expect(code(
			'Your Steam account: access from new computer',
			'Here is the Steam Guard code you need to login to account demo:\n\nK7M2Q\n\nThis email was generated because of a login attempt.'
		)).toBe('K7M2Q');
	});

	it('HTML：每位数字各占一个 span / 单元格', () => {
		const spans = '<p>Your verification code is:</p><div style="letter-spacing:6px"><b>2</b><b>6</b><b>1</b><b>9</b><b>5</b><b>2</b></div><p>Expires in 10 minutes.</p>';
		expect(code('Verify', '', spans)).toBe('261952');

		const cells = '<p>Enter this code to continue</p><table><tr><td>4</td><td>8</td><td>0</td><td>3</td><td>1</td><td>7</td></tr></table>';
		expect(code('Sign in', '', cells)).toBe('480317');
	});

	it('HTML：标签与数值分在两个单元格', () => {
		const html = '<table><tr><td>Verification code</td><td><strong>905512</strong></td></tr><tr><td>Order</td><td>#4471820</td></tr></table>';
		expect(code('Your order', '', html)).toBe('905512');
	});

	it('多个数字并存时取上下文最贴近的', () => {
		expect(code(
			'Security alert',
			'Your verification code is 337190. If you did not request it, call us on 800555 quoting ticket 4471820.'
		)).toBe('337190');
	});

	it('紧跟强关键词的四位数即使像年份也接受', () => {
		expect(code('验证码', '【示例】验证码：2024，请在10分钟内输入。')).toBe('2024');
	});

	it('验证码后面紧跟汉字不误判为单位', () => {
		expect(code('验证', '验证码 660012 分享给他人可能导致账号被盗。')).toBe('660012');
	});

	it('关键词附近有 ID / phone 等词不影响', () => {
		expect(code('Apple', 'Your Apple ID verification code is 715544.')).toBe('715544');
	});
});

describe('extractVerificationCode: 不误报', () => {
	it.each([
		['Welcome 2026', 'Copyright 2026 Example Corp.'],
		['Security code', 'Please click VERIFY to confirm.'],
		['Magic access', 'Enter A9K3B2 on the login screen.'],
		['Spring sale', 'Use code SAVE20 at checkout for 20% off. Offer ends 2026-03-31.'],
		['Your receipt', 'Order #483921 has shipped. Total: $1299.00. Zip code 94107.'],
		['订单通知', '您的订单号：20240518 已发货，客服电话 400-820-8820。'],
		['Verify your email', 'Please verify your email. Our service is trusted by 50000 users since 2019.'],
		['验证码说明', '验证码有效期为 3600 秒，请尽快完成验证。'],
		['Reset your password', 'Click the link to reset: https://example.com/reset?code=884213&uid=4412'],
		['Welcome', 'Your account number 88213344 is ready. Contact support@example1234.com']
	])('%s / %s', (subject, text) => {
		expect(code(subject, text)).toBe('');
	});
});

describe('htmlToStructuredText', () => {
	it('块级元素与单元格分行，行内数字拼接', () => {
		const text = htmlToStructuredText('<div>Code</div><span>12</span><span>34</span><style>.a{}</style>');
		expect(text.replace(/\s+/g, ' ').trim()).toBe('Code 1234');
	});
});
