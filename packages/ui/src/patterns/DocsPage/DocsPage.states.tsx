/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { DocsPage, type DocsPageProps } from "./DocsPage.tsx";

// Sample text after the docs site's own pages (`docs/guide`). What sets the
// layout: the number of groups and pages in the left column, the number of
// sections in the right one, a page with no previous page, an untranslated
// page, and each language's own text (ADR 0020, section 12). The pages' real
// text is the docs site's (`apps/docs`).

const GROUPS: DocsPageProps["nav"]["groups"] = [
  { label: "Start", links: [{ href: "/", label: "Breaker Delta docs" }] },
  {
    label: "Reading",
    links: [
      { href: "/reading", label: "Reading" },
      { href: "/front-page", label: "The front page and a topic page" },
      { href: "/track-record", label: "The track record" },
      { href: "/following", label: "Following" },
    ],
  },
  {
    label: "Self-hosting",
    links: [
      { href: "/self-hosting", label: "Self-hosting" },
      { href: "/running", label: "Running" },
      { href: "/cloudflare", label: "Deploying to Cloudflare", current: true },
      { href: "/models", label: "Models" },
    ],
  },
  {
    label: "Operating",
    links: [
      { href: "/desk", label: "The desk" },
      { href: "/settings", label: "Settings" },
    ],
  },
];

const CLOUDFLARE: DocsPageProps = {
  title: "Deploying to Cloudflare.",
  summary: "Run your own Breaker Delta on your own Cloudflare account, as two Workers.",
  group: "Self-hosting",
  updated: { label: "Last updated", date: "2026-12-11", text: "December 11, 2026" },
  nav: { label: "Pages", menu: "All pages", groups: GROUPS },
  contents: "On this page",
  copy: { label: "Copy", copied: "Copied", failed: "Not copied" },
  steps: "Steps",
  search: { action: "/search", label: "Search the docs", button: "Search" },
  pager: {
    label: "Previous and next page",
    prev: { href: "/running", label: "Running", kicker: "Previous" },
    next: { href: "/models", label: "Models", kicker: "Next" },
  },
  sections: [
    {
      id: "what-you-get",
      heading: "What you get",
      body: [
        [
          "The pipeline (",
          { text: "bd-pipeline", code: true },
          ") and the site (",
          { text: "bd-web", code: true },
          ") run as two Workers, with one D1 database and one R2 bucket.",
        ],
      ],
    },
    {
      id: "before-you-start",
      heading: "Before you start",
      body: [
        {
          note: [
            [
              { text: "This needs the Workers Paid plan.", strong: true },
              " To run without paying, use ",
              { text: "the program on your machine", href: "/running" },
              ".",
            ],
          ],
          tone: "warning",
        },
        {
          list: [
            [
              { text: "A Cloudflare account on the Workers Paid plan.", strong: true },
              " A full run goes past the free plan's limits.",
            ],
            [{ text: "R2 turned on", strong: true }, ": open R2 once in the dashboard."],
            [{ text: "git", strong: true }, " and ", { text: "Bun", href: "https://bun.sh" }, "."],
          ],
        },
      ],
    },
    {
      id: "1-get-the-code-and-sign-in",
      heading: "1. Get the code and sign in",
      body: [
        {
          code: "git clone https://github.com/daiyanze/breaker-delta.git\ncd breaker-delta\nbun install\nbun x --bun wrangler login",
        },
      ],
    },
    {
      id: "2-create-the-databases-and-the-bucket",
      heading: "2. Create the databases and the bucket",
      body: [
        {
          code: "bun x --bun wrangler d1 create bd-content\nbun x --bun wrangler d1 create bd-private\nbun x --bun wrangler r2 bucket create bd-blobs",
        },
        [
          { text: "bd-content", code: true },
          " holds what the site shows; ",
          { text: "bd-private", code: true },
          " holds the mailing list, which the site never reads.",
        ],
      ],
    },
  ],
};

// The search page has no group, date or neighbours.
const { group: _group, updated: _updated, pager: _pager, ...SEARCH_BASE } = CLOUDFLARE;

const ZH_GROUPS: DocsPageProps["nav"]["groups"] = [
  { label: "开始", links: [{ href: "/zh/", label: "Breaker Delta 文档" }] },
  {
    label: "读者指南",
    links: [
      { href: "/zh/reading", label: "阅读" },
      { href: "/zh/front-page", label: "头版和话题页" },
    ],
  },
  {
    label: "自部署",
    links: [
      { href: "/zh/self-hosting", label: "自部署" },
      { href: "/zh/cloudflare", label: "部署到 Cloudflare", current: true },
    ],
  },
];

const JA_GROUPS: DocsPageProps["nav"]["groups"] = [
  { label: "はじめに", links: [{ href: "/ja/", label: "Breaker Delta ドキュメント" }] },
  {
    label: "セルフホスト",
    links: [
      { href: "/ja/self-hosting", label: "セルフホスト" },
      { href: "/ja/cloudflare", label: "Cloudflare にデプロイする", current: true },
    ],
  },
];

export default states(DocsPage, {
  default: CLOUDFLARE,
  search: {
    ...SEARCH_BASE,
    title: "Search",
    summary: "Sections that match \u201cwrangler d1\u201d: 2.",
    sections: [],
    search: { action: "/search", label: "Search the docs", button: "Search", query: "wrangler d1" },
    results: {
      label: "Results",
      empty: "Nothing matches.",
      items: [
        {
          href: "/cloudflare#2-create-the-databases-and-the-bucket",
          page: "Deploying to Cloudflare",
          section: "2. Create the databases and the bucket",
          text: [
            "bun x --bun ",
            { mark: "wrangler" },
            " ",
            { mark: "d1" },
            " create bd-content bun x --bun ",
            { mark: "wrangler" },
            " ",
            { mark: "d1" },
            " create bd-private…",
          ],
        },
        {
          href: "/cloudflare#3-create-the-tables",
          page: "Deploying to Cloudflare",
          section: "3. Create the tables",
          text: [
            "bun x --bun ",
            { mark: "wrangler" },
            " ",
            { mark: "d1" },
            " migrations apply bd-content --remote",
          ],
        },
      ],
    },
  },
  searchNone: {
    ...SEARCH_BASE,
    title: "Search",
    summary: "Sections that match \u201czzz\u201d: 0.",
    sections: [],
    search: { action: "/search", label: "Search the docs", button: "Search", query: "zzz" },
    results: { label: "Results", empty: "Nothing matches. Try fewer words.", items: [] },
  },
  first: {
    ...CLOUDFLARE,
    title: "Breaker Delta docs.",
    summary: "How to read Breaker Delta, and how to run your own.",
    group: "Start",
    nav: {
      ...CLOUDFLARE.nav,
      groups: GROUPS.map((g) => ({
        ...g,
        links: g.links.map((l) => ({ href: l.href, label: l.label, current: l.href === "/" })),
      })),
    },
    pager: {
      label: "Previous and next page",
      next: { href: "/reading", label: "Reading", kicker: "Next" },
    },
    cards: {
      label: "Where to start",
      items: [
        {
          href: "/reading",
          title: "Reading",
          text: "What echoes, topics and waves are, and how to read a wave's height.",
        },
        {
          href: "/running",
          title: "Running",
          text: "Run your own Breaker Delta on your machine, from one downloaded file.",
        },
        {
          href: "/self-hosting",
          title: "Self-hosting",
          text: "Run your own Breaker Delta, from choosing where it runs to keeping it running.",
        },
        {
          href: "/desk",
          title: "The desk",
          text: "Set an instance up, record verdicts, correct topics and send the mail.",
        },
      ],
    },
    sections: [
      {
        id: "what-is-here",
        heading: "What is here",
        body: [
          [
            { text: "Reading", href: "/reading" },
            ": echoes, waves, wave height and the track record.",
          ],
        ],
      },
    ],
  },
  untranslated: {
    ...CLOUDFLARE,
    notice: "This page is not translated yet. Here it is in English.",
    textLang: "en",
    group: "自部署",
    nav: { label: "页面", menu: "全部页面", groups: ZH_GROUPS },
    contents: "本页内容",
  },
  zh: {
    title: "部署到 Cloudflare。",
    summary: "在你自己的 Cloudflare 账号上，用两个 Worker 运行你自己的 Breaker Delta。",
    group: "自部署",
    updated: { label: "最后更新", date: "2026-12-11", text: "2026年12月11日" },
    nav: { label: "页面", menu: "全部页面", groups: ZH_GROUPS },
    contents: "本页内容",
    pager: {
      label: "上一页和下一页",
      prev: { href: "/zh/self-hosting", label: "自部署", kicker: "上一页" },
      next: { href: "/zh/models", label: "模型", kicker: "下一页" },
    },
    sections: [
      {
        id: "s1",
        heading: "你会得到什么",
        body: [
          [
            "流水线（",
            { text: "bd-pipeline", code: true },
            "）和站点（",
            { text: "bd-web", code: true },
            "）作为两个 Worker 运行，配一个 D1 数据库和一个 R2 存储桶。",
          ],
        ],
      },
      {
        id: "1",
        heading: "1. 获取代码并登录",
        body: [
          { code: "git clone https://github.com/daiyanze/breaker-delta.git\ncd breaker-delta" },
        ],
      },
    ],
  },
  ja: {
    title: "Cloudflare にデプロイする。",
    summary: "自分の Cloudflare アカウントで、2 つの Worker として Breaker Delta を動かします。",
    group: "セルフホスト",
    updated: { label: "最終更新", date: "2026-12-11", text: "2026年12月11日" },
    nav: { label: "ページ", menu: "すべてのページ", groups: JA_GROUPS },
    contents: "このページの内容",
    pager: {
      label: "前のページと次のページ",
      prev: { href: "/ja/self-hosting", label: "セルフホスト", kicker: "前へ" },
    },
    sections: [
      {
        id: "s1",
        heading: "手に入るもの",
        body: [
          "パイプラインとサイトが 2 つの Worker として動き、D1 データベースと R2 バケットを 1 つずつ使います。",
        ],
      },
    ],
  },
});
