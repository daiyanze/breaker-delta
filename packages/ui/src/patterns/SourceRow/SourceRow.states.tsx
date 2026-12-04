/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { SourceRow, type SourceRowProps } from "./SourceRow.tsx";

// Sample data from boards 15 and 16. One state per status (README: Healthy,
// Slow, Failing since…, Paused, and a group not scanned yet), an empty bar,
// long text that wraps, and each language's own text (ADR 0020, section 12).

const STARTED = "Source where the story started";
const LATER = "Source that picked it up later";
const en = (text: string) => ({ text, lang: "en" });

const healthy: SourceRowProps = {
  href: "/sources/hackernews",
  name: "Hacker News",
  description: en("Front page and Show HN"),
  tile: { fill: "solid", kind: "forum", label: STARTED },
  count: "456 echoes",
  share: 73,
  status: { text: "Healthy", problem: false },
};

export default states(SourceRow, {
  healthy,
  slow: {
    ...healthy,
    href: "/sources/bluesky",
    name: "Bluesky key accounts",
    description: en("40 accounts"),
    tile: { fill: "solid", kind: "account", label: STARTED },
    count: "204 echoes",
    share: 33,
    status: { text: "Slow since 14:00", problem: true },
  },
  failing: {
    ...healthy,
    href: "/sources/google_news",
    name: "Google News, tech and AI topics",
    description: en("Topic feeds"),
    tile: { fill: "outline", kind: "search", label: LATER },
    count: "276 echoes",
    share: 44,
    status: { text: "Failing since 11:00", problem: true },
  },
  paused: {
    ...healthy,
    href: "/sources/devto",
    name: "DEV.to top posts",
    description: en("Top posts of the day"),
    tile: { fill: "outline", kind: "forum", label: LATER },
    count: "120 echoes",
    share: 19,
    status: { text: "Paused", problem: false },
  },
  "not-scanned": {
    ...healthy,
    count: "0 echoes",
    share: 0,
    status: { text: "Not scanned yet", problem: false },
  },
  long: {
    ...healthy,
    name: "Official blogs of the model labs, research groups and their engineering teams",
    description: en(
      "Seventeen feeds from research labs, university groups and engineering teams, read every hour",
    ),
    tile: { fill: "solid", kind: "press", label: STARTED },
    count: "12,408 echoes",
    share: 100,
    status: { text: "Failing since Nov 18, 23:00", problem: true },
  },
  zh: {
    ...healthy,
    name: "科技媒体与独立作者",
    description: { text: "15 家媒体，算作一个来源", lang: "zh" },
    tile: { fill: "outline", kind: "press", label: "后来转载的来源" },
    count: "624 条回波",
    share: 100,
    status: { text: "从 11:00 起失败", problem: true },
  },
  ja: {
    ...healthy,
    name: "テック系メディアと独立した書き手",
    description: { text: "15 媒体、1 つの情報源として数える", lang: "ja" },
    tile: { fill: "outline", kind: "press", label: "後から取り上げた情報源" },
    count: "624 件のエコー",
    share: 100,
    status: { text: "正常", problem: false },
  },
});
