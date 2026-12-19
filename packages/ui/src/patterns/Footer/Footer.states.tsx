/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { Footer, type FooterBeats, type FooterProps } from "./Footer.tsx";

const EN: FooterProps = {
  subscribe: {
    action: "/subscribe",
    label: "One email a day, with the new waves.",
    placeholder: "you@example.com",
    button: "Subscribe",
    sending: "Sending…",
    invalid: "That is not a complete email address. Check the part after the @.",
  },
  navLabel: "Footer",
  brand: { name: "Breaker Delta", line: "News that independent sources agree on." },
  columns: [
    {
      title: "Read",
      links: [
        { href: "/", label: "Front page" },
        { href: "/waves", label: "Ranking" },
        { href: "/sources", label: "Sources" },
      ],
    },
    {
      title: "Subscribe",
      links: [
        { href: "#subscribe", label: "Daily email" },
        { href: "/feed.xml", label: "Atom feed" },
      ],
    },
    {
      title: "Data and open source",
      links: [
        { href: "/about#open", label: "API and open data" },
        { href: "/about#own", label: "Run your own radar" },
        { href: "https://github.com/daiyanze/breakerdelta", label: "GitHub" },
      ],
    },
    {
      title: "About",
      links: [
        { href: "/about", label: "About Breaker Delta" },
        { href: "/about#height", label: "How wave height is scored" },
        { href: "/privacy", label: "Privacy" },
        { href: "/terms", label: "Terms" },
      ],
    },
  ],
  art: "A lighthouse on a rock sweeps its beam over rolling waves and a small sailboat",
  notes: ["© 2026 Breaker Delta", "Breaker Delta is open source."],
};

const { subscribe: _form, ...NO_FORM } = EN;
const { brand: _brand, ...NO_BRAND } = NO_FORM;

/** The "Sister beats" sample (#491), in each language. */
function sisters(lang: "en" | "zh" | "ja"): FooterBeats {
  const t = {
    en: [
      "Sister beats",
      "The sea",
      "Tides, ships and the ports between them.",
      "Climate and energy",
      "Grids, storage and the policies that move them.",
      "All beats",
      "Every Breaker Delta beat, on one page, at breakerdelta.com.",
    ],
    zh: [
      "姐妹版面",
      "海洋",
      "潮汐、船只和它们之间的港口。",
      "气候与能源",
      "电网、储能，以及推动它们的政策。",
      "全部版面",
      "Breaker Delta 的全部版面，汇集在 breakerdelta.com 的一个页面上。",
    ],
    ja: [
      "ほかの版",
      "海",
      "潮、船、そしてそのあいだの港。",
      "気候とエネルギー",
      "送電網、蓄電、それを動かす政策。",
      "すべての版",
      "Breaker Delta のすべての版を、breakerdelta.com の一ページで。",
    ],
  }[lang] as [string, string, string, string, string, string, string];
  return {
    title: t[0],
    links: [
      { href: "https://sea.example.org", name: t[1], line: t[2] },
      { href: "https://climate.example.org", name: t[3], line: t[4] },
    ],
    all: { href: "https://breakerdelta.com", name: t[5], line: t[6] },
  };
}

// The form's heading line and the links wrap with their text, so long text
// and each language's own text are states (ADR 0020, section 12). The form
// is hidden when the site sends no email (#81): `no-form`. The form's
// answers are `SubscribeForm`'s states (#145).
export default states(Footer, {
  default: EN,
  "no-form": NO_FORM,
  // A link after the notes (#155): the cookie choice.
  "bar-link": {
    ...EN,
    barLinks: [{ href: "#cookie-choice", label: "Cookie choice" }],
  },
  // No name before the columns, and a column with no link, which is left out.
  bare: {
    ...NO_BRAND,
    columns: [...EN.columns.slice(0, 1), { title: "Subscribe", links: [] }, ...EN.columns.slice(2)],
  },
  long: {
    ...EN,
    subscribe: {
      action: "/subscribe",
      label:
        "One email a day, with every new wave, the ones still rising and the ones that went flat since yesterday.",
      placeholder: "someone.with.a.long.address@example.com",
      button: "Subscribe to the daily edition",
      sending: "Sending…",
      invalid: "That is not a complete email address. Check the part after the @.",
    },
    brand: {
      name: "Breaker Delta",
      line: "News that several independent sources agree on, read every hour and measured as waves.",
    },
    columns: [
      ...EN.columns.slice(0, 3),
      {
        title: "About this site and how it works",
        links: [
          {
            href: "/about#height",
            label: "How wave height is scored, from echoes, sources, heat and freshness",
          },
          ...(EN.columns[3]?.links.slice(2) ?? []),
        ],
      },
    ],
    notes: [
      "Breaker Delta is open source, and anyone can run their own copy of it.",
      "Every number on this page is computed by code, never by the model.",
    ],
  },
  zh: {
    subscribe: {
      action: "/zh/subscribe",
      label: "每天一封邮件，带来新成的浪。",
      placeholder: "you@example.com",
      button: "订阅",
      sending: "发送中…",
      invalid: "这不是完整的邮箱地址。请检查 @ 后面的部分。",
    },
    navLabel: "页脚",
    brand: { name: "Breaker Delta", line: "多个独立来源都在报道的新闻。" },
    columns: [
      {
        title: "阅读",
        links: [
          { href: "/zh/", label: "头版" },
          { href: "/zh/waves", label: "排名" },
          { href: "/zh/sources", label: "来源" },
        ],
      },
      {
        title: "订阅",
        links: [
          { href: "#subscribe", label: "每日邮件" },
          { href: "/zh/feed.xml", label: "Atom 订阅源" },
        ],
      },
      {
        title: "数据与开源",
        links: [
          { href: "/zh/about#open", label: "API 和开放数据" },
          { href: "/zh/about#own", label: "自己架一台雷达" },
          { href: "https://github.com/daiyanze/breakerdelta", label: "GitHub" },
        ],
      },
      {
        title: "关于",
        links: [
          { href: "/zh/about", label: "关于 Breaker Delta" },
          { href: "/zh/about#height", label: "浪高是怎么算的" },
          { href: "/zh/privacy", label: "隐私" },
          { href: "/zh/terms", label: "条款" },
        ],
      },
    ],
    art: "礁石上的灯塔把光束扫过起伏的海浪和一艘小帆船",
    notes: ["© 2026 Breaker Delta", "Breaker Delta 是开源项目。"],
  },
  ja: {
    subscribe: {
      action: "/ja/subscribe",
      label: "新しい波を、毎日一通のメールで。",
      placeholder: "you@example.com",
      button: "購読する",
      sending: "送信中…",
      invalid: "メールアドレスが最後までありません。@ のあとを確かめてください。",
    },
    navLabel: "フッター",
    brand: { name: "Breaker Delta", line: "複数の独立したソースが取り上げたニュース。" },
    columns: [
      {
        title: "読む",
        links: [
          { href: "/ja/", label: "一面" },
          { href: "/ja/waves", label: "ランキング" },
          { href: "/ja/sources", label: "ソース" },
        ],
      },
      {
        title: "購読",
        links: [
          { href: "#subscribe", label: "毎日のメール" },
          { href: "/ja/feed.xml", label: "Atom フィード" },
        ],
      },
      {
        title: "データとオープンソース",
        links: [
          { href: "/ja/about#open", label: "API とオープンデータ" },
          { href: "/ja/about#own", label: "自分のレーダーを動かす" },
          { href: "https://github.com/daiyanze/breakerdelta", label: "GitHub" },
        ],
      },
      {
        title: "このサイトについて",
        links: [
          { href: "/ja/about", label: "Breaker Delta について" },
          { href: "/ja/about#height", label: "波の高さの決め方" },
          { href: "/ja/privacy", label: "プライバシー" },
          { href: "/ja/terms", label: "利用規約" },
        ],
      },
    ],
    art: "岩の上の灯台が、うねる波と小さな帆船の上に光を走らせています",
    notes: ["© 2026 Breaker Delta", "Breaker Delta はオープンソースです。"],
  },
  // "Sister beats" (#491, `design/landing/BeatSite.dc.html`): two other
  // beats and "All beats"; one beat and no directory; and each language.
  beats: { ...EN, beats: sisters("en") },
  beatsOne: {
    ...NO_FORM,
    beats: { title: sisters("en").title, links: sisters("en").links.slice(0, 1) },
  },
  beatsZh: { ...EN, beats: sisters("zh") },
  beatsJa: { ...EN, beats: sisters("ja") },
});
