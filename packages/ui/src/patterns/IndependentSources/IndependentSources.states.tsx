/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { IndependentSources } from "./IndependentSources.tsx";

// Board 09's text, with the wave threshold at the settings' default
// (three), and the site's Chinese and Japanese for it. The text's length
// sets the layout, so long text and each language are states (ADR 0020,
// section 12). The hrefs are samples.
export default states(IndependentSources, {
  default: {
    id: "independent",
    name: "What counts as independent?",
    text: "Ten outlets repeating one wire story are one voice, not ten. Sources are fetched in groups, and a whole group counts once however many of its outlets carry the story.",
    roles: [
      {
        name: "Origin.",
        text: "Where stories tend to start: forums, code hosts, lab blogs, key accounts.",
        kind: "origin",
      },
      {
        name: "Pickup.",
        text: "Where they spread: press groups, news search, newsletters.",
        kind: "pickup",
      },
    ],
    rule: "A wave needs 3 independent sources. Every source named on a topic page links to an item we actually fetched.",
    link: { href: "/sources", text: "See every source we read" },
  },
  long: {
    id: "independent",
    name: "What counts as an independent source, and what does not?",
    text: "A paragraph long enough to wrap over several lines, with an address https://example.com/a-very-long-path-without-a-single-space-in-it that has to break.",
    roles: [
      {
        name: "Origin.",
        text: "Where stories tend to start: forums, code hosts, lab blogs, key accounts, mailing lists, preprint servers and the changelogs of large projects.",
        kind: "origin",
      },
      { name: "Pickup.", text: "Elsewhere.", kind: "pickup" },
    ],
    rule: "Short.",
    link: {
      href: "/sources",
      text: "See every one of the source groups we read, with what each of them holds",
    },
  },
  zh: {
    id: "independent",
    name: "什么算独立？",
    text: "十家媒体转载同一篇通稿，是一个声音，不是十个。来源按组抓取，一个组不论有多少家媒体报道这件事，都只算一次。",
    roles: [
      {
        name: "源头。",
        text: "故事通常开始的地方：论坛、代码托管平台、实验室博客、关键账号。",
        kind: "origin",
      },
      { name: "扩散。", text: "故事扩散的地方：媒体集团、新闻搜索、通讯简报。", kind: "pickup" },
    ],
    rule: "一个浪需要 3 个独立来源。话题页上列出的每个来源，都链接到我们真正抓取过的条目。",
    link: { href: "/zh/sources", text: "查看我们读的所有来源" },
  },
  ja: {
    id: "independent",
    name: "独立とは何か？",
    text: "同じ配信記事を十の媒体が載せても、声はひとつです。ソースはグループ単位で取得し、グループ内のいくつの媒体が報じても、そのグループは一度だけ数えます。",
    roles: [
      {
        name: "発信源。",
        text: "話が始まりやすい場所：掲示板、コードホスティング、研究所のブログ、主要なアカウント。",
        kind: "origin",
      },
      {
        name: "拡散。",
        text: "話が広がる場所：報道グループ、ニュース検索、ニュースレター。",
        kind: "pickup",
      },
    ],
    rule: "波になるには独立したソースが 3 つ必要です。話題ページに載るソースはどれも、実際に取得した項目にリンクしています。",
    link: { href: "/ja/sources", text: "読んでいるソースをすべて見る" },
  },
});
