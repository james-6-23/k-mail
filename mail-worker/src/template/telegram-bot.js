import emailUtils from '../utils/email-utils';

/*
 * 个人 Telegram 推送机器人的文案与消息排版（HTML parse_mode）。
 * 语言按用户 Telegram 客户端的 language_code 选择，只分中文和英文。
 */

export const MODES = ['all', 'code', 'paused'];

const PREVIEW_LIMIT = 700;
const SUBJECT_LIMIT = 200;
const BUTTON_SUBJECT_LIMIT = 24;

const TEXT = {
	zh: {
		modeName: { all: '📨 全部新邮件', code: '🔑 仅验证码', paused: '⏸ 暂停推送' },
		modeShort: { all: '全部', code: '仅验证码', paused: '暂停' },
		noSubject: '（无主题）',
		viewFull: '📄 查看全文',
		copyCode: code => `📋 复制 ${code}`,
		onlyCodes: '🔑 只推验证码',
		pushAll: '📨 推送全部',
		pause: '⏸ 暂停推送',
		resume: '▶️ 恢复推送',
		latest: '📥 最近邮件',
		refresh: '🔄 刷新',
		unbind: '🔓 解绑',
		unbindYes: '确认解绑',
		cancel: '取消',
		openSite: site => `🔗 打开 ${site}`,
		help: site => `🤖 <b>${escapeHtml(site)} 邮件推送</b>

/status — 查看绑定和推送设置
/mode — 选择推送哪些邮件
/latest — 最近 5 封邮件
/stop — 解除绑定
/help — 显示这条帮助

收到验证码时，点消息下方的按钮就能复制。`,
		notBound: site => `👋 你好！我是 <b>${escapeHtml(site)}</b> 的邮件推送机器人。

还没有绑定账号：请在网站的「设置 → Telegram 推送」里点击「绑定」，跳回这里后点 Start 即可。`,
		bound: (site, email) => `✅ <b>绑定成功</b>
${escapeHtml(site)} 账号 <code>${escapeHtml(email)}</code> 的新邮件会推送到这里。

可以在下面选择推送内容，之后随时发送 /status 查看设置。`,
		linkExpired: '⚠️ 绑定链接已失效，请回到网站重新点击「绑定」。',
		createIntro: `🤖 <b>创建你自己的邮件机器人</b>

点下面的「创建我的机器人」，在弹出的窗口里确认名字和用户名就行。建好后你的邮件由它推送，名字和介绍都能在网站上改。`,
		createButton: '🤖 创建我的机器人',
		created: (name, username) => `✅ 已创建 <b>${escapeHtml(name)}</b>（@${escapeHtml(username)}）`,
		createdNext: '最后一步：点下面的按钮打开你的新机器人，点 Start 开始接收邮件。',
		openNewBot: '▶️ 开始接收邮件',
		createExpired: '⚠️ 创建链接已失效，请回到网站重新点「一键创建」。',
		createFailed: msg => `⚠️ 没能接入新机器人：${escapeHtml(msg)}
请回到网站重试，或在网站上手动填写它的 Token。`,
		suggestedName: local => `${local} 的邮箱`,
		stopped: site => `🔓 已解绑，不会再收到 ${escapeHtml(site)} 的邮件推送。想重新接收，可以在网站里再次绑定。`,
		statusTitle: site => `📮 <b>${escapeHtml(site)}</b> · Telegram 推送`,
		statusItem: (email, mode, date) => `✅ <code>${escapeHtml(email)}</code>
推送内容：${mode}
绑定于 ${date}`,
		modeTitle: '选择要推送到这里的邮件：',
		unbindAsk: email => `确定解绑 <code>${escapeHtml(email)}</code>？\n解绑后不会再收到这个账号的推送，可以随时在网站里重新绑定。`,
		unbindDone: email => `🔓 已解绑 <code>${escapeHtml(email)}</code>。`,
		latestTitle: count => `📥 <b>最近 ${count} 封邮件</b>`,
		latestEmpty: '📭 还没有收到邮件。',
		noPerm: '⚠️ 你的账号目前没有 Telegram 推送权限，请联系管理员。',
		modeChanged: mode => `已切换为：${mode}`,
		pausedToast: '已暂停推送，发送 /status 可以恢复',
		outdated: '这条消息已过期',
		justNow: '刚刚',
		minutesAgo: n => `${n} 分钟前`,
		hoursAgo: n => `${n} 小时前`,
		daysAgo: n => `${n} 天前`,
	},
	en: {
		modeName: { all: '📨 All new mail', code: '🔑 Codes only', paused: '⏸ Paused' },
		modeShort: { all: 'All', code: 'Codes', paused: 'Pause' },
		noSubject: '(no subject)',
		viewFull: '📄 View email',
		copyCode: code => `📋 Copy ${code}`,
		onlyCodes: '🔑 Codes only',
		pushAll: '📨 Push all',
		pause: '⏸ Pause',
		resume: '▶️ Resume',
		latest: '📥 Recent mail',
		refresh: '🔄 Refresh',
		unbind: '🔓 Unlink',
		unbindYes: 'Unlink',
		cancel: 'Cancel',
		openSite: site => `🔗 Open ${site}`,
		help: site => `🤖 <b>${escapeHtml(site)} mail notifications</b>

/status — Linked account and settings
/mode — Choose which emails to push
/latest — Your 5 most recent emails
/stop — Unlink
/help — Show this help

When a code arrives, tap the button under the message to copy it.`,
		notBound: site => `👋 Hi! I deliver new mail from <b>${escapeHtml(site)}</b>.

No account is linked yet. Open the site → Settings → Telegram, tap "Link", then tap Start here.`,
		bound: (site, email) => `✅ <b>Linked</b>
New emails to <code>${escapeHtml(email)}</code> on ${escapeHtml(site)} will be pushed here.

Choose what to push below, and send /status anytime to see your settings.`,
		linkExpired: '⚠️ This link has expired. Please tap "Link" on the site again.',
		createIntro: `🤖 <b>Create your own mail bot</b>

Tap "Create my bot" below and confirm the name and username. Your mail will then be pushed by it, and you can rename it on the site anytime.`,
		createButton: '🤖 Create my bot',
		created: (name, username) => `✅ Created <b>${escapeHtml(name)}</b> (@${escapeHtml(username)})`,
		createdNext: 'Last step: open your new bot with the button below and tap Start to receive mail.',
		openNewBot: '▶️ Start receiving mail',
		createExpired: '⚠️ This link has expired. Please tap "Create" on the site again.',
		createFailed: msg => `⚠️ Could not connect the new bot: ${escapeHtml(msg)}
Please try again on the site, or enter its token manually.`,
		suggestedName: local => `${local}'s Mail`,
		stopped: site => `🔓 Unlinked. You will no longer receive emails from ${escapeHtml(site)}. You can link again on the site anytime.`,
		statusTitle: site => `📮 <b>${escapeHtml(site)}</b> · Telegram notifications`,
		statusItem: (email, mode, date) => `✅ <code>${escapeHtml(email)}</code>
Pushing: ${mode}
Linked on ${date}`,
		modeTitle: 'Choose which emails to push here:',
		unbindAsk: email => `Unlink <code>${escapeHtml(email)}</code>?\nYou will stop receiving its emails here. You can link again on the site anytime.`,
		unbindDone: email => `🔓 Unlinked <code>${escapeHtml(email)}</code>.`,
		latestTitle: count => `📥 <b>${count} most recent emails</b>`,
		latestEmpty: '📭 No emails yet.',
		noPerm: '⚠️ Your account does not have Telegram notifications enabled. Please contact the site admin.',
		modeChanged: mode => `Switched to: ${mode}`,
		pausedToast: 'Paused. Send /status to resume',
		outdated: 'This message is outdated',
		justNow: 'just now',
		minutesAgo: n => `${n}m ago`,
		hoursAgo: n => `${n}h ago`,
		daysAgo: n => `${n}d ago`,
	},
};

/** Telegram 的 language_code → zh / en；拿不到语言时默认中文 */
export function langOf(code) {
	const value = String(code || '').toLowerCase();
	if (!value) return 'zh';
	return value.startsWith('zh') ? 'zh' : 'en';
}

export const botText = lang => TEXT[lang] || TEXT.zh;

export function escapeHtml(text = '') {
	return String(text ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

const clip = (text, max) => {
	const chars = Array.from(String(text || ''));
	return chars.length > max ? chars.slice(0, max - 1).join('') + '…' : chars.join('');
};

/** create_time 是 UTC 的 "YYYY-MM-DD HH:mm:ss" */
export function relativeTime(createTime, lang, now = Date.now()) {
	const t = botText(lang);
	const time = Date.parse(String(createTime || '').replace(' ', 'T') + 'Z');
	if (Number.isNaN(time)) return '';
	const minutes = Math.floor((now - time) / 60000);
	if (minutes < 1) return t.justNow;
	if (minutes < 60) return t.minutesAgo(minutes);
	if (minutes < 60 * 24) return t.hoursAgo(Math.floor(minutes / 60));
	if (minutes < 60 * 24 * 7) return t.daysAgo(Math.floor(minutes / 1440));
	return String(createTime).slice(0, 10);
}

const formatDate = ms => new Date(Number(ms) || 0).toISOString().slice(0, 10);

const btn = (text, data) => ({ text, callback_data: data });
const urlBtn = (text, url) => ({ text, url });
const viewBtn = (text, url) => ({ text, web_app: { url } });
const copyBtn = (text, code) => ({ text, copy_text: { text: code } });

/** 一键创建：回复键盘里的「创建我的机器人」按钮，按下后 Telegram 弹出创建窗口 */
export function createBotKeyboard(lang, email) {
	const t = botText(lang);
	const local = String(email || '').split('@')[0] || 'my';
	let base = local.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
	if (!/^[a-z]/.test(base)) base = `m${base}`;
	return {
		keyboard: [[{
			text: t.createButton,
			request_managed_bot: {
				request_id: 1,
				suggested_name: clip(t.suggestedName(local), 64),
				suggested_username: `${base.slice(0, 20)}_mail_bot`
			}
		}]],
		resize_keyboard: true,
		one_time_keyboard: true
	};
}

export const newBotButton = (lang, username, code) => [[urlBtn(botText(lang).openNewBot, `https://t.me/${username}?start=${code}`)]];

export const siteButton = (lang, site, origin) =>
	origin ? [[urlBtn(botText(lang).openSite(site), `${origin}/#/account?tab=telegram`)]] : [];

/** 推送消息下方的推送方式快捷按钮；回调里会整行替换 */
export function pushModeRow(lang, userId, mode) {
	const t = botText(lang);
	if (mode === 'paused') return [btn(t.resume, `mode:${userId}:all:p`)];
	return [
		mode === 'code' ? btn(t.pushAll, `mode:${userId}:all:p`) : btn(t.onlyCodes, `mode:${userId}:code:p`),
		btn(t.pause, `mode:${userId}:paused:p`),
	];
}

/** 个人推送：标题、发件人、收件邮箱、验证码，正文放在可展开的引用块里 */
export function pushMessage(lang, email, { userId, mode, viewUrl }) {
	const t = botText(lang);
	const lines = [`📬 <b>${escapeHtml(clip(email.subject, SUBJECT_LIMIT) || t.noSubject)}</b>`];
	const name = String(email.name || '').trim();
	const sender = String(email.sendEmail || '').trim();
	if (name || sender) {
		lines.push(`👤 ${escapeHtml(name && name !== sender ? `${name} · ${sender}` : sender || name)}`);
	}
	if (email.toEmail) lines.push(`📥 ${escapeHtml(email.toEmail)}`);
	if (email.code) lines.push(`🔑 <code>${escapeHtml(email.code)}</code>`);

	const body = emailUtils.formatText(email.text) || emailUtils.htmlToText(email.content);
	if (body) lines.push('', `<blockquote expandable>${escapeHtml(clip(body, PREVIEW_LIMIT))}</blockquote>`);

	const first = [];
	if (viewUrl) first.push(viewBtn(t.viewFull, viewUrl));
	if (email.code) first.push(copyBtn(t.copyCode(email.code), email.code));
	const keyboard = [];
	if (first.length) keyboard.push(first);
	keyboard.push(pushModeRow(lang, userId, mode));
	return { text: lines.join('\n'), keyboard };
}

const modeButtons = (lang, userId, mode, view) => {
	const t = botText(lang);
	return MODES.map(m => btn(`${m === mode ? '✅ ' : ''}${t.modeShort[m]}`, `mode:${userId}:${m}:${view}`));
};

const header = (bindings, item) => (bindings.length > 1 ? [[btn(`— ${item.email} —`, 'noop')]] : []);

/** /status：绑定的账号、推送方式，按钮可直接切换、查看最近邮件或解绑 */
export function statusView(lang, site, bindings, origin) {
	const t = botText(lang);
	const parts = [t.statusTitle(site)];
	const keyboard = [];
	for (const item of bindings) {
		parts.push(t.statusItem(item.email, t.modeName[item.mode] || t.modeName.all, formatDate(item.createdAt)));
		keyboard.push(...header(bindings, item));
		keyboard.push(modeButtons(lang, item.userId, item.mode, 's'));
		keyboard.push([btn(t.latest, 'latest'), btn(t.unbind, `unbind:${item.userId}`)]);
	}
	keyboard.push(...siteButton(lang, site, origin));
	return { text: parts.join('\n\n'), keyboard };
}

/** /mode：只显示推送方式选择 */
export function modeView(lang, bindings) {
	const t = botText(lang);
	const keyboard = [];
	for (const item of bindings) {
		keyboard.push(...header(bindings, item));
		keyboard.push(modeButtons(lang, item.userId, item.mode, 'm'));
	}
	return { text: t.modeTitle, keyboard };
}

export function unbindConfirmView(lang, item) {
	const t = botText(lang);
	return {
		text: t.unbindAsk(item.email),
		keyboard: [[btn(t.unbindYes, `unbindok:${item.userId}`), btn(t.cancel, 'status')]],
	};
}

/** /latest：最近的邮件列表；viewUrls 与 rows 一一对应，没有站点地址时为空 */
export function latestView(lang, rows, viewUrls = []) {
	const t = botText(lang);
	if (!rows.length) return { text: t.latestEmpty, keyboard: [[btn(t.refresh, 'latestr')]] };
	const parts = [t.latestTitle(rows.length)];
	const keyboard = [];
	rows.forEach((row, i) => {
		const sender = String(row.name || '').trim() || row.sendEmail || '';
		const meta = [sender && `👤 ${escapeHtml(sender)}`, relativeTime(row.createTime, lang), row.code && `🔑 <code>${escapeHtml(row.code)}</code>`]
			.filter(Boolean)
			.join(' · ');
		parts.push(`${i + 1}. <b>${escapeHtml(clip(row.subject, 80) || t.noSubject)}</b>\n${meta}`);

		const line = [];
		if (viewUrls[i]) line.push(viewBtn(`${i + 1}. ${clip(row.subject || t.noSubject, BUTTON_SUBJECT_LIMIT)}`, viewUrls[i]));
		if (row.code) line.push(copyBtn(`📋 ${row.code}`, row.code));
		if (line.length) keyboard.push(line);
	});
	keyboard.push([btn(t.refresh, 'latestr')]);
	return { text: parts.join('\n\n'), keyboard };
}

/** 机器人命令菜单（setMyCommands） */
export const COMMANDS = {
	zh: [
		{ command: 'status', description: '查看绑定和推送设置' },
		{ command: 'mode', description: '选择推送哪些邮件' },
		{ command: 'latest', description: '最近 5 封邮件' },
		{ command: 'help', description: '帮助' },
		{ command: 'stop', description: '解除绑定' },
	],
	en: [
		{ command: 'status', description: 'Linked account and settings' },
		{ command: 'mode', description: 'Choose which emails to push' },
		{ command: 'latest', description: 'Your 5 most recent emails' },
		{ command: 'help', description: 'Help' },
		{ command: 'stop', description: 'Unlink' },
	],
};
