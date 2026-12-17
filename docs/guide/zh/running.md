---
title: 运行。
summary: 用一个下载的文件，在你的电脑上运行你自己的 Breaker Delta。
updated: 2026-12-11
nav: 运行
group: self-hosting
order: 20
---

## 两种运行方式

Breaker Delta 在两个地方运行同一份代码：

- **在你的电脑上**（本地模式）：一个程序同时运行流水线和站点。流水线扫描来源、把结果存进 SQLite 数据库，站点显示它找到的内容。不需要云账号。本页讲的就是这种方式。
- **在 Cloudflare 上**：在你自己的账号里跑两个 Worker、一个 D1 数据库和一个 R2 存储桶。见[部署到 Cloudflare](cloudflare.md)。

想在别人也能访问的服务器上运行，以及从第一次启动到升级的完整流程，见[自部署](self-hosting.md)。

跑起来之后，在 [desk](desk.md) 里完成设置；[设置](settings.md)列出了你能改的所有项；[模型](models.md)说明摘要由谁来写。

## 下载并启动

[Releases 页面](https://github.com/daiyanze/breakerdelta/releases)上的每个版本都为每种系统附带一个文件，下载最新的即可（v1.0.0 和 v1.1.0 是事后补记的，没有附带文件）：

- `breakerdelta-macos-arm64.tar.gz`：Apple 芯片的 Mac；
- `breakerdelta-linux-x64.tar.gz`：Linux；
- `breakerdelta-windows-x64.tar.gz`：Windows。

每个文件里是一个独立的程序，不需要另外安装任何东西。解压后在终端里启动：

```sh
tar -xzf breakerdelta-macos-arm64.tar.gz
./breakerdelta
```

Windows 上的程序是 `breakerdelta.exe`；Windows 10 及以上的 PowerShell 自带 `tar`。

macOS 版没有签名。如果浏览器下载后 macOS 拒绝打开，清除一次隔离标记即可：`xattr -d com.apple.quarantine ./breakerdelta`。

## 启动了什么

程序会打印出各部分的位置：

- **站点**：http://127.0.0.1:8788。
- **desk**：http://127.0.0.1:8788/admin。在同一台电脑上打开不需要密码。
- **流水线**：http://127.0.0.1:8787。它的 `/health` 给出上一次运行的状态。

两者都只监听 127.0.0.1，局域网里的其他机器访问不到。Ctrl+C 停止程序；它会等正在进行的运行结束，再按一次 Ctrl+C 立即停止。

第一次运行会等你在 desk 上完成设置：谁能打开 desk、站点叫什么、谁来写摘要、读取哪些来源，然后是第一次扫描。之后默认每 60 分钟运行一次（设置 `runIntervalMinutes`）。头版会随着运行找到浪而填满；第一次运行结束前是空的。

## 数据存在哪里

下载的程序把数据存在你的用户数据目录里，所以不论从哪个目录启动，重启后数据都在：

- macOS：`~/Library/Application Support/breakerdelta`
- Linux：`$XDG_DATA_HOME/breakerdelta`，否则 `~/.local/share/breakerdelta`
- Windows：`%LOCALAPPDATA%\breakerdelta`

改名之前的版本用的目录叫 `breaker-delta`；如果这个目录在、`breakerdelta` 不在，程序会继续用它。

设置 `BD_DATA_DIR` 可以放到别处。这个目录里有 `content.db`（站点显示的内容）、`private.sqlite`（邮件订阅名单）、`keys.env`（密钥，只有你能读）和生成的分享卡片。删除 `keys.env` 会让已经发出的所有订阅链接失效。要从头开始，先停掉程序再删除这个目录。

## 升级

1. 用 Ctrl+C 停止程序，等它退出。
2. 把数据目录复制到安全的地方。升级只会往数据库里添加内容，但旧版本没有在新数据库上测试过，所以这份副本是回退的办法。
3. 把新版本解压，覆盖旧程序。
4. 像之前一样、用同一个数据目录启动。它会补上数据库缺少的部分，并记录 `applied migrations: ...`。失败的迁移会回滚，程序停止，数据库保持原样。

## 从源码运行

有 [Bun](https://bun.sh) 和 git 的话，可以从克隆的仓库运行同样的东西：

```sh
git clone https://github.com/daiyanze/breakerdelta.git
cd breakerdelta
bun install
bun run local
```

从源码运行时，数据存在启动目录下的 `.bd-data/` 里。`bun run build:local` 会把可下载的程序构建到 `dist/breakerdelta`。

## 环境变量

都是可选的，只在启动时读取一次。

- `BD_DATA_DIR`：数据目录。
- `BD_PORT`（8787）和 `BD_WEB_PORT`（8788）：流水线和站点的端口。
- `BD_SOURCES`：设为 `fixtures` 时读取每个来源录好的样本，不联网。
- `MODEL_DRIVER`：设为 `fake` 时使用假模型，它写的文字带 `[fake]` 标记。
- `READ_SOURCE`：设为 `fixtures` 时站点显示内置的样本数据，在你自己的运行还没找到内容时也能看到每个页面。
- `BD_BRIDGE_COMMAND`：模型桥接运行的 agent。见[模型](models.md)。
- 每个提供方的密钥，用它的 `apiKeyRef` 给出的名字，例如 `GROQ_API_KEY`。
- `PROBE_TOKEN`：打开流水线上的 `/__tick`（立即开始一次运行），请求需带 `Authorization: Bearer <token>`。
- `REPORT_TOKEN`：用同样方式打开 `/__report`，显示运行次数、模型用量和未处理的告警。
- `SMTP_HOST`、`SMTP_PORT`、`SMTP_USER`、`SMTP_PASSWORD`：邮件服务器，也可从 `keys.env` 读取。只有在设置里把 `mailDelivery` 设为 `smtp` 并填好 `mailFromAddress` 后才会发信。
- `ALERT_EMAIL`：邮件开启后，告警发到这个地址。

程序无法使用的值会让它以退出码 2 停止，并打印一行原因。

## 出问题时

- **头版是空的。** 还没有运行结束，或者设置没完成，或者上一次运行没找到浪。流水线的 `/health` 给出上一次运行。
- **`Failed to start server. Is port 8788 in use?`** 另一份副本还在运行。停掉它，或者换端口启动：`BD_PORT=9787 BD_WEB_PORT=9788 ./breakerdelta`。
- **一次运行以 `failed` 结束。** 某一步连续失败了 3 次（设置 `stepMaxAttempts`）。这个时段不会再跑，下一个时段会。desk 的“扫描”标签页会写出是哪一步。
- **没有话题也没有浪。** 没有模型能把回波归入话题，desk 的“设置”标签页会提示。见[模型](models.md)。
- **`stored settings are invalid`。** 某个设置超出了范围。在 desk 的“设置”标签页里改回原来的值。
