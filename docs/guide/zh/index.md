---
title: Breaker Delta 文档。
summary: 怎么看 Breaker Delta，以及怎么运行你自己的一份。
updated: 2026-12-13
nav: 简介
group: start
order: 0
cards: reading running self-hosting desk
---

## 这里有什么

Breaker Delta 从很多来源收集回波，把它们归成话题，当足够多的独立来源都在报道一个话题时，就把它标成浪。这些页面说明怎么看它，以及怎么运行你自己的一份。全部页面都列在旁边。

## 在哪里运行

三种方式运行的是同一套代码和同一个 desk。

|  | 你的电脑 | 你自己的服务器 | Cloudflare |
| --- | --- | --- | --- |
| 花费 | 不用花钱 | 服务器的费用 | Workers Paid 方案 |
| 谁能看站点 | 只有你 | 任何人 | 任何人 |
| 需要什么 | 一个下载的文件 | 同一个文件、一台一直开着的机器，前面放一个 web 服务器 | 一个 Cloudflare 账号、git 和 Bun |
| 去读 | [运行](running.md) | [自部署](self-hosting.md) | [部署到 Cloudflare](cloudflare.md) |

## 各部分怎么连起来

1. **来源**：订阅源和网站，按抓取组分组。一个包含很多网站的组（比如各家官方博客）只算一个来源。
2. **流水线**（`bd-pipeline`）：默认每小时抓取来源，把回波归成话题，判定哪些话题是浪、浪有多高，写摘要并发送邮件。只有它会写入数据。
3. **数据库**：一个存站点显示的内容，一个私有的存邮件订阅名单。在 Cloudflare 上是 D1，在你电脑上是 SQLite 文件。
4. **站点**（`bd-web`）：头版、话题页、订阅源、`/api/v1` 的只读 API，以及 `/admin` 的 desk。它只读不写。

模型负责提议回波怎么归组，并写摘要。一个话题是不是浪、浪多高、排第几，都由代码决定。见[阅读](reading.md)和[模型](models.md)。

## 其他地方

代码、issue 和开发笔记在 [GitHub](https://github.com/daiyanze/breaker-delta) 上。
