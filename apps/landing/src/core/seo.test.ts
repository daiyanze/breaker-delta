import { describe, expect, test } from "bun:test";
import { LANGUAGE_TAGS } from "@bd/contracts";
import { BEATS } from "./beats.ts";
import { createLanding } from "./landing.ts";

const landing = createLanding({ beats: BEATS });
const get = (path: string) => landing.fetch(new Request(`https://example.org${path}`));
const head = (html: string) => html.slice(html.indexOf("<head>"), html.indexOf("</head>"));

describe("languages and SEO (ADR 0026 section 6, issue 488)", () => {
  test("/, /zh-hans/, /zh-hant/ and /ja/ are pages in their language, each with all alternates, x-default and its canonical at the official address (issue 647)", async () => {
    for (const [path, lang] of [
      ["/", "en"],
      ["/zh-hans/", "zh"],
      ["/zh-hant/", "zh-Hant"],
      ["/ja/", "ja"],
    ] as const) {
      const res = await get(path);
      expect({ path, status: res.status }).toEqual({ path, status: 200 });
      const html = await res.text();
      expect(html).toContain(`<html lang="${LANGUAGE_TAGS[lang]}"`);
      const h = head(html);
      expect(h).toContain(`<link rel="canonical" href="https://breakerdelta.com${path}"/>`);
      expect(h).toContain('<link rel="alternate" hreflang="en" href="https://breakerdelta.com/"/>');
      expect(h).toContain(
        '<link rel="alternate" hreflang="zh-Hans" href="https://breakerdelta.com/zh-hans/"/>',
      );
      expect(h).toContain(
        '<link rel="alternate" hreflang="zh-Hant" href="https://breakerdelta.com/zh-hant/"/>',
      );
      expect(h).toContain(
        '<link rel="alternate" hreflang="ja" href="https://breakerdelta.com/ja/"/>',
      );
      expect(h).toContain(
        '<link rel="alternate" hreflang="x-default" href="https://breakerdelta.com/"/>',
      );
      expect(h).toContain(`<meta property="og:url" content="https://breakerdelta.com${path}"/>`);
      expect(h).toContain('<meta name="description" content="');
      expect(h).toContain('<meta property="og:description" content="');
      expect(h).toContain('<script type="application/ld+json">');
      expect(h).not.toContain("example.org");
      // Not the official address: never indexed.
      expect(h).toContain('<meta name="robots" content="noindex"/>');
      expect(h).toContain('href="/icons/favicon.svg"');
    }
  });

  test("at the official address the front page may be indexed (issue 647)", async () => {
    for (const path of ["/", "/zh-hans/", "/zh-hant/", "/ja/"]) {
      const res = await landing.fetch(new Request(`https://breakerdelta.com${path}`));
      const h = head(await res.text());
      expect({ path, noindex: h.includes('name="robots"') }).toEqual({ path, noindex: false });
      expect(res.headers.get("x-robots-tag")).toBeNull();
    }
  });

  test("the description is the page's introduction, in its language", async () => {
    const h = head(await (await get("/zh-hans/")).text());
    expect(h).toContain('<meta name="description" content="浪尖每小时读一遍');
  });

  test("the skip link is in the page's language, the site's words", async () => {
    expect(await (await get("/zh-hans/")).text()).toContain(">跳到正文</a>");
    expect(await (await get("/zh-hant/")).text()).toContain(">跳到正文</a>");
    expect(await (await get("/ja/")).text()).toContain(">本文へスキップ</a>");
  });

  test("/en/ and /en redirect to the bare path; /zh-hans and /ja to their slash, /zh to /zh-hans/; the query is kept", async () => {
    for (const [from, to] of [
      ["/en/", "/"],
      ["/en", "/"],
      ["/en/?a=1", "/?a=1"],
      ["/en//evil.example", "/evil.example"],
      ["/en/\\evil.example", "/evil.example"],
      ["/en//evil.example?q=1", "/evil.example?q=1"],
      ["/en/%2F%2Fevil.example", "/%2F%2Fevil.example"],
      ["/zh-hans", "/zh-hans/"],
      ["/ja", "/ja/"],
      // The old Chinese prefix (ADR 0032).
      ["/zh", "/zh-hans/"],
      ["/zh/", "/zh-hans/"],
      ["/zh/?a=1", "/zh-hans/?a=1"],
      ["/zh//evil.example", "/zh-hans/evil.example"],
    ] as const) {
      const res = await get(from);
      expect({ from, status: res.status, location: res.headers.get("location") }).toEqual({
        from,
        status: 301,
        location: to,
      });
    }
  });

  test("an unknown path is a 404 page in its language, linking to that language's front page", async () => {
    const en = await get("/nowhere");
    expect(en.status).toBe(404);
    const enHtml = await en.text();
    expect(enHtml).toContain('<html lang="en"');
    expect(enHtml).toContain('<a href="/">Go to the front page</a>');
    const zh = await get("/zh-hans/nowhere");
    expect(zh.status).toBe(404);
    expect(await zh.text()).toContain('<a href="/zh-hans/">去头版</a>');
  });

  test("the sitemap lists the front page in each language with its alternates", async () => {
    const res = await get("/sitemap.xml");
    expect(res.headers.get("content-type")).toBe("application/xml; charset=utf-8");
    const xml = await res.text();
    for (const loc of [
      "https://example.org/",
      "https://example.org/zh-hans/",
      "https://example.org/zh-hant/",
      "https://example.org/ja/",
    ]) {
      expect(xml).toContain(`<loc>${loc}</loc>`);
    }
    expect(xml.match(/<url>/g)).toHaveLength(4);
    expect(xml.match(/hreflang="zh-Hans"/g)).toHaveLength(4);
    expect(xml.match(/hreflang="zh-Hant"/g)).toHaveLength(4);
  });

  test("HEAD answers the sitemap and robots with their headers and no body", async () => {
    for (const path of ["/sitemap.xml", "/robots.txt", "/nowhere"]) {
      const res = await landing.fetch(
        new Request(`https://example.org${path}`, { method: "HEAD" }),
      );
      expect(res.headers.get("content-type")).toContain("charset=utf-8");
      expect(await res.text()).toBe("");
    }
  });

  test("the 404 page has the icons, as the front pages do", async () => {
    expect(await (await get("/nowhere")).text()).toContain('href="/icons/favicon.svg"');
  });

  test("robots.txt allows all and names the sitemap", async () => {
    expect(await (await get("/robots.txt")).text()).toBe(
      "User-agent: *\nAllow: /\n\nSitemap: https://example.org/sitemap.xml\n",
    );
  });
});
