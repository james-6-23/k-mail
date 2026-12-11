# K-Mail 收信子服务器（mail-sub-worker）

一个只负责**收信并暂存**的轻量 Worker，没有用户系统和页面。主站（`mail-worker`）凭密钥按顺序拉取它收到的邮件，按主站的收信规则投递，拉取后子服务器随即删除这些邮件。

适合这些情况：

- **分摊额度**：子服务器可以部署在**另一个 Cloudflare 账号**，收信和 D1 的用量不占主账号。
- **扩展域名**：不在主站账号下的域名，也能接到同一个站点，用户可以直接用这些域名创建邮箱。

## 工作方式

```text
发件人 ──▶ Email Routing ──▶ 子服务器（存进自己的 D1）
                                  │ ① 通知主站：有新邮件（配置了 main_url 时）
                                  ▼
主站 ◀── ② 拉取 /api/pull ── 子服务器
主站 ── ③ 按收信规则入库、WebSocket 推送、Telegram / Webhook 推送
主站 ── ④ 确认 /api/ack ──▶ 子服务器删除已拉取的邮件
```

- 邮件以原始格式完整保存（含附件），主站拉回后和自己直接收到的邮件走同一套流程：验证码提取、附件存储、黑名单、无人收件规则、实时推送都一样。
- 主站触发拉取的时机：子服务器通知（实时）、有人打开收件箱或「全部邮件」、每小时的定时任务、后台点「立即同步」。
- 子服务器只能往**它自己的域名**投信，发往其他域名的邮件主站会忽略。
- 主站长时间没来拉取的邮件，超过 `retention_days`（默认 7 天）后由子服务器的定时任务删除。

### 异常隔离与重试（1.1.0）

使用新版主站和子站时，主站会重试一次导入失败的邮件。仍失败或分片不完整时，子站将原件与分片一起移入隔离区，确认后主站继续处理后面的邮件。未确认隔离成功时不会跳过该邮件。旧版子站继续使用原有的暂停重试方式。

隔离区复用原表的负数 ID，与正常自增 ID 分开，不参与累计确认和定时清理。管理员可在「收信子服务器」查看数量和最近失败原因，排除故障后点「重试隔离邮件」。每次最多将 10 封原件放回队尾，使用新的正数 ID 重新投递。隔离邮件会持续占用子站 D1 空间；回退到不识别隔离区的旧版本前先处理完隔离邮件。

## 部署

前置条件：Node.js ≥ 20；子服务器要用的域名已经托管在 Cloudflare，状态为「有效 / Active」。

```bash
cd mail-sub-worker
pnpm install          # 或 npm install

# 用另一个账号部署时，先登录那个账号
npx wrangler login

# 首次部署会自动创建并绑定 D1
npx wrangler deploy

# 设置密钥（至少 32 位随机字符，主站添加子服务器时填同一个值）
npx wrangler secret put api_token
```

然后在 Cloudflare 控制台 → **Workers & Pages → k-mail-sub → 设置 → 变量和机密**，添加运行时变量：

| 名称 | 类型 | 说明 |
|---|---|---|
| `api_token` | 密钥 | 上一步设置的密钥（也可以直接在这里添加） |
| `domain` | 文本 | 这台子服务器收信的域名：`["a.com","b.com"]` 或 `a.com,b.com` |
| `main_url` | 文本 | 主站地址，例如 `https://mail.example.com`。填了之后收到新邮件会通知主站马上来拉；不填也能用，只是要等主站下次拉取 |
| `retention_days` | 文本 | 可选，主站多少天没拉走的邮件会被删除，默认 `7`，`0` 表示不删除 |
| `name` | 文本 | 可选，在主站后台显示的名称 |

> 以后更新子服务器时保留原来的 Worker 名称和 D1：把 `database_id` 写进被 Git 忽略的 `wrangler.local.toml`，执行 `pnpm run deploy`。

### 配置收信

对 `domain` 里的每个域名：Cloudflare 控制台 → 该域名 → **电子邮件 → 电子邮件路由**，启用并添加 MX / TXT 记录；再到 **路由规则 → Catch-all**，操作改为 **发送到 Worker**，选择 `k-mail-sub`。

### 接入主站

主站后台 → **管理中心 → 系统设置 → 邮箱域名 → 收信子服务器** → 添加子服务器，填入子服务器地址和 `api_token`，测试连接通过后保存。子服务器的域名会出现在主站的域名列表里（标记为「子服务器」）。普通用户能否使用这些域名，同样由「权限控制」里的可用域名决定。

## 和主站在同一个 Cloudflare 账号时

Cloudflare 不允许同一账号下的 Worker 通过 `*.workers.dev` 地址互相请求（错误 1042）。这种情况下请**给子服务器绑定自定义域名**（例如 `sub.example.com`），主站添加时填这个地址；主站和子服务器的配置里都已开启 `global_fetch_strictly_public`，同一区域下的自定义域名可以互相访问。

部署在另一个账号时没有这个限制，用 `workers.dev` 地址即可。

## 接口

所有 `/api/*` 接口都需要请求头 `Authorization: Bearer <api_token>`。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/info` | 名称、版本、域名、待拉取数量 |
| GET | `/api/pull?after=<id>&limit=20` | 按 id 升序返回 `id > after` 的邮件，`raw` 为 base64 编码的原始邮件 |
| POST | `/api/ack` | 请求体 `{"upTo": <id>}`，删除 `id ≤ upTo` 的邮件 |
| POST | `/api/isolate` | 请求体 `{"id": <id>}`，保留失败原件并从正常队列移出 |
| POST | `/api/retry` | 重新投递最多 10 封隔离邮件，返回 `retried` |
| GET | `/health` | 健康检查，不需要密钥 |

## 本地调试

```bash
cd mail-sub-worker
cat > .dev.vars <<'EOF'
api_token="local-sub-token-0123456789abcdef0123"
domain="sub.test"
main_url="http://127.0.0.1:8787"
EOF
npx wrangler dev --port 8788

# 模拟投递一封邮件
curl -X POST "http://127.0.0.1:8788/cdn-cgi/handler/email?from=test@demo.com&to=hi@sub.test" --data-binary @test.eml
```

本地主站（`pnpm dev:worker`）后台添加子服务器时，地址填 `http://127.0.0.1:8788`。

## 限制

- 子服务器拉回的邮件支持 Telegram、Webhook 推送，暂不支持「转发到其他邮箱」（转发依赖收信当时的 Cloudflare 邮件对象）。
- 子服务器不能发信；用子服务器域名发信需要在主站为该域名另外配置 Resend 或 Cloudflare 发信。
