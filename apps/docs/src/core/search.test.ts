import { describe, expect, test } from "bun:test";
import type { DocPage } from "./content.ts";
import { createDocs } from "./docs.ts";
import { blockText, MOST_RESULTS, searchDocs, snippet, wordsOf } from "./search.ts";

const page = (lang: DocPage["lang"], path: string, title: string, order: number): DocPage => ({
  lang,
  path,
  title,
  summary: `${title} summary`,
  updated: "2026-12-11",
  group: "self-hosting",
  order,
  sections: [
    { id: "intro", heading: "Intro", body: ["Run it with Bun and wrangler."] },
    { id: "d1", heading: "Create the D1 database", body: [{ code: "wrangler d1 create x" }] },
  ],
});

const PAGES: DocPage[] = [
  page("en", "/running", "Running", 1),
  page("en", "/cloudflare", "Deploying to Cloudflare", 2),
  {
    ...page("zh", "/cloudflare", "部署到 Cloudflare", 2),
    sections: [{ id: "s1", heading: "创建数据库", body: ["用 wrangler 创建 D1 数据库。"] }],
  },
];

describe("docs search", () => {
  test("every word must match, case ignored; heading matches come first", () => {
    const found = searchDocs("en", "WRANGLER d1", PAGES);
    expect(found.map((r) => r.href)).toEqual(["/running#d1", "/cloudflare#d1"]);
    expect(found[0]?.section).toBe("Create the D1 database");
    expect(searchDocs("en", "bun", PAGES).map((r) => r.href)).toEqual([
      "/running#intro",
      "/cloudflare#intro",
    ]);
  });

  test("the page's own title and summary match too, linking the page", () => {
    const found = searchDocs("en", "deploying", PAGES);
    expect(found[0]).toMatchObject({ href: "/cloudflare", page: "Deploying to Cloudflare" });
    expect(found[0]?.section).toBeUndefined();
  });

  test("Chinese matches as written, and an untranslated page is searched in English", () => {
    expect(searchDocs("zh", "数据库", PAGES).map((r) => r.href)).toEqual([
      "/zh-hans/cloudflare#s1",
    ]);
    expect(searchDocs("zh", "Bun", PAGES).map((r) => r.href)).toEqual(["/zh-hans/running#intro"]);
  });

  test("an empty query finds nothing; words and results are capped", () => {
    expect(searchDocs("en", "   ", PAGES)).toEqual([]);
    expect(wordsOf("a b c d e f g h i j")).toHaveLength(8);
    const many = Array.from({ length: 40 }, (_, i) => page("en", `/p${i}`, `P${i}`, i));
    expect(searchDocs("en", "bun", many)).toHaveLength(MOST_RESULTS);
  });

  test("a snippet marks each word and cuts around the first", () => {
    expect(snippet("Use Wrangler to create a D1 base", ["wrangler", "d1"])).toEqual([
      "Use ",
      { mark: "Wrangler" },
      " to create a ",
      { mark: "D1" },
      " base",
    ]);
    const long = `${"x".repeat(100)} wrangler ${"y".repeat(300)}`;
    const cut = snippet(long, ["wrangler"]);
    expect(cut[0]).toBe("…");
    expect(cut.at(-1)).toBe("…");
    expect(cut).toContainEqual({ mark: "wrangler" });
  });

  test("a block's text: lists, notes, tables and code", () => {
    expect(blockText({ list: ["a", [{ text: "b", strong: true }]] })).toBe("a b");
    expect(blockText({ note: ["n"], tone: "warning" })).toBe("n");
    expect(blockText({ code: "x\n  y" })).toBe("x y");
    expect(blockText({ table: { head: ["h"], rows: [["c"]] } })).toBe("h c");
  });
});

describe("the search page", () => {
  const docs = createDocs(PAGES);
  const get = (path: string) => docs.fetch(new Request(`https://doc.example${path}`));

  test("results in the reader's language, the query kept in the box", async () => {
    const res = await get("/zh-hans/search?q=%E6%95%B0%E6%8D%AE%E5%BA%93");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<html lang="zh-Hans"');
    expect(html).toContain('action="/zh-hans/search"');
    expect(html).toContain('value="数据库"');
    expect(html).toContain('<a class="DocsPage-result" href="/zh-hans/cloudflare#s1">');
    expect(html).toContain("<mark>数据库</mark>");
  });

  test("no query: a prompt and no results; no match: a line saying so", async () => {
    const empty = await (await get("/search")).text();
    expect(empty).toContain("Type a word or two");
    expect(empty).not.toContain("DocsPage-results");
    const none = await (await get("/search?q=zzz")).text();
    expect(none).toContain("Nothing matches.");
  });

  test("every page has the search box, going to the search page in its language", async () => {
    const html = await (await get("/zh-hans/cloudflare")).text();
    expect(html).toContain(
      '<form class="DocsPage-searchForm" action="/zh-hans/search" method="get">',
    );
  });
});
