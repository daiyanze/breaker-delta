/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { DataLinks } from "./DataLinks.tsx";

// Board 09's items and the site's Chinese and Japanese for them. The number
// of items sets the grid's rows, so a site without email is a state; so
// are long text and each language (ADR 0020, section 12). The hrefs are
// samples.
const REPOSITORY = "https://github.com/daiyanze/breaker-delta";

export default states(DataLinks, {
  default: {
    id: "open",
    anchor: "open",
    name: "Take the data",
    note: "Everything on this site is also available without the site.",
    items: [
      { title: "Atom feed", text: "New waves as they form.", href: REPOSITORY },
      { title: "JSON API", text: "The front page and every topic.", href: REPOSITORY },
      { title: "Open data", text: "The full history in a public repository.", href: REPOSITORY },
      { title: "Daily email", text: "One message with the new waves." },
    ],
  },
  "no-mail": {
    id: "open",
    name: "Take the data",
    note: "Everything on this site is also available without the site.",
    items: [
      { title: "Atom feed", text: "New waves as they form.", href: REPOSITORY },
      { title: "JSON API", text: "The front page and every topic.", href: REPOSITORY },
      { title: "Open data", text: "The full history in a public repository.", href: REPOSITORY },
    ],
  },
  long: {
    id: "open",
    name: "Take the data with you, all of it",
    items: [
      {
        title: "Internationalisation",
        text: "A line long enough to wrap, https://example.com/a-very-long-path-without-a-single-space-in-it.",
        href: REPOSITORY,
      },
      { title: "API", text: "Short.", href: REPOSITORY },
    ],
  },
  zh: {
    id: "open",
    anchor: "open",
    name: "把数据拿走",
    note: "这个站点上的一切，不经过站点也能拿到。",
    items: [
      { title: "Atom 订阅源", text: "新浪一形成就推送。", href: REPOSITORY },
      { title: "JSON API", text: "头版和每个话题。", href: REPOSITORY },
      { title: "开放数据", text: "完整的历史，放在一个公开仓库里。", href: REPOSITORY },
      { title: "每日邮件", text: "每天一封，列出新成的浪。" },
    ],
  },
  ja: {
    id: "open",
    anchor: "open",
    name: "データを持ち出す",
    note: "このサイトの内容はすべて、サイトを通さずにも手に入ります。",
    items: [
      { title: "Atom フィード", text: "新しい波ができるたびに。", href: REPOSITORY },
      { title: "JSON API", text: "一面とすべての話題。", href: REPOSITORY },
      { title: "オープンデータ", text: "これまでの全履歴を公開リポジトリで。", href: REPOSITORY },
      { title: "毎日のメール", text: "新しい波をまとめた一通。" },
    ],
  },
});
