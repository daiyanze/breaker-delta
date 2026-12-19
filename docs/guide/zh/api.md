---
title: 读取 API。
summary: 每个站点在 /api/v1 提供的 JSON、它的订阅源，以及读取的限制。
updated: 2026-12-19
nav: 读取 API
group: reference
order: 30
---

## 它提供什么

每个站点都把生成页面所用的数据以 JSON 提供在 `/api/v1`。它只读：只回应 GET 和 HEAD，其他方法得到 405。不需要任何密钥。

| 路径 | 内容 |
| --- | --- |
| `/api/v1/board` | 当前这一期：所有还在的浪（从高到低）和今天形成的浪 |
| `/api/v1/topics/<slug>` | 一个话题：它的回波、各语言的摘要和浪的历史 |

slug 是话题页地址的最后一段：`/topic/<slug>`。

## 数据结构

返回的就是页面所用的读取模型，原样不动，所以 API 和站点永远一致。结构是仓库里的 Zod schema，在 [packages/contracts/src/read.ts](https://github.com/daiyanze/breakerdelta/blob/main/packages/contracts/src/read.ts)；TypeScript 类型由它们推导出来。

API 没有语言前缀：一条摘要会带上站点所写的每一种语言。回波的标题保持来源发布时的样子。

榜上的浪、早期信号和话题都带 `event` 字段：话题作为 radar 事件的状态，由代码计算。`state` 是 `echo`（回声）、`resonance`（共鸣）、`wave`（浪）、`ebb`（退潮）、`closed`（关闭）之一；`early` 是早期分（0 到 100），`heat` 是当前热度，`leadHours` 是从首次发现到第一家主流媒体报道的小时数，`toWaveHours` 是到成浪的小时数，`rising` 表示浪是否在快速增加参与者。站点设置 `waveAlgorithm` 为 `radar` 之前，它是 `null`。设为 `radar` 后，早期信号就是处于共鸣的话题，按早期分从高到低排列。

## 错误和限制

错误是只有一个字段 `error` 的 JSON：

```json
{
  "error": "not found"
}
```

- **404**：没有这个路径，或没有这个 slug 的话题。
- **405**：用了 GET 或 HEAD 以外的方法。
- **429**：请求太多。默认每个客户端每分钟可以请求 60 次（设置 `apiRateLimit`）；回应的 `Retry-After` 头说明要等几秒。在 Cloudflare 上，整个边缘网络还有第二道限制。

API 不发送 CORS 头，所以别的网站上的页面不能在浏览器里读取它。请从服务器、脚本或 agent 读取。

## MCP

每个站点同时也是一个 MCP 服务器，地址是 `/mcp`：在聊天或 IDE 里的 agent 可以用工具读取，不必抓取页面。它是只读的，不需要密钥，和 API 共用同一个频率限制。

```json
{
  "mcpServers": {
    "breaker-delta": {
      "type": "http",
      "url": "https://ai-tech.breakerdelta.com/mcp"
    }
  }
}
```

| 工具 | 提供什么 |
| --- | --- |
| `get_board` | 现在涨起的浪，从高到低，以及早期信号 |
| `get_topic` | 按 slug 取一个话题：它的摘要和构成它的回波 |
| `search` | 按词搜索浪、近 14 天的回波和来源组 |

每个工具都接受 `language`，决定标题、摘要和链接的语言。服务器支持 MCP 2026-07-28（无握手：`server/discover`，然后任意请求），也支持以 `initialize` 开始的更早版本。想在连接前了解它的客户端，可以读 `/mcp/server-card` 上的服务器卡片。

## 订阅源和其他文件

- `/feed.xml`：新浪的 Atom 订阅源，每种语言一个（`/zh-hans/feed.xml`、`/ja/feed.xml`）。
- `/llms.txt`：写给语言模型的说明：站点是什么、各部分在哪里。
- `/openapi.json`：API 的契约，OpenAPI 3.1，由回应所通过的同一套 schema 生成。
- `/.well-known/ai-catalog.json`：列出这些文件的 AI Catalog，供 agent 使用。
- `/sitemap.xml` 和 `/robots.txt`。

每个页面都在 head 和 `Link` 响应头里写明 `llms.txt`、OpenAPI 文档和 AI Catalog，agent 落在任何一页都能找到它们。

想在浪形成时收到通知而不去读 API，可以用邮件订阅（[持续关注](following.md#the-email)）。
