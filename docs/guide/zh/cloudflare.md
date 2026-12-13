---
title: 部署到 Cloudflare。
summary: 在你自己的 Cloudflare 账号上，用两个 Worker 运行你自己的 Breaker Delta。
updated: 2026-12-13
group: self-hosting
order: 24
---

## 你会得到什么

流水线（`bd-pipeline`）和站点（`bd-web`）作为两个 Worker 运行，配一个 D1 数据库和一个 R2 存储桶。运行的代码和你电脑上的程序相同。

## 开始之前

> [!WARNING]
> **这需要 Workers Paid 方案。** 一次完整运行超出免费方案在子请求、CPU 时间和数据库写入上的限制，而且你是从一次失败的运行里发现的，不是在部署时。不想付费，就用[你电脑上的程序](running.md)。

- **一个 Workers Paid 方案的 Cloudflare 账号。**
- **开通 R2**：在控制台打开一次 R2 并接受它的方案。
- **一个 `workers.dev` 子域名**：打开一次 Workers & Pages 并选一个。
- **git** 和 [Bun](https://bun.sh)。

下面的命令都在克隆仓库的根目录运行。

## 1. 获取代码并登录

```sh
git clone https://github.com/daiyanze/breaker-delta.git
cd breaker-delta
bun install
bun x --bun wrangler login
bun x --bun wrangler whoami
```

如果想保留你的修改或从 GitHub Actions 部署，先 fork 仓库。在没有浏览器的机器上，创建一个有 Workers Admin、D1 Edit、Workers R2 Storage Edit 和 Account Settings Read 权限的账号 API 令牌，设置 `CLOUDFLARE_API_TOKEN` 和 `CLOUDFLARE_ACCOUNT_ID` 来代替 `login`。

## 2. 创建数据库和存储桶

```sh
bun x --bun wrangler d1 create bd-content
bun x --bun wrangler d1 create bd-private
bun x --bun wrangler r2 bucket create bd-blobs
bun x --bun wrangler d1 list --json | bun scripts/use-database.ts
```

`bd-content` 存站点显示的内容；`bd-private` 存邮件订阅名单，站点从不读它。如果 `d1 create` 问要不要把数据库加进配置文件，回答 no：最后一行会把两个数据库的 ID 写进 Worker 的 `wrangler.jsonc`。这个改动只留在你自己的 fork 里。

## 3. 创建数据表

```sh
(cd apps/pipeline && bun x --bun wrangler d1 migrations apply bd-content --remote)
(cd apps/pipeline && bun x --bun wrangler d1 migrations apply bd-private --remote)
```

## 4. 部署两个 Worker

先把 `apps/pipeline/wrangler.jsonc` 里的 `SITE_ORIGIN` 设为你的站点地址，在有自己的域名之前就是 `https://bd-web.<subdomain>.workers.dev`。邮件里的链接用它；仓库里写的是本项目自己的站点。

两个 Worker 互相绑定，而 Cloudflare 拒绝绑定一个还不存在的 Worker，所以第一次部署先放一个占位站点：

```sh
bun x --bun wrangler deploy scripts/deploy/web-placeholder.js --name bd-web --compatibility-date 2026-11-01
(cd apps/pipeline && bun x --bun wrangler deploy)
(cd apps/web && bun x --bun wrangler deploy)
```

每个账号只需要放一次占位站点。流水线每 15 分钟检查一次是否该运行，所以第一次运行会在 15 分钟内开始。在 `https://bd-pipeline.<subdomain>.workers.dev/health` 检查，然后打开 `https://bd-web.<subdomain>.workers.dev/`。

## 5. 打开 desk

在 Cloudflare 上，desk 的默认登录方式谁都进不去。最简单的是密码：

```sh
(cd apps/web && bun x --bun wrangler secret put DESK_SIGN_IN)
(cd apps/web && bun x --bun wrangler secret put DESK_PASSWORD)
```

第一个提示输入 `password`，第二个输入一个长密码。其他方式见 [desk](desk.md) 页面。然后打开 `/admin`，完成首次设置。

## 6. 配一个模型

归组已经在 Workers AI 上运行，用账号的免费额度，不需要密钥。摘要至少要给流水线设置一个密钥 secret：

```sh
(cd apps/pipeline && bun x --bun wrangler secret put GEMINI_API_KEY)
```

[模型](models.md)说明了模型链和其他密钥。

## 可选的 secret

每个都会打开流水线上的一个路由，请求需带 `Authorization: Bearer <value>`：

- `PROBE_TOKEN`：`/__tick`（立即开始一次运行）和 `/__probe`（每个来源能否访问）。
- `REPORT_TOKEN`：`/__report`，运行次数、模型用量和未处理的告警。

在 `apps/pipeline` 下用 `bun x --bun wrangler secret put <name>` 设置。

## 邮件

完成下面的步骤之前，不会发任何邮件，订阅表单也会被拒绝。命令在 `apps/pipeline` 下运行。

邮件订阅名单的数据库 `bd-private` 已经在第 2、3 步建好。设置签名订阅链接的 secret，只设一次（换新的会让已经发出的所有链接失效），以及接收告警的地址：

```sh
openssl rand -base64 32 | bun x --bun wrangler secret put SUBSCRIBE_SECRET
bun x --bun wrangler secret put ALERT_EMAIL
```

然后：

1. 在 Cloudflare 的 Email Sending 里验证一个发信域名。流水线已经在 `apps/pipeline/wrangler.jsonc` 里以 `EMAIL` 绑定它；确认那里的 `SITE_ORIGIN` 是站点的公开地址。
2. 再部署一次流水线。在 desk 的设置里把 `mailDelivery` 设为 `cloudflare`，`mailFromAddress` 设为已验证域名下的地址。
3. 用你自己的地址订阅，确认邮件能收到。

## 更新

```sh
git pull
bun install
(cd apps/pipeline && bun x --bun wrangler d1 migrations apply bd-content --remote)
(cd apps/pipeline && bun x --bun wrangler d1 migrations apply bd-private --remote)
(cd apps/pipeline && bun x --bun wrangler deploy)
(cd apps/web && bun x --bun wrangler deploy)
```

迁移只会添加表、列和索引，所以在部署新代码之前先应用迁移，正在运行的 Worker 照常工作。如果 `git pull` 在 `wrangler.jsonc` 里报冲突，保留你的数据库 ID。

## 用 GitHub Actions 部署

在 fork 里，`.github/workflows/deploy.yml` 会在每次推送到 `main` 时做同样的事：运行检查、应用 `bd-content` 的迁移、部署 Worker。要用它：

1. 按第 1 步创建一个 API token，并在 fork 的设置里建一个名为 `production` 的 environment，放两个 secret：`CLOUDFLARE_API_TOKEN` 和 `CLOUDFLARE_ACCOUNT_ID`。
2. 把第 2 步和第 4 步对 `wrangler.jsonc` 的改动提交到 `main`。
3. 删掉 “Deploy landing” 和 “Deploy docs” 两步：它们部署的是本项目自己的落地页和文档，一个实例用不到。

这个 workflow 不应用 `bd-private` 的迁移。每次升级后，手动运行“更新”里的那一行；没有新迁移时它什么也不改。

## 你自己的域名

在 `apps/web/wrangler.jsonc` 里加一条路由，例如 `"routes": [{ "pattern": "news.example.com", "custom_domain": true }]`，域名要在同一个账号下，然后重新部署 `bd-web`。再把 `apps/pipeline/wrangler.jsonc` 里的 `SITE_ORIGIN` 改成新地址并部署 `bd-pipeline`，邮件里的链接才会用它。

## 出问题时

- **第一次部署流水线时出现 `Worker bd-web does not exist`**：先部署占位站点，即第 4 步的第一行。
- **`database ... could not be found`**：配置里还是别的账号的数据库。运行第 2 步的最后一行。
- **那一行报 `this account has no database named bd-private`**：创建它，即第 2 步的第二行。
- **站点返回 503 “bd-web is being set up”**：占位站点还在。部署 `apps/web`。
- **没有浪，`/health` 里也没有 `lastRun`**：还没有运行结束。等到下一个整刻钟，或者设置 `PROBE_TOKEN` 并调用 `/__tick`。
- **`stored settings are invalid`**：某个设置超出了范围。在 desk 里改回原来的值。
