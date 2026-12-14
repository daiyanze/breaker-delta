---
title: 自部署。
summary: 运行你自己的 Breaker Delta，从选在哪里运行到长期维护。
updated: 2026-12-11
nav: 总览
group: self-hosting
order: 19
---

## 你运行的是什么

一个 Breaker Delta 实例由共用一个数据库的两部分组成：

- **流水线**：默认每小时扫描一次来源，把回波归组成话题，判定哪些话题是浪，写摘要并发送邮件。只有它会写入数据。
- **站点**：头版、话题页、订阅源、`/api/v1` 的只读 API，以及 `/admin` 的 desk，你在 desk 里设置实例。

实例的一切行为都由设置决定，在 desk 里修改。除非你想新增一个来源组，否则不需要改代码。

## 选在哪里运行

- **在你自己的电脑上**：下载一个文件并启动。不需要账号，也不用付费。电脑开着它就在运行，站点只给你自己看。见[运行](running.md)。
- **在你自己维护的服务器上**：同一个文件放到一台一直开着的机器上，前面加一个 Web 服务器，让别人也能看站点。见下面的“在服务器上”。
- **在 Cloudflare 上**：在你自己的账号里跑两个 Worker、一个 D1 数据库和一个 R2 存储桶，需要 Workers Paid 方案。不用自己维护运行，站点一开始就是公开的。见[部署到 Cloudflare](cloudflare.md)。

三种方式运行同一份代码和同一个 desk。可以先在电脑上跑，以后再迁移：设置是每个实例各自保存的，在新实例上重新设置一遍即可。

## 按顺序的步骤

1. 启动实例：[运行](running.md)或[部署到 Cloudflare](cloudflare.md)。
2. 打开 `/admin` 的 desk，完成首次设置：谁能打开 desk、站点叫什么、谁来写摘要、读哪些来源，然后是第一次扫描。见 [desk](desk.md)。
3. 给它配一个写摘要的模型，或者只用标题运行。归组也需要模型；在 Cloudflare 上它用 Workers AI，不需要 key。见[模型](models.md)。
4. 改成你自己的：见下一节的设置。
5. 想让读者订阅，就打开邮件。见下面的“邮件”。
6. 长期维护：升级、备份和告警，在本页最后。

## 改成你自己的

在 desk 的设置里先看这几项。每一项的说明都在[设置](settings.md)里。

- `siteName`：页面标题、刊头和邮件里的名字。
- `timeZone`：一天从哪里开始、到哪里结束，以及邮件什么时候发出。
- `languages`：站点的语言，也是摘要用的语言。语言越少，模型调用越少。
- `canonicalOrigin`：站点的公开地址，例如 `https://news.example.com`。分享卡片用它，搜索引擎只在这个地址收录站点（不设置时不收录任何页面），来源也会把它看作你的联系地址。
- `sourceRepository`：页脚 GitHub 链接指向哪里。如果你运行的是改过的代码，指向你的 fork；留空则不显示这个链接。
- `docsUrl`：给读者的文档，在页脚链接；留空则不显示。
- `privacyEmail` 和 `correctionsEmail`：隐私页和条款页给读者的地址。打开邮件时两个都要设。
- `keywordsInclude` 和 `keywordsExclude`：把回波收窄到你关心的主题。
- `waveThreshold`：一个话题要有多少个独立来源一致才算浪。
- 设置下方的来源组：关掉你不需要的。

## 邮件

读者可以订阅早间版和周刊。邮件默认关闭，要你自己打开：

- **在电脑或服务器上**：设置 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USER` 和 `SMTP_PASSWORD`（见[运行](running.md)），然后在 desk 里把 `mailDelivery` 设为 `smtp`，并设置 `mailFromAddress`。
- **在 Cloudflare 上**：用 Cloudflare 的 Email Sending，按[部署到 Cloudflare](cloudflare.md)的“邮件”一节设置，然后把 `mailDelivery` 设为 `cloudflare`，并设置 `mailFromAddress`。

之后 desk 的邮件标签页可以发测试邮件、预览下一期。也请设置 `privacyEmail`：隐私页会告诉订阅者去哪里要回自己的数据。

## 在服务器上

下载的程序只监听 127.0.0.1。要让别人看到站点，就在服务器上运行它，并在站点端口 8788 前面放一个 Web 服务器。不要暴露流水线的端口 8787。用 Caddy 的话，它还会自动申请证书：

```
news.example.com {
	reverse_proxy 127.0.0.1:8788
}
```

desk 的默认登录方式“仅本机”会拒绝经过 Web 服务器来的请求。启动之前先设密码：`DESK_SIGN_IN=password` 和 `DESK_PASSWORD`（见 [desk](desk.md)）。

要让它一直运行，交给系统来启动。下面是一个 systemd unit，程序放在 `/opt/breaker-delta`，数据放在 `/var/lib/breaker-delta`：

```ini
[Unit]
Description=Breaker Delta
After=network-online.target

[Service]
ExecStart=/opt/breaker-delta/breaker-delta
Environment=BD_DATA_DIR=/var/lib/breaker-delta
Environment=DESK_SIGN_IN=password
EnvironmentFile=/etc/breaker-delta.env
Restart=on-failure
TimeoutStopSec=600

[Install]
WantedBy=multi-user.target
```

把 `DESK_PASSWORD` 和模型的 key 写进 `/etc/breaker-delta.env`，只让 root 可读。停止服务和按 Ctrl+C 一样：正在进行的运行可以先跑完，最多等 `TimeoutStopSec`。然后把 `canonicalOrigin` 设为公开地址。

## 长期维护

- **升级。** 新版本在 [Releases 页面](https://github.com/daiyanze/breaker-delta/releases)上。在电脑或服务器上，按[运行](running.md)里的“升级”做；在 Cloudflare 上，按[部署到 Cloudflare](cloudflare.md)里的“更新”做。升级只会往数据库里添加东西，你改过的设置会保留。
- **备份。** 在电脑或服务器上，停掉程序后复制数据文件夹。在 Cloudflare 上，D1 保留 30 天的历史可以恢复（`wrangler d1 time-travel`），`bun x --bun wrangler d1 export bd-content --remote --output backup.sql` 可以导出一份自己保存。
- **它在运行吗？** 流水线的 `/health` 给出最近一次运行。desk 的扫描标签页有每次运行和其中出了什么问题。
- **告警。** 打开邮件后设置 `ALERT_EMAIL`，运行停下来（设置 `alertMissedRuns`）或者判定等你太久时，会给你发邮件。
- **判定。** 浪形成 14 天后，它的检验到期，模型提出一个判定。只有你在 desk 里确认后才会发布。
