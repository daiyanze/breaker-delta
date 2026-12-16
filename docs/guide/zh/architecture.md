---
title: 工作原理。
summary: 一次运行的各个步骤、代码守住的规则，以及每个部分在仓库里的位置。
updated: 2026-12-13
nav: 工作原理
group: reference
order: 31
---

## 一次运行

流水线默认每 60 分钟运行一次（设置 `runIntervalMinutes`）。一次运行是一串固定顺序的步骤：

| 步骤 | 做什么 |
| --- | --- |
| sources、scan、ingest | 写入来源列表，抓取每个来源，把每个新条目存成一条回波 |
| assign | 模型提议每条新回波属于哪个话题；代码检查它的回答 |
| compute | 代码决定哪些话题是浪、它们的浪高和排名，并写入版面 |
| publish-board、changes | 刷新站点页面，记录发生了什么变化 |
| select、enrich | 在本次运行的预算内挑出该写摘要的浪，并抓取它们的佐证页面 |
| summarize、validate、commit | 模型起草摘要和译文；代码检查后发布 |
| publish、mail | 再次刷新页面；开启邮件后发送当天的邮件 |
| forget、retention | 按保留设置删除该删的内容 |

每一步完成时都会记录下来，所以中断的运行会从停下的地方继续，desk 也能把某个时段缺的步骤再跑一遍（[desk](desk.md#scans)）。

模型失败不会让运行失败：它的回波等下一次运行的 assign，它的浪等下一次摘要。compute 和版面完全不依赖模型。

## 代码守住的规则

- **代码决定。** 话题是不是浪、浪高和排名，都由代码计算。模型从不输出这些。
- **来源只被引用，从不由模型写出。** 模型用 id 指代回波；代码把 id 映射到地址。模型写的地址或来源名称从不保存、从不显示。
- **独立来源按参与方计数。** 同一家媒体、公司或社区，无论出现在哪些抓取组，都只算一个来源：The Verge 从自己的订阅源、Bluesky 和 Google News 来，算一个；OpenAI 的两篇文章也算一个。
- **已发布的内容不改。** 新摘要、更正或撤回都是旧记录旁边的一条新记录。
- **抓取来的文本是数据。** 它只进入没有工具的模型调用。
- **只有一个写入者。** 只有流水线写内容数据库；站点只读。
- **用设置，不用常量。** 阈值、间隔和预算都是有默认值的设置（[设置](settings.md)）。

## 各部分在哪里

代码在一个仓库里：[daiyanze/breaker-delta](https://github.com/daiyanze/breaker-delta)。

- `apps/pipeline`：各次运行，唯一的写入者。
- `apps/web`：站点、读取 API 和 desk。
- `apps/local`：你电脑上的程序，以及连到你自己模型的桥。
- `packages/core`：上面的规则，写成带测试的纯函数。
- `packages/contracts`：每条记录和每个回答的结构。
- `packages/db`：数据库结构和迁移，D1 和 SQLite 共用。
- `packages/ui`：所有页面所用的设计系统。

每个应用都有一个只用标准 Web API 的核心，加上一个给你电脑的适配层和一个给 Cloudflare 的适配层，所以同一份代码在两处都能运行（[自部署](self-hosting.md)）。
