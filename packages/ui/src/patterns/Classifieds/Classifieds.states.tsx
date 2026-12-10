/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { Classifieds, type ClassifiedsProps } from "./Classifieds.tsx";

// Sample data from board 01 and the `busy` fixture set. How many boxes there
// are sets the columns and which forms show; no echo is a layout of its own;
// the rail's and the boxes' text set it too, so long text and each language
// are states (ADR 0020, section 12).

const ECHOES: ClassifiedsProps["echoes"] = [
  {
    id: "e41001",
    href: "https://hackernews.example/item/41001",
    source: { name: "Hacker News, 13:42", kind: "forum" },
    title: { text: "Show HN: a terminal that explains its own error messages", lang: "en" },
  },
  {
    id: "e41002",
    href: "https://github.example/item/41002",
    source: { name: "GitHub trending, 13:10", kind: "code" },
    title: { text: "A vector database in a single file passes 4,000 stars in a day", lang: "en" },
  },
  {
    id: "e41003",
    href: "https://official-blogs.example/item/41003",
    source: { name: "Lab blogs, 12:55", kind: "press" },
    title: { text: "Notes on giving agents a memory that survives restarts", lang: "en" },
  },
  {
    id: "e41004",
    href: "https://lobsters.example/item/41004",
    source: { name: "Lobsters hottest, 12:31", kind: "forum" },
    title: { text: "A 4-bit model that runs on a three-year-old phone", lang: "en" },
  },
  {
    id: "e41005",
    href: "https://tech-media.example/item/41005",
    source: { name: "Newsletters, 11:48", kind: "mail" },
    title: { text: "The quiet return of RSS, by the numbers", lang: "en" },
  },
  {
    id: "e41006",
    href: "https://bluesky.example/item/41006",
    source: { name: "Bluesky key accounts, 11:20", kind: "account" },
    title: { text: "A browser vendor hints at built-in agent permissions", lang: "en" },
  },
];

const EN: Omit<ClassifiedsProps, "echoes"> = {
  name: "Classifieds",
  note: "Echoes with one source so far, each seeking a second.",
  link: { href: "/echoes", text: "Read all 214 echoes" },
  bottle: "A message in a bottle floating on the sea",
  seeks: {
    plain: "Seeks a second source.",
    sun: "Wanted: a second source.",
    inverse: "Wanted: anyone else who saw this.",
  },
  own: {
    href: "/about#own",
    title: { text: "Your source here. Add a feed to your own radar.", lang: "en" },
    text: "Run it locally or on Cloudflare.",
  },
  none: "No echo is waiting for a second source.",
};

/** Board 13's other boxes, after the six of board 01: fourteen in all, three past the fold. */
const box = (
  id: string,
  name: string,
  kind: ClassifiedsProps["echoes"][number]["source"]["kind"],
  text: string,
): ClassifiedsProps["echoes"][number] => ({
  id,
  href: `https://source.example/item/${id}`,
  source: { name, kind },
  title: { text, lang: "en" },
});

const MORE_ECHOES: ClassifiedsProps["echoes"] = [
  ...ECHOES,
  box("e41007", "GitHub trending, 10:52", "code", "A spreadsheet engine written in 900 lines"),
  box("e41008", "Lab blogs, 10:15", "press", "What we learned from a year of agent evaluations"),
  box("e41009", "Hacker News, 09:38", "forum", "Ask HN: who still self-hosts their email?"),
  box("e41010", "Tech press, 08:00", "press", "Chip export rules, explained in five charts"),
  box("e41011", "Lobsters hottest, 07:44", "forum", "A keyboard firmware that learns your typos"),
  box("e41012", "DEV Community, 07:10", "forum", "Writing a scheduler in a weekend"),
  box("e41013", "GitHub trending, 06:30", "code", "A tiny static site generator, again"),
  box("e41014", "News search, 05:58", "search", "A port reopens after a storm"),
];

/** The Echoes page's section (board 13): no link, other lines, the link to the next batch. */
const { link: _, ...UNLINKED } = EN;
const ECHOES_PAGE: Omit<ClassifiedsProps, "echoes" | "link"> = {
  ...UNLINKED,
  note: "171 of today’s echoes are not in a wave yet, each seeking another source.",
  seeks: {
    plain: "Seeks another source.",
    sun: "Wanted: another source.",
    inverse: "Wanted: anyone else who saw this.",
  },
  none: "No echo is waiting for another source.",
  paged: true,
  more: { href: "/echoes?boxes=35#classifieds", label: "Show 24 more" },
};

export default states(Classifieds, {
  default: { ...EN, echoes: ECHOES },
  // The front page with `classifiedsShown` above eleven: one list, the
  // site's ad last (#517).
  many: { ...EN, echoes: MORE_ECHOES },
  one: { ...EN, echoes: ECHOES.slice(0, 1) },
  none: { ...EN, echoes: [] },
  long: {
    ...EN,
    name: "Classifieds from every source that reported today",
    note: "Echoes with one source so far, each seeking a second, from everything the last scan of every source brought in.",
    link: { href: "/echoes", text: "Read all 1214 echoes from every source that reported today" },
    echoes: ECHOES.map((e) => ({
      ...e,
      title: {
        ...e.title,
        text: `${e.title.text}, averyveryverylongrepositorynamewithoutasinglespace included`,
      },
    })),
  },
  zh: {
    name: "分类广告",
    note: "只有一个来源的回波，各自在寻第二个来源。",
    link: { href: "/zh/echoes", text: "查看全部 214 条回波" },
    bottle: "海面上漂着一只装着信的瓶子",
    seeks: {
      plain: "寻第二个来源。",
      sun: "征求：第二个来源。",
      inverse: "征求：还有谁看到了这件事。",
    },
    own: {
      href: "/zh/about#own",
      title: { text: "这里可以是你的来源。给自己的雷达加一个订阅源。", lang: "zh" },
      text: "可在本地运行，也可在 Cloudflare 上运行。",
    },
    none: "眼下没有等待第二个来源的回波。",
    echoes: ECHOES,
  },
  ja: {
    name: "案内広告",
    note: "情報源がまだ一つだけのエコー。それぞれ二つ目を探しています。",
    link: { href: "/ja/echoes", text: "エコー 214 件をすべて読む" },
    bottle: "海に浮かぶ手紙入りの瓶",
    seeks: {
      plain: "二つ目の情報源を探しています。",
      sun: "求む、二つ目の情報源。",
      inverse: "求む、ほかにこれを見た方。",
    },
    own: {
      href: "/ja/about#own",
      title: {
        text: "ここにあなたの情報源を。自分のレーダーにフィードを追加できます。",
        lang: "ja",
      },
      text: "ローカルでも Cloudflare でも動きます。",
    },
    none: "いま二つ目の情報源を待っているエコーはありません。",
    echoes: ECHOES,
  },
  // The first screen: eleven boxes and the site's ad, then the link (#517).
  echoes: { ...ECHOES_PAGE, echoes: MORE_ECHOES.slice(0, 11) },
  // A press loaded the next batch: more boxes than the first screen, under it
  // in their own columns, and still a link (#517).
  loaded: {
    ...ECHOES_PAGE,
    echoes: MORE_ECHOES,
    more: { href: "/echoes?boxes=59#classifieds", label: "Show 24 more" },
  },
});
