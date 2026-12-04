/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { SourceList, type SourceListRow } from "./SourceList.tsx";

// Sample data from boards 15 and 16 and the `busy` fixtures: the two groups,
// a list where no group has an echo yet (every bar empty), long text, and
// each language's own text (ADR 0020, section 12).

const STARTED = "Source where the story started";
const LATER = "Source that picked it up later";
const en = (text: string) => ({ text, lang: "en" });
const healthy = { text: "Healthy", problem: false };

const started: SourceListRow[] = [
  {
    href: "/sources/hackernews",
    name: "Hacker News",
    description: en("Front page and Show HN"),
    tile: { fill: "solid", kind: "forum", label: STARTED },
    count: "456 echoes",
    echoes: 456,
    status: healthy,
  },
  {
    href: "/sources/github",
    name: "GitHub",
    description: en("Breakout repositories"),
    tile: { fill: "solid", kind: "code", label: STARTED },
    count: "252 echoes",
    echoes: 252,
    status: healthy,
  },
  {
    href: "/sources/official_blogs",
    name: "Official blogs",
    description: en("17 feeds"),
    tile: { fill: "solid", kind: "press", label: STARTED },
    count: "108 echoes",
    echoes: 108,
    status: healthy,
  },
  {
    href: "/sources/bluesky",
    name: "Bluesky key accounts",
    description: en("40 accounts"),
    tile: { fill: "solid", kind: "account", label: STARTED },
    count: "204 echoes",
    echoes: 204,
    status: { text: "Slow since 14:00", problem: true },
  },
];

const spread: SourceListRow[] = [
  {
    href: "/sources/tech_media",
    name: "Tech media and independent authors",
    description: en("15 outlets, counted as one"),
    tile: { fill: "outline", kind: "press", label: LATER },
    count: "624 echoes",
    echoes: 624,
    status: healthy,
  },
  {
    href: "/sources/google_news",
    name: "Google News, tech and AI topics",
    description: en("Topic feeds"),
    tile: { fill: "outline", kind: "search", label: LATER },
    count: "276 echoes",
    echoes: 276,
    status: { text: "Failing since 11:00", problem: true },
  },
  {
    href: "/sources/lobsters",
    name: "Lobsters",
    description: en("Hottest"),
    tile: { fill: "outline", kind: "forum", label: LATER },
    count: "528 echoes",
    echoes: 528,
    status: healthy,
  },
  {
    href: "/sources/devto",
    name: "DEV.to",
    description: en("Top posts"),
    tile: { fill: "outline", kind: "forum", label: LATER },
    count: "120 echoes",
    echoes: 120,
    status: { text: "Paused", problem: false },
  },
];

const STARTED_BAND = {
  id: "started",
  name: "Where stories start",
  note: "First-hand sources. A story that begins here is an echo until someone else picks it up.",
};

export default states(SourceList, {
  "first-hand": { ...STARTED_BAND, rows: started },
  relaying: {
    id: "spread",
    name: "Where they spread",
    note: "Relaying sources. When one of these carries a story from a first-hand source, it can become a wave.",
    rows: spread,
  },
  "not-scanned": {
    ...STARTED_BAND,
    rows: started.map((r) => ({
      ...r,
      count: "0 echoes",
      echoes: 0,
      status: { text: "Not scanned yet", problem: false },
    })),
  },
  long: {
    ...STARTED_BAND,
    name: "Where the stories we follow start, before anyone picks them up",
    rows: [
      {
        ...started[0],
        href: "/sources/official_blogs",
        name: "Official blogs of the model labs, research groups and their engineering teams",
        description: en(
          "Seventeen feeds from research labs and engineering teams, read every hour",
        ),
        count: "12,408 echoes",
        echoes: 12408,
        status: { text: "Failing since Nov 18, 23:00", problem: true },
      },
      ...started.slice(1),
    ] as SourceListRow[],
  },
  zh: {
    id: "started",
    name: "故事从哪里开始",
    note: "首发来源。从这里开始的故事，在别人转载之前只是一条回波。",
    rows: [
      {
        ...started[0],
        description: { text: "首页和 Show HN", lang: "zh" },
        tile: { fill: "solid", kind: "forum", label: "故事开始的来源" },
        count: "456 条回波",
        status: { text: "正常", problem: false },
      },
      {
        ...started[3],
        description: { text: "40 个账号", lang: "zh" },
        tile: { fill: "solid", kind: "account", label: "故事开始的来源" },
        count: "204 条回波",
        status: { text: "从 14:00 起变慢", problem: true },
      },
    ] as SourceListRow[],
  },
  ja: {
    id: "started",
    name: "話の始まる場所",
    note: "一次情報源。ここで始まった話は、誰かが取り上げるまでエコーのままです。",
    rows: [
      {
        ...started[0],
        description: { text: "トップページと Show HN", lang: "ja" },
        tile: { fill: "solid", kind: "forum", label: "話が始まった情報源" },
        count: "456 件のエコー",
        status: { text: "正常", problem: false },
      },
      {
        ...started[3],
        description: { text: "40 アカウント", lang: "ja" },
        tile: { fill: "solid", kind: "account", label: "話が始まった情報源" },
        count: "204 件のエコー",
        status: { text: "14:00 から遅延", problem: true },
      },
    ] as SourceListRow[],
  },
});
