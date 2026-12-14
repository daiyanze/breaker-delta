import { describe, expect, test } from "bun:test";
import type { DocPage } from "./content.ts";
import { createDocs } from "./docs.ts";
import { DOCS_ORIGIN } from "./pages.tsx";

// #647: the docs are indexed at their own address only, and every page
// names its address there, with a description and share tags.

const page = (lang: DocPage["lang"], path: string, title: string): DocPage => ({
  lang,
  path,
  title,
  summary: `${title} summary`,
  updated: "2026-12-11",
  group: "start",
  order: 0,
  sections: [{ id: "one", heading: "One", body: ["Plain text."] }],
});

const docs = createDocs([
  page("en", "/", "Home"),
  page("en", "/other", "Other"),
  page("zh", "/other", "其他"),
]);
const NOINDEX = '<meta name="robots" content="noindex"/>';

async function head(origin: string, path: string) {
  const html = await (await docs.fetch(new Request(origin + path))).text();
  return html.slice(0, html.indexOf("</head>"));
}

describe("search engines (issue 647)", () => {
  test("at the docs' own address a page may be indexed, with its description and canonical", async () => {
    const h = await head(DOCS_ORIGIN, "/zh-hans/other");
    expect(h).not.toContain(NOINDEX);
    expect(h).toContain(`<link rel="canonical" href="${DOCS_ORIGIN}/zh-hans/other"/>`);
    expect(h).toContain('<meta name="description" content="其他 summary"/>');
    expect(h).toContain('<meta property="og:description" content="其他 summary"/>');
    expect(h).toContain(`<meta property="og:url" content="${DOCS_ORIGIN}/zh-hans/other"/>`);
    expect(h).toContain('<meta property="og:type" content="article"/>');
    expect(h).toContain(`<link rel="alternate" hreflang="en" href="${DOCS_ORIGIN}/other"/>`);
    const ld = JSON.parse(
      h.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1] ?? "{}",
    );
    expect(ld["@graph"][1]).toMatchObject({
      "@type": "TechArticle",
      url: `${DOCS_ORIGIN}/zh-hans/other`,
      description: "其他 summary",
      dateModified: "2026-12-11",
      inLanguage: "zh-Hans",
    });
  });

  test("at another address the page is noindex and points to the docs' own", async () => {
    const h = await head("https://bd-docs.example.workers.dev", "/other");
    expect(h).toContain(NOINDEX);
    expect(h).toContain(`<link rel="canonical" href="${DOCS_ORIGIN}/other"/>`);
    expect(h).not.toContain("workers.dev");
  });

  test("search results are never indexed and have no canonical", async () => {
    const h = await head(DOCS_ORIGIN, "/search?q=home");
    expect(h).toContain(NOINDEX);
    expect(h).not.toContain('rel="canonical"');
  });

  test("an unknown page is never indexed", async () => {
    expect(await head(DOCS_ORIGIN, "/nowhere")).toContain(NOINDEX);
  });
});
