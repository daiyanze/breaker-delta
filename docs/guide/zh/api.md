---
title: 读取 API。
summary: 每个站点在 /api/v1 提供的 JSON、它的订阅源，以及读取的限制。
updated: 2026-12-13
nav: 读取 API
group: reference
order: 30
---

## 它提供什么

每个站点都把生成页面所用的数据以 JSON 提供在 `/api/v1`。它只读：只回应 GET 和 HEAD，其他方法得到 405。不需要任何密钥。

| 路径 | 内容 |
| --- | --- |
| `/api/v1/board` | 当前这一期：所有还在的浪（从高到低）、今天形成的浪、正在回落的浪，以及到期和已判定的检验 |
| `/api/v1/changes` | 最近的变化：浪形成、上涨、摘要更新、更正、撤回、判定、浪平息 |
| `/api/v1/topics/<slug>` | 一个话题：它的回波、各语言的摘要、浪的历史和它的检验 |
| `/api/v1/record` | 战绩：每一项检验、它的判定和命中率 |

slug 是话题页地址的最后一段：`/topic/<slug>`。

## 数据结构

返回的就是页面所用的读取模型，原样不动，所以 API 和站点永远一致。结构是仓库里的 Zod schema，在 [packages/contracts/src/read.ts](https://github.com/daiyanze/breaker-delta/blob/main/packages/contracts/src/read.ts)；TypeScript 类型由它们推导出来。

API 没有语言前缀：一条摘要会带上站点所写的每一种语言。回波的标题保持来源发布时的样子。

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

## 订阅源和其他文件

- `/feed.xml`：新浪的 Atom 订阅源，每种语言一个（`/zh-hans/feed.xml`、`/ja/feed.xml`）。
- `/llms.txt`：写给语言模型的说明：站点是什么、各部分在哪里。
- `/sitemap.xml` 和 `/robots.txt`。

想在浪形成时收到通知而不去读 API，可以用邮件订阅（[持续关注](following.md#the-email)）。
