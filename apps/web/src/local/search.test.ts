import { describe, expect, test } from "bun:test";
import type { ReadQueries, SearchResult } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../core/site.ts";

// The search page (#142), as the site serves it, on the fixture sets. The
// site core cannot import fixtures (check-deps), so it is checked here.

async function page(q: ReadQueries, path: string): Promise<string> {
  const res = await createSite(() => q).fetch(new Request(`http://x${path}`));
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  return res.text();
}

const main = (html: string) => html.slice(html.indexOf("<main"), html.indexOf("</main>"));
const title = (html: string) => /<title>([^<]*)<\/title>/.exec(html)?.[1];
const bands = (html: string) => [...html.matchAll(/<h2 id="band-(\w+)"/g)].map((m) => m[1]);

describe("the search page, issue 142", () => {
  const busy = createFixtureReadQueries("busy");

  test("the query is in the URL: the page for it is a plain GET that can be shared", async () => {
    const html = await page(busy, "/search?q=chipmaker");
    expect(html).toContain('<form class="SearchBox-form" action="/search" method="get">');
    expect(html).toContain('type="search" name="q" value="chipmaker"');
    // The same address gives the same page.
    expect(main(await page(busy, "/search?q=chipmaker"))).toBe(main(html));
    expect(main(html)).not.toContain("<bd-island");
  });

  test("the count is the title's first words and the status under the box", async () => {
    const html = await page(busy, "/search?q=chipmaker");
    expect(title(html)).toBe(
      "2 waves, 31 echoes and 1 source mention “chipmaker” · Search · Breaker Delta",
    );
    expect(html).toContain(
      '<p class="SearchBox-summary" role="status">2 waves, 31 echoes and 1 source mention “chipmaker”. Echo headlines are searched exactly as their sources published them.</p>',
    );
    // Another query, another count in the title.
    const none = await page(busy, "/search?q=quantum%20toaster");
    expect(title(none)).toBe(
      "Nothing on the horizon for “quantum toaster”. · Search · Breaker Delta",
    );
  });

  test("filters carry each section's count, each its own URL", async () => {
    const html = await page(busy, "/search?q=chipmaker");
    expect(html).toContain(
      '<nav class="Filters" aria-label="Filter"><a class="Filters-item" href="/search?q=chipmaker" aria-current="page">Everything</a><a class="Filters-item" href="/search?q=chipmaker&amp;in=waves">Waves, 2</a><a class="Filters-item" href="/search?q=chipmaker&amp;in=echoes">Echoes, 31</a><a class="Filters-item" href="/search?q=chipmaker&amp;in=sources">Sources, 1</a></nav>',
    );
    const echoes = await page(busy, "/search?q=chipmaker&in=echoes");
    expect(bands(echoes)).toEqual(["echoes"]);
    expect(echoes).toContain(
      'href="/search?q=chipmaker&amp;in=echoes" aria-current="page">Echoes, 31</a>',
    );
    // The fixture lists 3 of the 31, as a query layer cuts at feedLimit.
    expect(echoes).toContain('<p class="SearchResults-after">The newest 3 of 31 are listed.</p>');
    expect(bands(await page(busy, "/search?q=chipmaker&in=nonsense"))).toEqual([
      "waves",
      "echoes",
      "sources",
    ]);
  });

  test("three sections; up waves first by height, flat ones after in ink-2", async () => {
    const html = main(await page(busy, "/search?q=chipmaker"));
    expect(bands(html)).toEqual(["waves", "echoes", "sources"]);
    const waves = [
      ...html.matchAll(/class="SearchResults-title( SearchResults-flat)?" data-kind="wave"/g),
    ];
    expect(waves.map((m) => m[1] !== undefined)).toEqual([false, true]);
    expect(html).toContain('<data class="SearchResults-number" value="196">196</data>');
    expect(html).toContain('<span class="SearchResults-tag">Went flat</span>');
    expect(html).toContain(
      '<mark class="SearchResults-mark">Chipmaker</mark> board rules out bringing back its founder CEO',
    );
    expect(html).toContain(
      "Single items from single sources, newest first. The last 14 days are searched.",
    );
  });

  test("the page keeps the read contract's order: it never reorders waves", async () => {
    const real = await busy.search("chipmaker");
    const [up, flat] = real.waves;
    if (up === undefined || flat === undefined) throw new Error("fixture changed");
    const taller = { ...up, slug: "taller", height: 300 };
    const q: ReadQueries = {
      ...busy,
      search: async (): Promise<SearchResult> => ({
        ...real,
        counts: { ...real.counts, waves: 3 },
        waves: [taller, up, flat],
      }),
    };
    const html = main(await page(q, "/search?q=chipmaker"));
    const hrefs = [...html.matchAll(/data-kind="wave" href="\/topic\/([\w-]+)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual(["taller", up.slug, flat.slug]);
  });

  test("everything on the page: the first echoes, then a link to the rest under &in=echoes", async () => {
    const real = await busy.search("chipmaker");
    const [first] = real.echoes;
    if (first === undefined) throw new Error("fixture changed");
    const six = [1, 2, 3, 4, 5, 6].map((n) => ({ ...first, id: `${first.id}-${n}` }));
    const q: ReadQueries = { ...busy, search: async () => ({ ...real, echoes: six }) };
    const everything = main(await page(q, "/search?q=chipmaker"));
    expect([...everything.matchAll(/class="SearchResults-title" data-kind="echo"/g)]).toHaveLength(
      3,
    );
    expect(everything).toContain('href="/search?q=chipmaker&amp;in=echoes">Show 3 more echoes</a>');
    const echoes = main(await page(q, "/search?q=chipmaker&in=echoes"));
    expect([...echoes.matchAll(/class="SearchResults-title" data-kind="echo"/g)]).toHaveLength(6);
    expect(echoes).not.toContain("more echoes");
  });

  test("nothing found: the telescope, one sentence and two ways out: the waves up now and the sources", async () => {
    const html = main(await page(busy, "/search?q=quantum%20toaster"));
    expect(html).not.toContain("SearchBox-summary");
    expect(html).not.toContain("Filters");
    expect(html).toContain('<svg class="SearchNone-art"');
    expect(html).toContain(
      '<a class="Button" href="/">See the 16 waves up now</a><a class="SearchNone-link" href="/sources">Check the sources</a>',
    );
  });

  test("before a search: the box alone, and the title without a count", async () => {
    const html = await page(busy, "/search");
    expect(title(html)).toBe("Search · Breaker Delta");
    expect(main(html)).not.toContain("SearchResults");
    expect(main(html)).not.toContain("SearchNone");
    expect(main(await page(busy, "/search?q=%20%20"))).not.toContain("SearchNone");
  });

  test("the query is text: escaped in the box, the title and the sentence", async () => {
    const q: ReadQueries = {
      ...busy,
      search: async (query) => ({ ...(await busy.search("chipmaker")), query }),
    };
    const html = await page(q, `/search?q=${encodeURIComponent('<script>alert(1)</script>"&')}`);
    expect(html).not.toContain("<script>alert");
    expect(html).toContain('value="&lt;script>alert(1)&lt;/script>&quot;&amp;"');
    expect(title(html)).toContain("“&lt;script>alert(1)&lt;/script>&quot;&amp;”");
    expect(html).toContain(
      'href="/search?q=%3Cscript%3Ealert%281%29%3C%2Fscript%3E%22%26&amp;in=waves"',
    );
  });

  test("in Chinese and Japanese: the page's own words and paths", async () => {
    const zh = await page(busy, "/zh-hans/search?q=chipmaker");
    expect(zh).toContain('action="/zh-hans/search"');
    expect(zh).toContain('<label for="search-q-');
    expect(zh).toContain(">搜索标题、摘要和来源名称</label>");
    expect(zh).toContain("2 个浪、31 条回波和 1 个来源提到“chipmaker”。");
    expect(zh).toContain('href="/zh-hans/search?q=chipmaker&amp;in=echoes">回波，31</a>');
    const ja = await page(busy, "/ja/search?q=chipmaker");
    expect(ja).toContain("「chipmaker」を含むのは波 2 件、エコー 31 件、ソース 1 件。");
  });

  test("an echo whose address is not a web address is a row, not a link", async () => {
    const real = await busy.search("chipmaker");
    const [first] = real.echoes;
    if (first === undefined) throw new Error("fixture changed");
    const q: ReadQueries = {
      ...busy,
      search: async () => ({ ...real, echoes: [{ ...first, url: "javascript:alert(1)" }] }),
    };
    const html = main(await page(q, "/search?q=chipmaker&in=echoes"));
    expect(html).not.toContain("javascript:");
    expect(html).toContain('<div class="SearchResults-row" data-kind="echo">');
  });
});
