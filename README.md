<p align="center">
  <img src="mail-web/public/logo.png" width="84" alt="K-Mail" style="border-radius: 20px;" />
  <h1 align="center">K-Mail</h1>
  <p align="center"><strong>基于 Cloudflare Workers 的一站式临时邮箱 / 域名邮箱系统</strong></p>
  <p align="center">
    <img src="https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare Workers" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT" />
  </p>
  <p align="center">
    <a href="https://deploy.workers.cloudflare.com/?url=https://github.com/james-6-23/k-mail" target="_blank">
      <img src="https://deploy.workers.cloudflare.com/button" alt="Deploy to Cloudflare" />
    </a>
  </p>
</p>

只需要一个托管在 Cloudflare 的域名，即可零服务器成本搭建自己的专属邮箱服务：一键随机临时邮箱、WebSocket 秒级收信、验证码与确认链接自动提取、到期自动销毁，以及完整的多用户权限与管理后台。

K-Mail 基于开源项目 [cloud-mail](https://github.com/maillab/cloud-mail) 二次开发，后端数据库与原有部署完全兼容（可原地无损迁移），前端采用 **React 19 + Liquid Glass 液态玻璃架构** 全新重构。

---

## 功能特性

### 邮箱工作台
- **临时邮箱**：一键生成可读的随机地址（如 `swift-fox-123@你的域名`），支持 10 分钟 / 1 小时 / 24 小时 / 7 天 / 永久有效期、底部动态倒计时进度条与随时续期，到期由定时任务自动清理（主账号自带永久保护）。
- **自定义邮箱**：自选前缀 + 域名创建邮箱；多域名下拉支持实时检索。
- **实时收信**：基于 WebSocket（Durable Objects）推送，新邮件秒级到达，无需手动刷新。
- **跨页筛选与组合搜索**：验证码、含附件筛选覆盖整个邮箱。普通关键词匹配发件人、主题、验证码和正文。支持组合 `from:`、`to:`、`subject:`、`body:`、`code:`、`is:read`、`is:unread`、`has:code`、`has:attachment`、`after:`、`before:`。例如 `from:example.org subject:"Order confirmation" has:attachment after:2026-01-01`。日期按 UTC，包含起始日，不含结束日。高级搜索中的历史只保留在当前工作台会话。
- **多标签页同步**：同一浏览器的同一用户共享实时连接（个人和管理后台各一条），同步已读、删除、星标、邮箱变动和登录状态。不支持 Web Locks 或 BroadcastChannel 的浏览器使用独立连接。
- **验证码与确认链接提取**：自动提取邮件中的 OTP 验证码与确认链接（Magic Link），支持一键复制或打开。
- **多邮箱管理**：侧栏支持 `全部 / 临时 / 永久` 动画分段筛选、模糊跳字检索（命中高亮）、邮箱置顶、**全域聚合收信**（单视图汇总所有子邮箱收件）以及侧栏宽度自由拖拽记忆。
- **收发与阅读**：支持附件（R2 / S3 存储）、星标、已发送、批量已读与删除；发信支持 Cloudflare Email Sending 或 Resend。
- **多主题外观工作室**：内置 12 套深浅渐变主题、8 种强调色、3 种材质风格（液态玻璃 / 柔光磨砂 / 极简纯色）、胶囊顶栏与悬浮侧栏双导航布局、左右 / 上下 / 宽幅三种分栏阅读视图及中英文切换。

### 管理后台（按角色权限显示）
| 页面 | 功能 |
|---|---|
| 数据分析 | 收发件、邮箱、用户统计卡片（含趋势与环比）、邮件来源、用户与邮件增长 ECharts 可视化 |
| 用户列表 | 搜索筛选、添加用户、修改密码 / 角色身份、封禁 / 恢复、查看用户邮箱、发件额度重置、批量删除 |
| 全部邮件 | 全站邮件多条件与日期范围检索、实时新邮件、详情抽屉、批量删除与按条件清理 |
| 权限控制 | 角色身份管理：权限树、发件配额限制、邮箱数量上限、可用域名白名单、邮件黑名单拦截 |
| 注册密钥 | 邀请码生成、复制、删除、使用记录查看与失效清理 |
| 系统设置 | 侧栏二级独立配置页：基本设置、邮箱域名与收信子服务器、站点个性化（自定义标题 / 背景）、邮件收发、Telegram / Webhook / 转发推送、对象存储、Turnstile 人机验证、系统公告、AI 翻译、OAuth2 登录、关于系统 |

### 安全机制
- 强制登录访问，关闭未授权匿名入口。
- 密码采用 PBKDF2（10 万轮 SHA-256）加盐哈希存储；旧版 `cloud-mail` 历史密码哈希在用户下次登录时自动无感升级。
- 登录防爆破限速：同一 IP 对同一邮箱 15 分钟内最多尝试 8 次，同一邮箱全局最多 20 次，登录成功后自动清零。
- 初始化接口 `/api/init/<init_secret>` 使用独立于 `jwt_secret` 的高强度口令（至少 32 位）。
- 全站附带严格安全响应头（CSP、`X-Frame-Options`、HSTS 等）与同源 / 白名单 CORS 策略。

---

## 技术栈

| 模块 | 技术选型 |
|---|---|
| 运行平台 | [Cloudflare Workers](https://developers.cloudflare.com/workers/) |
| 后端框架 | [Hono](https://hono.dev/) + [Drizzle ORM](https://orm.drizzle.team/) |
| 数据与状态 | Cloudflare D1（数据库）、KV（缓存 / 会话）、Durable Objects（WebSocket 实时推送）、R2（附件，可选） |
| 邮件链路 | Email Routing（收信）、Email Sending / [Resend](https://resend.com/)（发信）、`postal-mime`（解析） |
| 前端技术 | React 19、TypeScript、Tailwind CSS v4、Radix UI、Motion、ECharts、Sonner |

---

## 部署到 Cloudflare（全程无需手动创建 D1 / KV）

本项目所有部署方式均已支持 **自动创建并绑定 D1 数据库与 KV 命名空间**，无需手动敲命令建库或复制数据库 ID。你可以任选以下三种方式之一：

- **方式一：GitHub Actions 自动部署（推荐）** —— 适合希望 `git push` 或 `Sync fork` 后自动同步更新、自动升级数据库的场景。
- **方式二：Cloudflare 控制台直连 Git 界面部署** —— 零命令行、无需在 GitHub 填写任何密钥，私人参数全部留在 Cloudflare 控制台。
- **方式三：本地命令行一键部署** —— 适合本地二次开发后直接 `pnpm deploy` 发布。

> **提前准备两组不同的随机密钥**（各至少 32 位，仅含字母、数字或 `._~-`，例如终端运行两次 `openssl rand -hex 32`），分别用作 `jwt_secret`（登录签名密钥）和 `init_secret`（数据库初始化与升级口令，**两者不能相同**）。

---

### 方式一：GitHub Actions 自动部署（`git push` 自动同步更新）

仓库内置 `.github/workflows/deploy-cloudflare.yml`：向 `main` 分支推送代码（或在 Actions 页面手动点击 `Run workflow`）时，会自动完成 **查找或自动创建 D1 与 KV → 构建前端 → 部署 Worker → 加密同步 Secrets → 自动调用 `/api/init` 初始化/升级表结构**。

#### 1. Fork 仓库并准备 Cloudflare API 令牌
1. Fork 本仓库到你自己的 GitHub 账号。
2. 打开 Cloudflare 控制台右上角头像 → **配置文件 / 账户 API 令牌 → 创建令牌**：
   - 账户权限：**Workers 脚本（编辑）**、**Workers KV 存储（编辑）**、**D1（编辑）**、**帐户设置（读取）**
   - 区域权限（如需自动绑定自定义域名）：**Workers 路由（编辑）**、**区域（读取）**、**DNS（编辑）**
3. 复制生成的 **API Token** 与你的 **Cloudflare Account ID**（在 Workers & Pages 概览页右侧可看到）。

#### 2. 配置 GitHub Actions Secrets
进入你 Fork 后的 GitHub 仓库 → **Settings → Secrets and variables → Actions → New repository secret**（请全部添加在 **Secrets** 中，不要放在 Variables）：

| Secret 名称 | 首次全新部署 | 已有线上站点接入 | 说明 |
|---|---|---|---|
| `CLOUDFLARE_API_TOKEN` | **必填** | **必填** | 上一步创建的 Cloudflare API 令牌 |
| `CLOUDFLARE_ACCOUNT_ID` | **必填** | **必填** | Cloudflare 账户 ID |
| `INIT_SECRET` | **必填** | 推荐填写 | 至少 32 位随机口令；填写后每次推送会自动执行数据库增量升级 |
| `JWT_SECRET` | **必填** | 可省（自动保留线上值） | 登录签名密钥（不能含 `? % # / \`，且不能与 `INIT_SECRET` 相同） |
| `DOMAIN` | **必填** | 可省（自动保留线上值） | 收信邮箱域名，JSON 数组格式，如 `["example.com","mail2.com"]` |
| `ADMIN` | **必填** | 可省（自动保留线上值） | 管理员登录邮箱，如 `admin@example.com` |
| `PASSWORD` | **必填** | 可省（自动保留线上值） | 管理员初始密码（仅在管理员账号首次创建时生效） |
| `NAME` | 选填 | 填写原 Worker 名称 | Worker 名称，默认 `k-mail`；未填数据库 ID 时自动查找或创建 `${NAME}-db` 与 `${NAME}-kv` |
| `CUSTOM_DOMAIN` | 选填 | 按需填写 | 自动绑定到 Worker 的网站访问域名，如 `mail.example.com` |
| `D1_DATABASE_ID` / `KV_NAMESPACE_ID` | **无需填写（自动创建）** | 填写原数据库与 KV ID | 仅在接管已有其他名称的 D1 / KV（如从旧版 Cloud-Mail 迁移）时填写 |
| `R2_BUCKET_NAME` / `EMAIL` | 选填 | 选填 | R2 附件存储桶名称 / 填任意非空值启用 Cloudflare Email Sending |

#### 3. 触发部署与后续同步更新
- 打开 GitHub 仓库顶部的 **Actions** → 左侧选择 **🚀 Deploy K-Mail to Cloudflare Workers** → 点击 **Run workflow** 完成首次部署。
- **后续自动更新**：以后每次你向 `main` 分支 `git push` 代码，或在 GitHub 页面点击 **Sync fork → Update branch**，Cloudflare 都会在约 1 分钟内自动完成构建、部署与数据库升级。

---

### 方式二：Cloudflare 控制台直连 Git 界面部署（零命令行）

适合不想配置 GitHub Secrets、希望所有私人变量只保存在 Cloudflare 控制台的用户。仓库根目录的 `wrangler.toml` 已配置好前端构建命令与 D1 / KV 自动创建声明。

1. **Fork 本仓库** 到你的 GitHub 账号（也可直接点击本页顶部的 **Deploy to Cloudflare** 按钮）。
2. 打开 Cloudflare 控制台 → **Compute (Workers & Pages) → Create → Workers → Import a repository (Connect to Git)**，授权并选择你的仓库：
   - **Project name**：填 `k-mail`（或自定义名称）
   - **Path / Build command / Deploy command**：**全部保持默认无需修改**（根目录 `wrangler.toml` 会自动执行构建并自动创建 `k-mail-db` 与 `k-mail-kv`）
   - 点击 **Deploy** 等待首次部署完成。
3. **设置环境变量与密钥**：打开刚创建的 Worker → **Settings → Variables and Secrets**（注意不是 Build variables），添加：

   | 类型 | 名称 | 示例 / 说明 |
   |---|---|---|
   | JSON（或 Text） | `domain` | `["example.com"]`（你的收信邮箱后缀列表） |
   | Text | `admin` | `admin@example.com`（管理员邮箱） |
   | Secret | `password` | 管理员初始登录密码 |
   | Secret | `jwt_secret` | 第一组 32 位以上随机密钥 |
   | Secret | `init_secret` | 第二组**不同的** 32 位以上随机密钥 |

   保存并部署；在同一页的 **Domains & Routes** 中可添加自定义访问域名（如 `mail.example.com`）。
4. **初始化数据库**：在浏览器访问一次：
   ```text
   https://你的自定义域名或 workers.dev 地址/api/init/<你的 init_secret>
   ```
   页面显示 `success` 即完成建表并自动创建好管理员账号，直接用 `admin` + `password` 登录即可。
5. **后续更新**：在 GitHub 点击 **Sync fork → Update branch**（或推送新代码），Cloudflare 会自动拉取并重新构建部署；大版本升级后重新访问一次上面的 `/api/init/<你的 init_secret>` 即可完成表结构升级。

---

### 方式三：本地命令行部署

**环境要求**：Node.js 20+、pnpm 9+。

```bash
# 1. 安装依赖并登录 Cloudflare
pnpm install
pnpm --filter mail-worker exec wrangler login

# 2. 一键构建并部署（首次部署会自动创建并绑定 D1 与 KV，无需手动建库）
pnpm deploy

# 3. 写入敏感密钥（按提示粘贴，不会留在代码仓库里）
cd mail-worker
npx wrangler secret put jwt_secret
npx wrangler secret put init_secret   # 至少 32 位随机串，不能与 jwt_secret 相同
npx wrangler secret put password      # 管理员初始密码
```

再到 Cloudflare 控制台该 Worker 的 **Settings → Variables and Secrets** 填入 `domain`（如 `["example.com"]`）与 `admin`（如 `admin@example.com`），最后浏览器访问一次 `https://你的站点/api/init/<你的 init_secret>` 看到 `success` 即可登录。

> **本地私密配置技巧（`wrangler.local.toml`）**：
> 如果你有固定的线上 Worker 名称、自定义域名或旧数据库 ID，不想写进公开仓库的 `mail-worker/wrangler.toml`，只需复制一份保存为 `mail-worker/wrangler.local.toml`（已在 `.gitignore` 中自动忽略）。运行 `pnpm deploy` 时会自动优先读取 `wrangler.local.toml`。

---

### 从旧版 Cloud-Mail 无损迁移

K-Mail 完全兼容原版 `cloud-mail` 的 D1 数据库与密码格式，无需删库重建，所有用户、邮箱、历史邮件与系统设置均可 100% 保留：

1. **使用方式一（GitHub Actions）迁移**：将 `NAME` 设为原版 Worker 名称，将 `D1_DATABASE_ID` 和 `KV_NAMESPACE_ID` 设为原版正在使用的 D1 与 KV ID，并新增一个 32 位以上的 `INIT_SECRET`，运行工作流即可原地平滑升级（依托 `keep_vars = true`，原有的 `jwt_secret`、`domain`、`admin` 等线上变量全部自动保留）。
2. **使用方式三（本地命令行）迁移**：在 `mail-worker/wrangler.local.toml` 中填入原版 Worker 的 `name`、`custom_domain`、原 `database_id` 与原 KV `id`，执行 `pnpm deploy`，再用 `npx wrangler secret put init_secret -c wrangler.local.toml` 设置初始化口令并访问一次 `/api/init/<init_secret>` 即可。

---

### 配置收信与发信

#### 1. 配置收信（必做，否则收不到外部邮件）
> 注意：**网站访问域名**（如 `mail.example.com`）与**邮箱收信后缀**（如 `@example.com`）是两件事，绑定网站域名后仍需为收信域名开启 Email Routing。

1. 打开 Cloudflare 控制台 → 进入你的域名 → **电子邮件 (Email) → 电子邮件路由 (Email Routing)**，按提示一键添加所需的 MX / TXT DNS 记录并启用。
2. 切到 **路由规则 (Routing rules) → Catch-all 地址**：点击编辑，操作改为 **发送到 Worker (Send to a Worker)**，目标选择刚部署的 Worker（如 `k-mail`），并保存开启。
3. 若 `domain` 中配置了多个域名后缀，对每个域名重复上述两步即可。

#### 2. 配置发信与可选能力（按需）
- **发信**：
  - **Resend（推荐）**：登录 K-Mail 后台 → **管理中心 → 系统设置 → 邮件设置**，填入 Resend API Token。
  - **Cloudflare Email Sending**：在 `wrangler.toml` 中取消 `[[send_email]] name = "email"` 注释（或 GitHub Actions 中设置 `EMAIL=true`）并按 Cloudflare 文档验证发信域。
- **更多功能**：Turnstile 人机验证、GitHub / Google / LinuxDo OAuth2 登录（回调地址填 `https://你的站点域名/login`）、Telegram 机器人推送、Webhook 转发、S3 / R2 附件存储、站点名称与公告等，均可在后台 **系统设置** 中可视化配置。

#### 3. 收信子服务器（可选）
需要把收信分摊到**另一个 Cloudflare 账号**，或接入不在主站账号下的域名时，可以部署仓库里的 [`mail-sub-worker`](mail-sub-worker/README.md)：它只负责收信并暂存，主站按顺序拉取后按本站的收信规则投递（验证码、附件、实时推送都和直接收到的邮件一样）。

1. 按 [`mail-sub-worker/README.md`](mail-sub-worker/README.md) 部署子服务器，设置 `api_token`、`domain`、`main_url`（本站地址），并把子服务器域名的 Catch-all 指向子服务器。
2. 后台 **系统设置 → 邮箱域名 → 收信子服务器** 添加子服务器地址和密钥，测试连接后保存，它的域名就能用来创建邮箱。

主站自动部署不会更新独立子站。要启用批量读取和异常邮件隔离，请将每台子站单独升级到 1.1.0 或更高版本，沿用原来的 D1 绑定。旧版子站遇到导入失败仍会暂停该节点的同步。

> 和主站在同一个 Cloudflare 账号时，请给子服务器绑定自定义域名（`workers.dev` 地址之间的请求会被 Cloudflare 拦截）。主站平时靠子服务器的通知、打开收件箱和每小时的定时任务拉取；如果子服务器通知不到主站，可以在主站的 `crons` 里加一项 `"* * * * *"`，每分钟只做子服务器同步。

---

## 本地开发

```bash
# 1. 安装全部子项目依赖
pnpm install

# 2. 按需编辑 mail-worker/wrangler-dev.toml 中的 [vars]（本地默认管理员 admin@example.com）

# 3. 启动本地 Worker 后端（http://127.0.0.1:8787，自动使用本地模拟 D1 / KV）
pnpm dev:worker

# 4. 首次启动在浏览器访问一次本地初始化地址（看到 success 即可）：
#    http://127.0.0.1:8787/api/init/local-dev-init-secret-7f3a9c1e5b2d48a6

# 5. 另开终端启动前端开发服务器（http://localhost:3001，支持热更新）
pnpm dev:web
```

**本地模拟投递收信测试**：
```bash
curl -X POST "http://127.0.0.1:8787/cdn-cgi/handler/email?from=test@demo.com&to=admin@example.com" \
  --data-binary @test.eml
```

### 常用脚本

| 命令 | 说明 |
|---|---|
| `pnpm dev:worker` | 启动后端本地开发服务（`wrangler dev`） |
| `pnpm dev:web` | 启动 React 前端开发服务器（端口 `3001`） |
| `pnpm build` | 构建前端生产包到 `mail-worker/dist` |
| `pnpm test` | 运行后端单元测试（Vitest） |
| `pnpm --filter mail-web typecheck` | 运行前端 TypeScript 类型检查 |
| `pnpm deploy` | 构建前端并部署 Worker（优先读取 `mail-worker/wrangler.local.toml`） |

---

## 目录结构

```text
k-mail
├── wrangler.toml               # 根目录配置（供 Cloudflare 连接 Git 界面部署自动创建 D1/KV）
├── .github/workflows/
│   └── deploy-cloudflare.yml   # GitHub Actions 自动建库、部署与数据库升级工作流
├── mail-worker/                # 后端（Cloudflare Worker），同时托管前端静态资源
│   ├── src/
│   │   ├── api/                # Hono 接口路由
│   │   ├── service/            # 核心业务逻辑
│   │   ├── entity/             # Drizzle ORM 数据表定义
│   │   ├── email/              # Email Routing 收信解析与转发
│   │   ├── websocket/          # Durable Object (MailHub) 实时推送
│   │   ├── security/           # 鉴权、安全响应头与防爆破限速
│   │   ├── init/               # 数据库初始化与版本平滑迁移
│   │   └── index.js            # Worker 入口（fetch / email / scheduled）
│   ├── wrangler.toml           # 命令行生产部署通用模板（不含私密 ID，自动创建 D1/KV）
│   ├── wrangler.local.toml     # [Git 已忽略] 个人线上站点私密绑定配置（可选）
│   └── wrangler-dev.toml       # 本地开发配置
├── mail-sub-worker/            # 收信子服务器（可选）：只收信暂存，由主站增量拉取
├── mail-web/                   # React 19 液态玻璃新前端（构建输出至 mail-worker/dist）
│   ├── public/                 # 应用图标与 Favicon 静态资源
│   └── src/
│       ├── components/         # 工作台、动态登录页、邮件详情、多主题弹窗
│       ├── components/admin/   # 管理后台与二级系统设置独立子页面
│       ├── components/auth/    # Turnstile 人机验证、OAuth2、站点公告
│       └── lib/                # API 客户端、12 套主题引擎、国际化、工具函数
└── mail-vue/                   # 原版旧 Vue 前端（仅作历史参考保留）
```

## 致谢与许可证

- 感谢 [cloud-mail](https://github.com/maillab/cloud-mail) 提供的优秀后端架构基础，部署文档设计同时参考了 [Xi-Mail](https://xi-mail-docs.azx.us/guide/deploy)。
- 本项目基于 [MIT](LICENSE) 许可证开源。
