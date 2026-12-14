import { describe, expect, test } from "bun:test";
import type { DocPage } from "./content.ts";
import { createDocs, PAGE_CACHE } from "./docs.ts";
import { BASELINE_HEADERS } from "./headers.ts";

const page = (lang: DocPage["lang"], path: string, title: string): DocPage => ({
  lang,
  path,
  title,
  summary: `${title} summary`,
  updated: "2026-12-11",
  group: "start",
  order: 0,
  sections: [
    {
      id: "one",
      heading: "One",
      body: [["See ", { text: "the other page", href: "/other#part" }, "."], "Plain text."],
    },
  ],
});

const PAGES: DocPage[] = [
  page("en", "/", "Home"),
  page("en", "/other", "Other"),
  page("zh", "/", "首页"),
  page("zh-Hant", "/", "首頁"),
];
const docs = createDocs(PAGES);
const get = (path: string, method = "GET") =>
  docs.fetch(new Request(`https://doc.example${path}`, { method }));

describe("pages", () => {
  test("English at the bare path, cached for an hour, with the baseline headers", async () => {
    const res = await get("/other");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(PAGE_CACHE);
    for (const [name, value] of Object.entries(BASELINE_HEADERS))
      expect(res.headers.get(name)).toBe(value);
    const html = await res.text();
    expect(html).toContain('<html lang="en"');
    expect(html).toContain("Other summary");
  });

  test("a translated page in its language, its links in that language", async () => {
    const html = await (await get("/zh-hans/")).text();
    expect(html).toContain('<html lang="zh-Hans"');
    expect(html).toContain("首页");
    expect(html).toContain('href="/zh-hans/other#part"');
    expect(html).not.toContain("没有翻译");
  });

  test("Traditional Chinese is served under /zh-hant/ (ADR 0032, section 6)", async () => {
    const res = await get("/zh-hant/");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<html lang="zh-Hant"');
    expect(html).toContain("首頁");
    expect(html).toContain('href="/zh-hant/other#part"');
  });

  test("an untranslated page is the English text, marked, under a line in the reader's language", async () => {
    const res = await get("/zh-hans/other");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("这一页还没有翻译");
    expect(html).toContain('<article class="DocsPage-article" lang="en">');
    expect(html).toContain("Other summary");
    // Its links stay in the reader's language.
    expect(html).toContain('href="/zh-hans/other#part"');
  });

  test("the default language's prefix redirects to the bare path, query kept", async () => {
    const res = await get("/en/other?x=1");
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("/other?x=1");
  });

  test("the old Chinese prefix moves for good to zh-hans, query kept (ADR 0032)", async () => {
    for (const [from, to] of [
      ["/zh", "/zh-hans/"],
      ["/zh/other?x=1", "/zh-hans/other?x=1"],
    ] as const) {
      const res = await get(from);
      expect({ from, status: res.status, to: res.headers.get("location") }).toEqual({
        from,
        status: 301,
        to,
      });
    }
  });

  test("an unknown page is a 404 page in the address's language, not cached", async () => {
    const res = await get("/ja/missing");
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-cache");
    expect(await res.text()).toContain("見つかりません");
  });

  test("HEAD has GET's headers and no body; other methods are refused", async () => {
    const head = await get("/", "HEAD");
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    expect((await get("/", "POST")).status).toBe(405);
  });
});

describe("the layout (ADR 0028, amendment of 2026-12-13)", () => {
  test("every page in the list, the current one marked, and the next page linked", async () => {
    const html = await (await get("/zh-hans/")).text();
    expect(html).toContain(
      '<a class="DocsPage-link" href="/zh-hans/" aria-current="page">首页</a>',
    );
    expect(html).toContain('<a class="DocsPage-link" href="/zh-hans/other">Other</a>');
    expect(html).toContain('<p class="DocsPage-groupName">开始</p>');
    expect(html).toContain(
      'href="/zh-hans/other" rel="next"><span class="DocsPage-stepKicker">下一页</span>Other</a>',
    );
    expect(html).not.toContain('rel="prev"');
    expect(html).toContain('<a class="DocsPage-entry" href="#one">One</a>');
  });
});

describe("the first page's cards", () => {
  test("each card is the page in the reader's language: its name and summary", async () => {
    const withCards = [
      { ...page("en", "/", "Home"), cards: ["/other"] },
      page("en", "/other", "Other"),
      page("zh", "/", "首页"),
      page("zh", "/other", "另一页"),
    ];
    const html = await (
      await createDocs(withCards).fetch(new Request("https://doc.example/zh-hans/"))
    ).text();
    expect(html).toContain(
      '<a class="DocsPage-card" href="/zh-hans/other"><span class="DocsPage-cardTitle">另一页</span>' +
        '<span class="DocsPage-cardText">另一页 summary</span></a>',
    );
    expect(html).toContain("从哪里开始");
  });
});

describe("files", () => {
  test("the sitemap lists every page in every language", async () => {
    const xml = await (await get("/sitemap.xml")).text();
    for (const loc of ["/", "/zh-hans/", "/ja/", "/other", "/zh-hans/other", "/ja/other"])
      expect(xml).toContain(`<loc>https://doc.example${loc}</loc>`);
  });

  test("robots names the sitemap; health answers", async () => {
    expect(await (await get("/robots.txt")).text()).toContain(
      "Sitemap: https://doc.example/sitemap.xml",
    );
    expect(await (await get("/health")).json()).toEqual({ ok: true });
  });
});
