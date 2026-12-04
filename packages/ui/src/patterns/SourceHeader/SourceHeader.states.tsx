/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { SourceHeader, type SourceHeaderProps } from "./SourceHeader.tsx";

// Sample data from boards 22 and 23 and the `busy` fixtures: a healthy
// first-hand group, a failing relaying one, one not scanned yet, long text,
// and each language's own text (ADR 0020, section 12).

const healthy: SourceHeaderProps = {
  breadcrumb: "Breadcrumb",
  home: { href: "/sources", label: "Sources" },
  here: "Where stories start",
  name: "Official blogs",
  tile: { fill: "solid", kind: "press", label: "Source where the story started" },
  text: "17 feeds. However many of them carry a story, the group counts as one source.",
  figures: [
    { value: "9 echoes", label: "today" },
    { value: "108 echoes", label: "in the last 14 days" },
    { value: "3 waves", label: "it took part in this week" },
    { value: "Healthy", label: "last scan 14:00" },
  ],
};

export default states(SourceHeader, {
  healthy,
  failing: {
    ...healthy,
    here: "Where they spread",
    name: "Google News, tech and AI topics",
    tile: { fill: "outline", kind: "search", label: "Source that picked it up later" },
    text: "Topic feeds. However many of them carry a story, the group counts as one source.",
    figures: [
      { value: "23 echoes", label: "today" },
      { value: "276 echoes", label: "in the last 14 days" },
      { value: "1 wave", label: "it took part in this week" },
      { value: "Failing since 11:00", label: "last scan 10:00", problem: true },
    ],
  },
  "not-scanned": {
    ...healthy,
    name: "Hacker News",
    tile: { fill: "solid", kind: "forum", label: "Source where the story started" },
    figures: [
      { value: "0 echoes", label: "today" },
      { value: "0 echoes", label: "in the last 14 days" },
      { value: "0 waves", label: "it took part in this week" },
      { value: "Not scanned yet", label: "no scan yet" },
    ],
  },
  long: {
    ...healthy,
    here: "Where the stories we follow start, before anyone picks them up",
    name: "Official blogs of the model labs, research groups and their engineering teams",
    text: "Seventeen feeds from research labs, university groups and engineering teams, read every hour. However many of them carry a story, the group counts as one source.",
    figures: [
      { value: "1,204 echoes", label: "today" },
      { value: "12,408 echoes", label: "in the last 14 days" },
      { value: "38 waves", label: "it took part in this week" },
      { value: "Failing since Nov 18, 23:00", label: "last scan Nov 18, 22:00", problem: true },
    ],
  },
  zh: {
    breadcrumb: "面包屑",
    home: { href: "/zh/sources", label: "来源" },
    here: "故事从哪里开始",
    name: "官方博客",
    tile: { fill: "solid", kind: "press", label: "故事开始的来源" },
    text: "17 个订阅源。不管其中多少个报道同一件事，这一组都只算一个来源。",
    figures: [
      { value: "9 条回波", label: "今天" },
      { value: "108 条回波", label: "最近 14 天" },
      { value: "3 个浪", label: "本周参与的" },
      { value: "从 11:00 起失败", label: "上次扫描 10:00", problem: true },
    ],
  },
  ja: {
    breadcrumb: "パンくずリスト",
    home: { href: "/ja/sources", label: "情報源" },
    here: "話の始まる場所",
    name: "公式ブログ",
    tile: { fill: "solid", kind: "press", label: "話が始まった情報源" },
    text: "17 のフィード。いくつが同じ話を伝えても、このグループは 1 つの情報源として数えます。",
    figures: [
      { value: "9 件のエコー", label: "今日" },
      { value: "108 件のエコー", label: "過去 14 日" },
      { value: "3 つの波", label: "今週加わった" },
      { value: "正常", label: "最終スキャン 14:00" },
    ],
  },
});
