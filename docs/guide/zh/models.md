---
title: 模型。
summary: 谁来归组回波、写摘要，以及怎样给站点配一个模型。
updated: 2026-12-11
group: self-hosting
order: 23
---

## 模型在这里做什么

语言模型做三件事，每件都有自己的提供方链：

- **归组**（`assignProviders`）：每条新回波属于哪个话题。没有它就不会形成话题，也就没有浪。
- **摘要**（`summarizeProviders`）：每个浪的摘要、翻译和检验。
- **判定**（`reviewProviders`）：为到期的检验提出结果。默认为空。

模型从不决定一个话题是不是浪、浪高和排名，也从不写站点显示的链接：这些都由代码完成。模型只在没有工具的调用里看到抓取来的文字。

## 模型链

一条链是一组按顺序尝试的提供方：一个失败或没有密钥时，就问下一个。每个提供方可以是任何支持 OpenAI chat API 的端点：

```json
{
  "name": "groq",
  "baseUrl": "https://api.groq.com/openai/v1",
  "model": "openai/gpt-oss-120b",
  "apiKeyRef": "GROQ_API_KEY"
}
```

- `name`：站点在摘要旁显示的写作者名字。
- `baseUrl` 和 `model`：请求发往哪里，用哪个模型。
- `apiKeyRef`：存放密钥的环境变量或 secret 的名字。密钥本身从不存进设置。

所有提供方都缺密钥的链会被跳过，desk 的“设置”标签页会提示。

## 默认模型链

新安装从这些开始：

- **归组**：Workers AI `@cf/openai/gpt-oss-120b`，然后 Groq `openai/gpt-oss-120b`，然后 DeepSeek `deepseek-flash`。
- **摘要**：Gemini `gemini-flash-lite-latest`，然后 DeepSeek `deepseek-flash`，然后 Groq `openai/gpt-oss-120b`。

Workers AI 在 Cloudflare 上通过 Worker 自己的绑定运行，不需要密钥；在你的电脑上会被跳过。其他提供方从 `GROQ_API_KEY`、`GEMINI_API_KEY` 和 `DEEPSEEK_API_KEY` 读取密钥。设置其中任何一个，那个提供方就加入它所在的链。一个密钥都没有时，本地站点不调用任何模型：你会得到回波，但没有话题和浪。

免费额度经常变化，依赖之前请先看提供方的控制台。desk“设置”标签页里的“使用默认模型链”会恢复这些链。

## 密钥

在你的电脑上，把密钥放进启动程序时的环境变量里，或者在首次设置里输入，它会保存在数据目录的 `keys.env` 里。在 Cloudflare 上，把它设为流水线 Worker 的 secret：

```sh
(cd apps/pipeline && bun x --bun wrangler secret put GROQ_API_KEY)
```

密钥只会发往它自己提供方的地址，所以 desk 的编辑改了模型链也没法把它发到别处。要使用上面四个以外的提供方，在站点运行的地方设置 `BD_PROVIDER_KEYS`，写成用逗号分隔的 `NAME=host`，例如 `BD_PROVIDER_KEYS=OPENROUTER_API_KEY=openrouter.ai`。

## 在你的电脑上用自己的 agent

本地程序可以启动一个小桥接，每次模型调用都运行一次 agent 命令行，并关掉它的工具。不花 API 额度，也不需要密钥。以 Claude Code 为例：

```sh
BD_BRIDGE_COMMAND='["claude","--print","--tools","","--strict-mcp-config","--setting-sources","","--disable-slash-commands","--no-session-persistence"]' ./breaker-delta
```

程序会拒绝缺少这些参数的 `claude` 命令；其他命令它无法检查，会给出警告。日志随后显示 `model bridge http://127.0.0.1:8789/v1`。在 desk 的“设置”标签页里把桥接放在两条链的第一位：

```json
[
  {
    "name": "bridge",
    "baseUrl": "http://127.0.0.1:8789/v1",
    "model": "local-agent"
  }
]
```

桥接调用超过 120 秒会被停止（`BD_BRIDGE_TIMEOUT_SECONDS`）。agent 只能看到程序传给它的变量；`BD_BRIDGE_ENV` 可以再指定一些，用逗号分隔。

## 托管站点的任务队列

Cloudflare 上的站点可以把摘要交给你的电脑：任务队列。把 `{ "name": "local-agent", "baseUrl": "queue://local", "model": "local" }` 放在 `summarizeProviders` 第一位，在流水线 Worker 上设置 secret `BD_JOBS_TOKEN`，然后在你电脑上的克隆里运行 `bun run jobs`，它的环境里要有同一个令牌、流水线地址（`BD_JOBS_URL`）、桥接命令，以及流水线在 Access 后面时用的 Cloudflare Access 服务令牌（`BD_JOBS_ACCESS_ID`、`BD_JOBS_ACCESS_SECRET`）。是你的电脑去取任务，托管的流水线从不调用它。默认 30 分钟内没人回答的任务会交给链上后面的提供方（设置 `queueFallbackMinutes`）。用个人订阅这样做之前，请先查看你的 agent 提供方的条款。

同一个队列也可以把新回波归组到话题。把同一项也放在 `assignProviders` 第一位，`bun run jobs` 就会两种任务都回答。两条链都以队列开头时，只要你的电脑跟得上，托管站点不调用任何模型 API。代价是时间：回波要比托管模型晚一轮才归进话题，浪也晚一轮形成。

在 Mac 上，`sh apps/local/launchd/install.sh` 会把 `bun run jobs` 装成 LaunchAgent：登录后启动，停了会自动重启。先把上面的变量写进 `~/.config/bd/jobs.env`（`chmod 600`，放在克隆之外）；脚本会检查这个文件、先取一次任务，再启动。日志在 `~/Library/Logs/bd-jobs.log`，`sh apps/local/launchd/install.sh uninstall` 可以移除。Mac 睡眠时，任务过了 `queueFallbackMinutes` 会交给链上后面的提供方。
