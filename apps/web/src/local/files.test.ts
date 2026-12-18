import { describe, expect, test } from "bun:test";
import { createFixtureReadQueries } from "@bd/fixtures";
import { serveSitemap, xml } from "../core/files.ts";
import { handle } from "../select.ts";

const vars = (set: string) => ({ READ_SOURCE: "fixtures", FIXTURE_SET: set });

/** A request as a crawler sends it: from outside the site, asking for Chinese. */
const get = (path: string, set = "busy") =>
  handle(new Request(`http://x${path}`, { headers: { "accept-language": "zh" } }), vars(set));

describe("the site's machine-readable files (#67)", () => {
  test("xml escapes the five XML characters", () => {
    expect(xml(`a & <b> "c" 'd'`)).toBe("a &amp; &lt;b&gt; &quot;c&quot; &apos;d&apos;");
  });

  test("xml drops characters XML 1.0 forbids from a fetched headline", () => {
    const headline = "Rates rise\u0007 again\u0000\u001F\uFFFE\uFFFF\uD800 \u{1F30A}";
    expect(xml(headline)).toBe("Rates rise again \u{1F30A}");
    expect(xml("tab\tline\ncr\r\u00E9\uE000\uFFFD")).toBe("tab\tline\ncr\r\u00E9\uE000\uFFFD");
  });

  test("the feed holds the waves formed, in the language of its address", async () => {
    const res = await get("/zh-hans/feed.xml");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toStartWith("application/atom+xml");
    const body = await res.text();
    expect(body).toContain('<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="zh-Hans">');
    expect(body).toContain(
      '<link rel="self" type="application/atom+xml" href="http://x/zh-hans/feed.xml"/>',
    );
    expect(body.match(/<entry>/g)?.length).toBeGreaterThan(0);
    expect(body).toMatch(
      /<link rel="alternate" type="text\/html" href="http:\/\/x\/zh-hans\/topic\//,
    );
  });

  test("the root files are not sent to another language by Accept-Language", async () => {
    for (const path of ["/feed.xml", "/sitemap.xml", "/robots.txt", "/llms.txt"]) {
      expect((await get(path)).status).toBe(200);
    }
  });

  test("only the feed has an address per language", async () => {
    expect((await get("/zh-hans/feed.xml")).status).toBe(200);
    for (const path of ["/zh-hans/sitemap.xml", "/zh-hans/robots.txt", "/zh-hans/llms.txt"]) {
      expect((await get(path)).status).toBe(404);
    }
  });

  test("the sitemap lists each page in every enabled language", async () => {
    const body = await (await get("/sitemap.xml")).text();
    for (const loc of ["http://x/", "http://x/zh-hans/", "http://x/ja/", "http://x/ja/sources"]) {
      expect(body).toContain(`<loc>${loc}</loc>`);
    }
    expect(body).not.toContain("/search");
  });

  test("the sitemap reads the two lists and no page (a topic or source page per row went past D1's limit)", async () => {
    const fixtures = createFixtureReadQueries("busy");
    const reads: string[] = [];
    const queries = new Proxy(fixtures, {
      get: (target, key: keyof typeof fixtures) => {
        const value = target[key];
        if (typeof value !== "function") return value;
        return (...args: unknown[]) => {
          reads.push(key);
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      },
    });
    const [edition, sources] = await Promise.all([fixtures.edition(), fixtures.sources()]);
    const res = await serveSitemap(
      new URL("http://x/sitemap.xml"),
      queries,
      await fixtures.siteMeta(),
    );
    expect(reads.sort()).toEqual(["edition", "sources"]);
    const body = await res.text();
    expect(edition?.ranking.length).toBeGreaterThan(0);
    for (const row of edition?.ranking ?? []) expect(body).toContain(`/topic/${row.slug}</loc>`);
    expect(sources.groups.length).toBeGreaterThan(0);
    for (const group of sources.groups) {
      expect(body).toContain(`/sources/${encodeURIComponent(group.id)}</loc>`);
    }
  });

  test("an English-only site's sitemap has no language prefix and no alternates", async () => {
    const body = await (await get("/sitemap.xml", "quiet")).text();
    expect(body).not.toMatch(/<loc>http:\/\/x\/(zh|ja)\//);
    expect(body).not.toContain("<xhtml:link");
  });

  test("robots.txt names the sitemap and keeps crawlers out of search", async () => {
    const body = await (await get("/robots.txt")).text();
    expect(body).toContain("Sitemap: http://x/sitemap.xml");
    expect(body).toContain("Disallow: /search\n");
    expect(body).toContain("Disallow: /zh-hans/search\n");
  });

  test("llms.txt describes the site and links its feed", async () => {
    const res = await get("/llms.txt");
    expect(res.headers.get("content-type")).toStartWith("text/markdown");
    const body = await res.text();
    expect(body).toStartWith("# ");
    expect(body).toContain("(http://x/feed.xml)");
  });

  test("every page links the feed in its language", async () => {
    const html = await (await get("/ja/")).text();
    expect(html).toContain('type="application/atom+xml"');
    expect(html).toContain('href="/ja/feed.xml"');
  });
});
