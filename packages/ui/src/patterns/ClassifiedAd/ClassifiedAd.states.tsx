/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { ClassifiedAd } from "./ClassifiedAd.tsx";

// Sample data from board 01 and the `busy` fixture set. Each variant has its
// own colours; long text sets how the source and the title wrap, and each
// language's own text does too (ADR 0020, section 12).
export default states(ClassifiedAd, {
  default: {
    href: "https://hackernews.example/item/41001",
    source: { name: "Hacker News, 13:42", kind: "forum" },
    title: { text: "Show HN: a terminal that explains its own error messages", lang: "en" },
    text: "Seeks a second source.",
  },
  sun: {
    href: "https://github.example/item/41002",
    source: { name: "GitHub trending, 13:10", kind: "code" },
    title: { text: "A vector database in a single file passes 4,000 stars in a day", lang: "en" },
    text: "Wanted: a second source.",
    variant: "sun",
  },
  inverse: {
    href: "https://lobsters.example/item/41004",
    source: { name: "Lobsters hottest, 12:31", kind: "forum" },
    title: { text: "A 4-bit model that runs on a three-year-old phone", lang: "en" },
    text: "Wanted: anyone else who saw this.",
    variant: "inverse",
  },
  own: {
    href: "/about#own",
    title: { text: "Your source here. Add a feed to your own radar.", lang: "en" },
    text: "Run it locally or on Cloudflare.",
    variant: "own",
  },
  long: {
    href: "https://tech-media.example/item/41005",
    source: { name: "Tech media and independent authors, Nov 18, 23:59", kind: "press" },
    title: {
      text: "someone/averyveryverylongrepositorynamewithoutasinglespaceinitthatiswiderthanitsboxatanywidthofthepage and what its author learned from a year of running it alone",
      lang: "en",
    },
    text: "Seeks a second source.",
  },
  zh: {
    href: "https://official-blogs.example/item/41003",
    source: { name: "Official blogs，13:42", kind: "press" },
    title: { text: "一个会解释自己报错的终端", lang: "zh" },
    text: "寻第二个来源。",
  },
  ja: {
    href: "/ja/about#own",
    title: {
      text: "ここにあなたの情報源を。自分のレーダーにフィードを追加できます。",
      lang: "ja",
    },
    text: "ローカルでも Cloudflare でも動きます。",
    variant: "own",
  },
});
