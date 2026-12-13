---
title: 常见问题。
summary: 读者和运营站点的人最常问的问题，简短回答。
updated: 2026-12-13
nav: 常见问题
group: reference
order: 32
---

## 阅读

- **一个到处都在说的故事，为什么不是浪？** 浪需要足够多的独立来源，而一组相关的网站只算一个。同一个抓取组里的十篇文章只是一个来源（[阅读](reading.md#waves)）。
- **这条摘要是谁写的？** 模型，根据回波的文本写的。发布前代码检查过它；当它依据的一手来源太少，或只依据标题时，代码会加上标签（[头版和话题页](front-page.md#summaries-and-their-labels)）。
- **摘要会变吗？** 新版本会发布在旧版本旁边，更正或撤回也会标明。没有任何内容被原地修改。
- **命中率算的是什么？** 每个浪形成时有一项检验，战绩统计其中有多少成立了（[战绩](track-record.md)）。

## 运营站点

- **要花多少钱？** 在你自己的电脑上不花钱。在 Cloudflare 上，一次完整运行需要 Workers Paid 方案。模型可能要花钱，取决于你给它哪一个（[模型](models.md)）。
- **需要模型吗？** 需要。把回波归成话题要用模型，没有话题就没有浪。在 Cloudflare 上，默认链从 Workers AI 开始，不需要密钥；在你的电脑上，设置一个提供方的密钥即可（[模型](models.md#the-default-chains)）。
- **能改来源吗？** 在 desk 上可以开关各个来源组，并设置每组多久抓一次。新增一个组要改代码（[desk](desk.md#settings)）。
- **怎么升级？** 在你的电脑上：停掉程序，复制数据文件夹，再启动新版本（[运行](running.md#upgrading)）。在 Cloudflare 上，见[更新](cloudflare.md#updating)。
- **订阅者的邮箱地址存在哪里？** 只在私有数据库里，站点从不读取它。

## 项目

- **它开源吗？** 开源，使用 Apache License 2.0，在 [daiyanze/breaker-delta](https://github.com/daiyanze/breaker-delta)。
- **在哪里报告问题？** 在仓库的 issues 里。请说明它运行在哪里、用的是哪个版本。
