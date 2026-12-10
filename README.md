<p align="center">
  <h1 align="center">K-Mail</h1>
  <p align="center"><strong>基于 Cloudflare Workers 的临时邮箱 / 域名邮箱系统</strong></p>
  <p align="center">
    <img src="https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare Workers" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT" />
  </p>
</p>

只需要一个域名，就能在 Cloudflare 上搭建自己的邮箱服务：随机生成临时邮箱、实时收信、自动提取验证码、到期自动销毁，同时提供完整的多用户与管理后台。

K-Mail 基于开源项目 [cloud-mail](https://github.com/maillab/cloud-mail) 二次开发，后端保持兼容，前端用 React 全新重写。

---

## 功能特性

### 邮箱使用
- **临时邮箱**：一键生成可读的随机地址（如 `swift-fox-123@你的域名`），可设置 10 分钟 / 1 小时 / 24 小时 / 7 天 / 永久有效期，支持续期，到期后由定时任务自动清理。
- **自定义邮箱**：自选前缀 + 域名创建邮箱；域名较多时下拉框内可搜索。
- **实时收信**：基于 WebSocket（Durable Objects）推送，新邮件秒级出现，无需刷新。
- **验证码识别**：自动提取邮件中的验证码与确认链接，一键复制或打开；可选用 Workers AI 增强识别。
- **多邮箱管理**：侧栏列出全部邮箱，支持模糊搜索（连续匹配 + 跳字匹配，命中字符高亮）。
- **收发邮件**：支持附件（R2 存储）、星标、已发送，发信可走 Cloudflare Email Sending 或 Resend。
- **体验细节**：Gmail / Outlook 风格三栏布局、浅色 / 深色 / 跟随系统主题、中英文切换、键盘快捷键（`J`/`K` 切换邮件、`/` 搜索、`R` 刷新、`C` 写信）、移动端适配。

### 管理后台（按权限显示）
| 页面 | 功能 |
|---|---|
| 数据分析 | 收发件、邮箱、用户统计卡片（含趋势与环比）、邮件来源、用户增长、邮件增长、发件概况；点击图表可跳转到对应邮件 |
| 用户列表 | 搜索筛选、添加用户、改密码 / 身份、封禁 / 恢复、查看用户邮箱、发件额度重置、批量删除 |
| 全部邮件 | 全站邮件检索（多条件 + 日期范围）、实时新邮件、详情抽屉、批量删除、按条件批量清理 |
| 权限控制 | 身份（角色）管理：权限树、发件限制、邮箱数量限制、可用域名、邮件拦截 |
| 注册密钥 | 邀请码的生成、复制、删除、使用记录、清理失效 |
| 系统设置 | 注册与登录、站点个性化（标题 / 登录背景）、收发件、Telegram / Webhook / 转发推送、S3 存储、Turnstile 人机验证、站点公告、Workers AI、OAuth 登录等 |

### 安全
- 必须登录后才能使用，不提供免登录入口。
- 密码使用 PBKDF2（10 万轮）加盐哈希存储；旧版哈希在用户下次登录成功时自动升级。
- 登录防爆破：同一 IP 对同一邮箱 15 分钟内最多尝试 8 次，同一邮箱最多 20 次，登录成功后清零。
- 接口与页面统一附带安全响应头（CSP、`X-Frame-Options`、HSTS 等），跨域访问默认只允许同源。
- 可开启 Turnstile 人机验证（注册、登录、添加邮箱），以及 LinuxDo / GitHub / Google OAuth 登录。
- 基于角色的权限控制，后端对每个接口做权限校验。

---

## 技术栈

| 部分 | 技术 |
|---|---|
| 运行平台 | [Cloudflare Workers](https://developers.cloudflare.com/workers/) |
| 后端框架 | [Hono](https://hono.dev/) + [Drizzle ORM](https://orm.drizzle.team/) |
| 数据存储 | D1（数据库）、KV（缓存 / 会话）、R2（附件，可选）、Durable Objects（实时推送） |
| 邮件 | Email Routing（收信）、Email Sending / [Resend](https://resend.com/)（发信）、`postal-mime`（解析） |
| 前端 | React 19、TypeScript、Tailwind CSS v4、Radix UI、Motion、ECharts、sonner |

---

## 目录结构

```
k-mail
├── mail-worker/        # 后端（Cloudflare Worker），同时托管前端静态资源
│   ├── src/
│   │   ├── api/        # 接口路由
│   │   ├── service/    # 业务逻辑
│   │   ├── entity/     # 数据表定义（Drizzle）
│   │   ├── email/      # 收信处理
│   │   ├── websocket/  # 实时推送（Durable Object: MailHub）
│   │   ├── init/       # 数据库初始化与升级
│   │   └── index.js    # 入口：fetch / email / scheduled
│   ├── wrangler.toml       # 生产部署配置
│   └── wrangler-dev.toml   # 本地开发配置
├── mail-web/           # 新前端（React），构建产物输出到 mail-worker/dist
│   └── src/
│       ├── components/         # 工作区、登录页、邮件详情、弹窗
│       ├── components/admin/   # 管理后台各页面
│       ├── components/auth/    # 人机验证、OAuth、站点公告
│       └── lib/                # 接口请求、主题、国际化、工具函数
├── mail-vue/           # 旧版 Vue 前端（来自 cloud-mail，仅作参考保留）
├── package.json        # 根目录脚本
└── pnpm-workspace.yaml
```

---

## 本地开发

**环境要求**：Node.js 20+、pnpm 9+。

```bash
# 1. 安装依赖（根目录执行，会安装所有子项目）
pnpm install

# 2. 配置本地管理员：编辑 mail-worker/wrangler-dev.toml 的 [vars]
#    admin    = "admin@example.com"   # 管理员邮箱
#    password = "你的密码"             # 首次初始化时用它创建管理员（默认为空，需自行填写）
#    domain   = ["example.com"]       # 可用域名

# 3. 启动后端（http://127.0.0.1:8787，使用本地模拟的 D1 / KV）
pnpm dev:worker

# 4. 首次启动需初始化数据库：在浏览器打开
#    http://127.0.0.1:8787/api/init/<wrangler-dev.toml 中的 init_secret>
#    看到 success 即完成

# 5. 另开终端启动前端（http://localhost:3001，热更新）
pnpm dev:web
```

**本地测试收信**：wrangler dev 提供了本地收信入口，可以直接投递一封测试邮件：

```bash
curl -X POST "http://127.0.0.1:8787/cdn-cgi/handler/email?from=test@demo.com&to=admin@example.com" \
  --data-binary @test.eml
```

### 常用脚本

| 命令 | 说明 |
|---|---|
| `pnpm dev:worker` | 启动后端（wrangler dev） |
| `pnpm dev:web` | 启动新前端开发服务器（端口 3001） |
| `pnpm dev:vue` | 启动旧版 Vue 前端 |
| `pnpm build` | 构建新前端到 `mail-worker/dist` |
| `pnpm test` | 运行后端单元测试 |
| `pnpm deploy` | 构建前端并部署 Worker |
| `pnpm --filter mail-web typecheck` | 前端类型检查 |

---

## 部署到 Cloudflare

### 1. 准备
- 一个已托管在 Cloudflare 的域名。
- 登录 wrangler：`pnpm --filter mail-worker exec wrangler login`

### 2. 创建资源

```bash
cd mail-worker
npx wrangler d1 create k-mail            # 记下 database_id
npx wrangler kv namespace create k-mail  # 记下 id
npx wrangler r2 bucket create k-mail     # 可选：需要收发附件时创建
```

### 3. 修改 `mail-worker/wrangler.toml`

取消对应配置的注释并填入上一步得到的 ID：

```toml
name = "k-mail"                 # Worker 名称，可自定义

[[d1_databases]]
binding = "db"                  # 不要修改
database_name = "k-mail"
database_id = "xxxxxxxx"

[[kv_namespaces]]
binding = "kv"                  # 不要修改
id = "xxxxxxxx"

[[r2_buckets]]                  # 可选
binding = "r2"
bucket_name = "k-mail"

[vars]
domain = ["example.com", "example2.com"]   # 可用的邮箱域名
admin = "admin@example.com"                # 管理员邮箱
```

### 4. 设置敏感变量（不要写进 toml）

```bash
npx wrangler secret put jwt_secret   # 任意足够长的随机字符串，生产环境务必使用新值
npx wrangler secret put init_secret  # 初始化口令：至少 32 位随机字符串，不能与 jwt_secret 相同
npx wrangler secret put password     # 管理员初始密码
```

### 5. 部署并初始化

```bash
# 回到仓库根目录
pnpm deploy
```

部署完成后，在浏览器访问一次初始化地址（建表并创建管理员）：

```
https://你的域名或 workers.dev 地址/api/init/<init_secret>
```

> 升级到新版本后也需要再访问一次该地址，用来执行数据库升级。
>
> 初始化口令会出现在地址栏和访问日志里，所以单独使用 `init_secret`，不再复用 `jwt_secret`。可以用 `openssl rand -hex 32` 生成。未配置、长度不足 32 位或与 `jwt_secret` 相同时，初始化接口会拒绝执行。

### 6. 配置收信（Email Routing）
1. Cloudflare 控制台 → 你的域名 → **电子邮件 → 电子邮件路由**，按提示启用并添加 DNS 记录。
2. **路由规则 → Catch-all（全部捕获）**：操作选择 **发送到 Worker**，选中刚部署的 Worker。
3. 多个域名需要分别配置。

### 7. 配置发信（可选）
- **Cloudflare Email Sending**：在 `wrangler.toml` 中启用 `[[send_email]] name = "email"` 并按 Cloudflare 文档完成发件域验证。
- **Resend**：登录后台 → 系统设置 → 邮件设置，填写 Resend Token。
- 用户能否发信由「权限控制」里身份的发件权限决定。

### 8. 用 GitHub Actions 自动部署（可选）

仓库自带 `.github/workflows/deploy-cloudflare.yml`：向 `main` 分支推送 `mail-worker/` 或 `mail-web/` 下的改动时，会自动构建、部署并执行数据库初始化，也可以在 Actions 页面手动触发。它使用 `mail-worker/wrangler-action.toml`，与上面的命令行部署二选一即可。

在仓库的 **Settings → Secrets and variables → Actions** 里添加以下 **Secrets**（敏感值不要放在 Variables 里，Variables 不会在日志中打码）：

| 名称 | 必填 | 说明 |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | 是 | Cloudflare API 令牌，需要 Workers、D1、KV 的编辑权限（用到 R2 或自定义域名时加上对应权限） |
| `CLOUDFLARE_ACCOUNT_ID` | 是 | Cloudflare 账户 ID |
| `DOMAIN` | 是 | 邮箱域名，JSON 数组格式，如 `["example.com"]` |
| `ADMIN` | 是 | 管理员邮箱 |
| `PASSWORD` | 首次 | 管理员初始密码 |
| `JWT_SECRET` | 是 | 登录令牌签名密钥，不能包含 `? % # / \` |
| `INIT_SECRET` | 是 | 初始化口令：至少 32 位，只能包含字母、数字和 `. _ ~ -`，不能与 `JWT_SECRET` 相同（可用 `openssl rand -hex 32` 生成） |
| `NAME` | 否 | Worker 名称，默认 `k-mail`；未指定数据库 ID 时，也用它查找或创建同名的 D1 和 KV |
| `CUSTOM_DOMAIN` | 否 | 绑定到 Worker 的自定义域名，如 `mail.example.com` |
| `D1_DATABASE_ID` / `KV_NAMESPACE_ID` | 否 | 复用已有的 D1 数据库和 KV 命名空间 |
| `R2_BUCKET_NAME` | 否 | 附件用的 R2 存储桶名称 |
| `EMAIL` | 否 | 填任意值即启用 Cloudflare Email Sending 绑定 |
| `AI_MODEL` / `ANALYSIS_CACHE` / `PROJECT_LINK` | 否 | 对应同名的 `[vars]` 配置 |

> 已有命令行部署的站点改用 Actions 时，把 `NAME` 设成现有 Worker 的名称，并填上现有的 `D1_DATABASE_ID` 和 `KV_NAMESPACE_ID`，否则会新建一个空的 Worker 和数据库。

### 9. 可选功能
都在后台「系统设置」里配置：Turnstile 人机验证、OAuth 登录（回调地址填 `https://你的域名/login`）、Telegram 推送、Webhook、S3 存储、站点公告、Workers AI 验证码识别等。

---

## 配置项说明（`[vars]`）

| 变量 | 必填 | 说明 |
|---|---|---|
| `domain` | 是 | 邮箱域名列表，如 `["example.com"]` |
| `admin` | 是 | 管理员邮箱，该账号拥有全部权限 |
| `password` | 首次 | 管理员初始密码，仅在初始化时管理员不存在才使用（建议用 secret） |
| `jwt_secret` | 是 | 登录令牌签名密钥（建议用 secret） |
| `init_secret` | 是 | 初始化地址 `/api/init/<init_secret>` 的口令，至少 32 位随机字符串，不能与 `jwt_secret` 相同（建议用 secret） |
| `cors_allowed_origins` | 否 | 前后端分开部署时填写前端地址，多个用逗号分隔，如 `https://mail.example.com`；同域部署无需填写 |
| `ai_model` | 否 | Workers AI 模型，默认 `@cf/meta/llama-3.1-8b-instruct-fast` |
| `analysis_cache` | 否 | 是否缓存数据分析结果到 KV，用户量大时建议开启 |
| `orm_log` | 否 | 是否打印 SQL 日志 |

**定时任务**：Worker 每小时运行一次（`crons = ["0 * * * *"]`），负责清理到期的临时邮箱，并在 UTC 0 点重置每日发件计数。

---

## 说明
- `mail-web` 是当前使用的前端，`pnpm build` / `pnpm deploy` 只会构建它；`mail-vue` 是原项目的旧前端，仅作参考保留。
- 后端接口与 cloud-mail 保持兼容。

## 致谢
- [cloud-mail](https://github.com/maillab/cloud-mail)：本项目的后端与功能基础。

## 许可证

[MIT](LICENSE)
