/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { NotFound } from "./NotFound.tsx";

// Sample text from board 21 (its second way out is search, as the issue and
// the `EmptyState` README say). The text's length sets the layout, so long
// text and each language are states (ADR 0020, section 12). The hrefs are
// samples.
export default states(NotFound, {
  default: {
    title: "This wave never formed.",
    text: "There is no page at this address. It may have been an echo that never found a second source, or the link may be mistyped.",
    home: { href: "/", text: "Go to the front page" },
    search: { href: "/search", text: "Search Breaker Delta" },
    lifebuoy: "A red and white lifebuoy floating on the sea",
  },
  long: {
    title:
      "This wave never formed, and no page on this site has ever stood at the internationalisation address you followed",
    text: "There is no page at https://example.com/a-very-long-path-without-a-single-space-in-it-at-all, so a long word breaks instead of pushing the page wider.",
    home: { href: "/", text: "Go back to the front page and read every wave that is up right now" },
    search: { href: "/search", text: "Search every wave, echo and source on Breaker Delta" },
    lifebuoy: "A red and white lifebuoy floating on the sea",
  },
  zh: {
    title: "这个浪没有形成。",
    text: "这个地址没有页面。它可能是一条始终没有第二个来源的回声，也可能是链接写错了。",
    home: { href: "/zh/", text: "去首页" },
    search: { href: "/zh/search", text: "搜索 Breaker Delta" },
    lifebuoy: "漂在海上的红白救生圈",
  },
  ja: {
    title: "この波は生まれませんでした。",
    text: "このアドレスにページはありません。二つ目のソースが見つからなかったエコーか、リンクの打ち間違いかもしれません。",
    home: { href: "/ja/", text: "フロントページへ" },
    search: { href: "/ja/search", text: "Breaker Delta を検索" },
    lifebuoy: "海に浮かぶ赤と白の浮き輪",
  },
});
