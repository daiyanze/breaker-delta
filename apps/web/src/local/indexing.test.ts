import { describe, expect, test } from "bun:test";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../core/site.ts";

// #647: search engines index the site at its canonical origin only, and
// every address of the site names the page there.

const CANONICAL = "https://news.example";
const OTHER = "https://bd-web.example.workers.dev";
const SLUG = "chipmaker-board-founder-ceo";
const NOINDEX = '<meta name="robots" content="noindex"/>';

function site(canonicalOrigin: string) {
  const q = createFixtureReadQueries("busy");
  const meta = q.siteMeta();
  const s = createSite(() => ({
    ...q,
    siteMeta: async () => ({ ...(await meta), canonicalOrigin }),
  }));
  return async (origin: string, path: string) => {
    const res = await s.fetch(new Request(origin + path));
    const html = await res.text();
    return { status: res.status, head: html.slice(0, html.indexOf("</head>")) };
  };
}

/** Public pages a search engine should list, in more than one language. */
const PUBLIC = [
  "/",
  "/zh-hans/",
  "/ja/",
  `/topic/${SLUG}`,
  `/zh-hans/topic/${SLUG}`,
  "/about",
  "/waves",
];

describe("indexing (issue 647)", () => {
  test("at the canonical origin a public page may be indexed and names itself canonical", async () => {
    const get = site(CANONICAL);
    for (const path of PUBLIC) {
      const { status, head } = await get(CANONICAL, path);
      expect([path, status]).toEqual([path, 200]);
      expect([path, head.includes(NOINDEX)]).toEqual([path, false]);
      expect(head).toContain(`<link rel="canonical" href="${CANONICAL}${path}"/>`);
    }
  });

  test("at another address the page is noindex and points to the canonical one", async () => {
    const get = site(CANONICAL);
    const { head } = await get(OTHER, `/zh-hans/topic/${SLUG}`);
    expect(head).toContain(NOINDEX);
    expect(head).toContain(`<link rel="canonical" href="${CANONICAL}/zh-hans/topic/${SLUG}"/>`);
    expect(head).toContain(
      `<link rel="alternate" hreflang="en" href="${CANONICAL}/topic/${SLUG}"/>`,
    );
    expect(head).not.toContain(OTHER);
  });

  test("the canonical link leaves the query out", async () => {
    const { head } = await site(CANONICAL)(CANONICAL, "/changes?type=wave_formed");
    expect(head).toContain(`<link rel="canonical" href="${CANONICAL}/changes"/>`);
  });

  test("search results, an unknown page and the desk are never indexed", async () => {
    const get = site(CANONICAL);
    for (const path of ["/search?q=chip", "/no-such-page", "/admin"]) {
      const { head } = await get(CANONICAL, path);
      expect([path, head.includes(NOINDEX)]).toEqual([path, true]);
      expect([path, head.includes('rel="canonical"')]).toEqual([path, false]);
    }
  });

  test("with no canonical origin every page is noindex, with no canonical link", async () => {
    const get = site("");
    for (const path of PUBLIC) {
      const { head } = await get(CANONICAL, path);
      expect([path, head.includes(NOINDEX)]).toEqual([path, true]);
      expect([path, head.includes('rel="canonical"')]).toEqual([path, false]);
    }
  });
});
