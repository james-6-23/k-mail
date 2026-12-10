// API 响应不应被当成页面渲染；即使被直接打开，也不允许加载任何资源。
const API_POLICY = "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";

// 给 Worker 生成的响应补安全头。前端页面由静态资源直接返回，不经过这里，
// 它的响应头在 mail-web/public/_headers 里配置。
// 已有的 Cache-Control / CSP / Referrer-Policy 不覆盖（附件、Telegram 预览页各有自己的策略）。
export function secureResponse(response, url, { api = false, frameable = false } = {}) {
	const headers = new Headers(response.headers);
	headers.set('X-Content-Type-Options', 'nosniff');
	if (!frameable) {
		headers.set('X-Frame-Options', 'DENY');
	}
	if (!headers.has('Referrer-Policy')) {
		headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	}
	if (api) {
		if (!headers.has('Cache-Control')) {
			headers.set('Cache-Control', 'no-store');
		}
		if (!headers.has('Content-Security-Policy')) {
			headers.set('Content-Security-Policy', API_POLICY);
		}
	}
	if (url.protocol === 'https:') {
		headers.set('Strict-Transport-Security', 'max-age=31536000');
	}
	return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export function isLocalHostname(host) {
	return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.local');
}

// 返回允许跨域的 Origin；不允许时返回 undefined，浏览器会拦下响应。
// 同源始终放行；本地开发允许 localhost / 127.0.0.1 跨端口（Vite + wrangler）；
// 前后端分开部署时，把前端 Origin 写进 cors_allowed_origins（逗号分隔）。
export function allowedApiOrigin(origin, requestUrl, configuredOrigins) {
	if (!origin) {
		return undefined;
	}
	try {
		const request = new URL(requestUrl);
		if (origin === request.origin) {
			return origin;
		}
		if (isLocalHostname(new URL(origin).hostname) && isLocalHostname(request.hostname)) {
			return origin;
		}
	} catch {
		return undefined;
	}
	const origins = typeof configuredOrigins === 'string' ? configuredOrigins.split(',') : [];
	if (origins.some(value => value.trim() === origin)) {
		return origin;
	}
	return undefined;
}
