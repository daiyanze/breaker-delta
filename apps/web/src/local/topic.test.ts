import { describe, expect, test } from "bun:test";
import { type Edition, type ReadQueries, type TopicPage, TopicPageSchema } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../core/site.ts";

// #125: the topic page's header, from the read contracts. The site core
// cannot import fixtures (check-deps), so it is checked here.

const SLUG = "chipmaker-board-founder-ceo";

function get(q: ReadQueries | null, path: string, headers: Record<string, string> = {}) {
  return createSite(() => q).fetch(new Request(`http://x${path}`, { headers }));
}

async function topic(q: ReadQueries, slug: string): Promise<TopicPage> {
  const lookup = await q.topic(slug);
  if (lookup?.kind !== "topic") throw new Error(`no topic ${slug}`);
  return lookup.topic;
}

/** The page of the busy set's board 03 topic with `change` made to it. */
async function changed(
  change: Partial<TopicPage>,
  opts: { path?: string; edition?: (e: Edition | null) => Edition | null } = {},
): Promise<string> {
  const base = createFixtureReadQueries("busy");
  const page = TopicPageSchema.parse({ ...(await topic(base, SLUG)), ...change });
  const q: ReadQueries = {
    ...base,
    topic: async () => ({ kind: "topic", topic: page }),
    edition: async () => {
      const e = await base.edition();
      return opts.edition === undefined ? e : opts.edition(e);
    },
  };
  return (await get(q, opts.path ?? `/topic/${SLUG}`)).text();
}

const main = (html: string) => html.slice(html.indexOf("<main"), html.indexOf("</main>") + 7);
/** Each cell's first line and its second, dots left out. */
const cells = (html: string) =>
  [
    ...html.matchAll(
      /<strong class="TopicHeader-main">([^<]*)<\/strong><span class="TopicHeader-note">(.*?)<\/li>/g,
    ),
  ].map((m) => [
    m[1],
    [...(m[2] ?? "").matchAll(/>([^<]+)<\/span>/g)].map((n) => n[1]).join(" | "),
  ]);
const delta = (html: string) =>
  /<strong class="TopicHeader-delta">([^<]*)<\/strong>/.exec(html)?.[1];
const kicker = (html: string) => /<p class="TopicHeader-kicker">([^<]*)<\/p>/.exec(html)?.[1];

describe("the topic page, issue 125", () => {
  test("its header: breadcrumb, buttons, headline, stack, height and the four cells", async () => {
    const res = await get(createFixtureReadQueries("busy"), `/topic/${SLUG}`);
    expect(res.status).toBe(200);
    const html = await res.text();
    const m = main(html);
    expect(html).toContain(
      "<title>Chipmaker board rules out bringing back its founder CEO · Breaker Delta</title>",
    );
    expect(m).toStartWith(
      '<main class="page"><section class="TopicHeader" aria-labelledby="topic-title">',
    );
    expect(m).toContain('</ul></section><section class="WaveLife" aria-labelledby="topic-life">');
    expect(m).toContain(
      '</p></section><section class="Band" aria-labelledby="band-summary"><div class="Band-rail"><h2 id="band-summary" class="Band-name">What happened</h2>',
    );
    expect(m).toContain(
      '<a class="TopicHeader-home" href="/">Front page</a><span aria-hidden="true">/</span><span class="TopicHeader-here" aria-current="page">Founder CEO ousted</span>',
    );
    expect(m).toContain('lang="en">Chipmaker board rules out bringing back its founder CEO</h1>');
    expect(m).toContain('aria-label="Echoes stacking into a wave, 12 layers high"');
    expect(m).toContain('<data class="TopicHeader-number" value="196">196</data>');
    expect(delta(m)).toBe("Up 63% in 24 hours.");
    expect(kicker(m)).toBe("Tallest wave right now");
    expect(cells(m)).toEqual([
      ["Number 1", "of 16 on the front page | of 16"],
      ["6 sources", "independent"],
      ["31 echoes", "fetched so far"],
      ["Nov 12, 18:00", "a wave since then"],
    ]);
    // The page's one h1 is the headline; the wordmark is not a heading, and
    // no section of the masthead is the current page.
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('<a class="Masthead-link" href="/">Front page</a>');
    expect(html).toContain('<div class="DateStrip">');
    expect(html).toContain('<footer class="Footer">');
  });

  test("Copy link copies this page's path in this language; Get the JSON is the topic's", async () => {
    const q = createFixtureReadQueries("busy");
    const en = main(await (await get(q, `/topic/${SLUG}?x=1`)).text());
    expect(en).toContain(
      `<bd-island name="CopyLink" props="{&quot;path&quot;:&quot;/topic/${SLUG}&quot;,&quot;label&quot;:&quot;Copy link&quot;,&quot;copied&quot;:&quot;Copied&quot;,&quot;failed&quot;:&quot;Not copied&quot;}">`,
    );
    expect(en).toContain(`href="/api/v1/topics/${SLUG}" data-variant="secondary">Get the JSON</a>`);
    const zh = main(await (await get(q, `/zh/topic/${SLUG}`)).text());
    expect(zh).toContain(`{&quot;path&quot;:&quot;/zh/topic/${SLUG}&quot;`);
    expect(zh).toContain(`href="/api/v1/topics/${SLUG}"`);
  });

  test("in Chinese and Japanese: its text, its links and the headline in that language", async () => {
    const q = createFixtureReadQueries("busy");
    const zh = main(await (await get(q, `/zh/topic/${SLUG}`)).text());
    expect(zh).toContain('<a class="TopicHeader-home" href="/zh/">头版</a>');
    expect(zh).toMatch(/<h1 [^>]*lang="zh">/);
    expect(kicker(zh)).toBe("此刻最高的浪");
    expect(cells(zh)).toEqual([
      ["第 1 名", "头版共 16 个浪 | 共 16 个"],
      ["6 个来源", "各自独立"],
      ["31 条回波", "目前抓取到的"],
      ["11月12日 18:00", "成浪至今"],
    ]);
    const ja = main(await (await get(q, `/ja/topic/${SLUG}`)).text());
    expect(ja).toContain('<a class="TopicHeader-home" href="/ja/">一面</a>');
    expect(ja).toContain('aria-label="現在の位置"');
    expect(cells(ja)).toEqual([
      ["1 位", "一面の 16 の波のうち | 16 の波のうち"],
      ["情報源 6", "それぞれ独立"],
      ["エコー 31", "これまでに取得"],
      ["11月12日 18:00", "からの波"],
    ]);
  });

  test("a topic with no summary keeps its source's headline, and names no short title it lacks", async () => {
    const q = createFixtureReadQueries("busy");
    const plain = await topic(q, "open-weights-quarter-price");
    expect(plain.summary.status).toBe("none");
    const zh = main(await (await get(q, "/zh/topic/open-weights-quarter-price")).text());
    expect(plain.headlines).toEqual([]);
    expect(zh).toContain(`lang="en">${plain.sourceHeadline.text}</h1>`);
    expect(plain.shortTitles.some((s) => s.lang === "zh")).toBe(false);
    expect(zh).not.toContain("TopicHeader-here");
  });

  test("a withdrawn summary leaves the height and the strip as they are", async () => {
    const q = createFixtureReadQueries("busy");
    expect((await topic(q, "retailer-extension-recall")).summary.status).toBe("withdrawn");
    const res = await get(q, "/topic/retailer-extension-recall");
    expect(res.status).toBe(200);
    const m = main(await res.text());
    expect(delta(m)).toBe("Level over 24 hours.");
    expect(kicker(m)).toBeUndefined();
    expect(cells(m)[0]).toEqual(["Number 14", "of 16 on the front page | of 16"]);
  });

  test("a flat topic says so, with when it went flat and when it became a wave", async () => {
    const q = createFixtureReadQueries("busy");
    const m = main(await (await get(q, "/topic/chipmaker-arizona-plant-delay")).text());
    expect(m).toContain('class="TopicHeader-title TopicHeader-fading"');
    expect(delta(m)).toBe("Down 14% in 24 hours.");
    expect(cells(m)).toEqual([
      ["Flat", "since Nov 12, 09:00"],
      ["3 sources", "independent"],
      ["9 echoes", "fetched so far"],
      ["Nov 6, 09:00", "became a wave"],
    ]);
  });

  test("every topic of every fixture set is served in every language", async () => {
    for (const set of ["busy", "quiet", "fresh"] as const) {
      const q = createFixtureReadQueries(set);
      const { languages, defaultLanguage } = await q.siteMeta();
      const ranking = (await q.edition())?.ranking ?? [];
      for (const row of ranking) {
        for (const lang of languages) {
          const path = `${lang === defaultLanguage ? "" : `/${lang}`}/topic/${row.slug}`;
          const want = (await q.topic(row.slug)) === null ? 404 : 200;
          expect({ path, status: (await get(q, path)).status }).toEqual({ path, status: want });
        }
      }
    }
  });
});

describe("a slug that is not a topic's page", () => {
  test("no topic: 404, in any language and for any text in its place", async () => {
    const q = createFixtureReadQueries("busy");
    for (const slug of ["nope", "constructor", "__proto__", "caf%C3%A9", "a%2Fb", "A B"]) {
      for (const prefix of ["", "/zh"]) {
        const res = await get(q, `${prefix}/topic/${slug}`);
        expect({ slug, status: res.status }).toEqual({ slug, status: 404 });
        expect(await res.text()).toBe("not found");
      }
    }
    expect((await get(q, "/topic/")).status).toBe(404);
    expect((await get(q, `/topic/${SLUG}/more`)).status).toBe(404);
    expect((await get(createFixtureReadQueries("fresh"), `/topic/${SLUG}`)).status).toBe(404);
  });

  test("a merged topic moves permanently to the surviving one, in its language, query kept", async () => {
    const q = createFixtureReadQueries("busy");
    for (const [path, to] of [
      ["/topic/chipmaker-founder-ousted", `/topic/${SLUG}`],
      ["/zh/topic/chipmaker-founder-ousted?a=1", `/zh/topic/${SLUG}?a=1`],
    ] as const) {
      const res = await get(q, path);
      expect(res.status).toBe(301);
      expect(res.headers.get("location")).toBe(to);
    }
  });

  test("with no query layer the placeholder is served, as at /", async () => {
    const res = await get(null, `/topic/${SLUG}`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("The site arrives in milestone M3.");
  });
});

describe("the change under the height", () => {
  test("a wave with no change 24 hours ago says when it formed, in the site's time zone", async () => {
    // The busy edition is 2026-11-19 14:00 in Tokyo.
    for (const [formedAt, want] of [
      ["2026-11-18T15:30:00Z", "New today."],
      ["2026-11-18T14:00:00Z", "Formed yesterday."],
      ["2026-11-12T09:00:00Z", "Up again after going flat."],
    ] as const) {
      expect(delta(await changed({ change24h: null, formedAt }))).toBe(want);
    }
  });

  test("a flat topic, or a site before its first run, with no change says nothing", async () => {
    const flat = {
      change24h: null,
      state: "flat" as const,
      rank: null,
      wentFlatAt: "2026-11-18T09:00:00+09:00",
    };
    expect(delta(await changed(flat))).toBeUndefined();
    expect(delta(await changed({ change24h: null }, { edition: () => null }))).toBeUndefined();
  });

  test("a flat topic is set as going out even when it is level or up", async () => {
    const flat = { state: "flat" as const, rank: null, wentFlatAt: "2026-11-18T09:00:00+09:00" };
    for (const change24h of [0, 5, null]) {
      expect(await changed({ ...flat, change24h })).toContain("TopicHeader-fading");
    }
  });

  test("down is going out; a rounded 0 is level and is not", async () => {
    const down = await changed({ change24h: -0.6 });
    expect(delta(down)).toBe("Down 1% in 24 hours.");
    expect(down).toContain("TopicHeader-fading");
    const level = await changed({ change24h: -0.4 });
    expect(delta(level)).toBe("Level over 24 hours.");
    expect(level).not.toContain("TopicHeader-fading");
  });

  test("the kicker is the tallest wave's only, and says if it formed today", async () => {
    expect(kicker(await changed({ rank: 2 }))).toBeUndefined();
    expect(kicker(await changed({ formedAt: "2026-11-19T09:00:00+09:00" }))).toBe(
      "Formed today, already the tallest",
    );
  });
});

describe("the four cells", () => {
  test("one source and one echo are singular", async () => {
    const one = (await topic(createFixtureReadQueries("busy"), SLUG)).clippings.slice(0, 1);
    const html = await changed({ sourceCount: 1, echoCount: 1, clippings: one });
    expect(cells(html).slice(1, 3)).toEqual([
      ["1 source", "independent"],
      ["1 echo", "fetched so far"],
    ]);
  });

  test("a dot per fetch group, solid where the story started", async () => {
    const page = await topic(createFixtureReadQueries("busy"), SLUG);
    const groups = new Set(page.clippings.map((c) => c.groupId));
    const started = new Set(
      page.clippings.filter((c) => c.role === "origin").map((c) => c.groupId),
    );
    expect(groups.size).toBe(page.sourceCount);
    const html = await changed({});
    expect(html.match(/<span class="TopicHeader-dot">/g)).toHaveLength(started.size);
    expect(html.match(/<span class="TopicHeader-dot TopicHeader-ring">/g)).toHaveLength(
      groups.size - started.size,
    );
    expect(html).toContain(
      `aria-label="${started.size} where it started, ${groups.size - started.size} that picked it up"`,
    );
  });

  test("no dots when the echoes' groups do not add up to the source count", async () => {
    const html = await changed({ sourceCount: 7 });
    expect(cells(html)[1]).toEqual(["7 sources", "independent"]);
    expect(html).not.toContain("TopicHeader-dot");
  });

  test("a rank with no edition, and a flat topic with no time, name neither", async () => {
    expect(cells(await changed({}, { edition: () => null }))[0]).toEqual([
      "Number 1",
      "by wave height",
    ]);
    const flat = { state: "flat" as const, rank: null, wentFlatAt: null };
    expect(cells(await changed(flat))[0]).toEqual(["Flat", "not a wave right now"]);
  });

  test("times are the site's, not the machine's", async () => {
    const html = await changed({ formedAt: "2026-12-31T15:05:00Z" });
    expect(cells(html)[3]?.[0]).toBe("Jan 1, 00:05");
  });
});

// #126: the life of a wave, under the header. How it words its moments, its
// ticks and its table: `core/pages/life.test.ts`.
describe("the life of a wave, issue 126", () => {
  const items = (html: string) =>
    [
      ...html.matchAll(
        /<time class="WaveLife-time" datetime="[^"]+">([^<]+)<\/time> <span class="[^"]+">([^<]+)</g,
      ),
    ].map((m) => `${m[1]?.replaceAll("\u00a0", " ")}: ${m[2]}`);
  const tables = (html: string) => html.match(/<tbody>(.*?)<\/tbody>/)?.[1] ?? "";

  test("the board's topic: its annotations in order, a point per run, a table of days", async () => {
    const q = createFixtureReadQueries("busy");
    const m = main(await (await get(q, `/topic/${SLUG}`)).text());
    expect(items(m)).toEqual([
      "Nov 12, 18:00: became a wave",
      "Nov 12, 18:00: new summary",
      "Nov 13, 21:00: high water, 205",
      "Nov 14, 10:00: another topic merged in",
      "Nov 16, 09:00: new summary",
      "Nov 18, 09:30: summary corrected",
      "Nov 19, 14:08: new summary",
    ]);
    expect(m.replaceAll("\u00a0", " ")).toContain(
      'aria-label="Wave height from Nov 12, 18:00 to Nov 19, 14:00: 60 at the first scan, 205 at high water on Nov 13, 21:00, 196 at the last scan."',
    );
    expect(tables(m).match(/<tr>/g)).toHaveLength(8);
    expect(m).not.toContain("data-today");
  });

  test("in Chinese and Japanese", async () => {
    const q = createFixtureReadQueries("busy");
    const zh = main(await (await get(q, `/zh/topic/${SLUG}`)).text());
    expect(zh).toContain(">一个浪的一生</h2>");
    expect(items(zh)[2]).toBe("11月13日 21:00: 满潮，205");
    const ja = main(await (await get(q, `/ja/topic/${SLUG}`)).text());
    expect(ja).toContain(">波の一生</h2>");
    expect(items(ja)[5]).toBe("11月18日 09:30: 要約の訂正");
  });

  test("one point: formed, its height, nothing more", async () => {
    const q = createFixtureReadQueries("busy");
    const m = main(await (await get(q, "/topic/open-weights-quarter-price")).text());
    expect(items(m)).toEqual(["Nov 19, 14:00: became a wave"]);
    expect(m).toContain("data-today");
    expect(m).not.toContain("WaveLife-line");
    expect(m).not.toContain("NaN");
  });

  test("a withdrawn summary and a flat topic have their moments", async () => {
    const q = createFixtureReadQueries("busy");
    const withdrawn = main(await (await get(q, "/topic/retailer-extension-recall")).text());
    expect(items(withdrawn).at(-1)).toBe("Nov 19, 12:20: summary withdrawn");
    const flat = main(await (await get(q, "/topic/chipmaker-arizona-plant-delay")).text());
    expect(items(flat)).toEqual([
      "Nov 6, 09:00: became a wave",
      "Nov 6, 09:00: new summary",
      "Nov 10, 09:00: high water, 142",
      "Nov 12, 09:00: went flat",
    ]);
  });

  test("no annotations: the forming and the peak the topic has in fields", async () => {
    const base = await topic(createFixtureReadQueries("busy"), SLUG);
    const html = await changed({ history: { ...base.history, annotations: [] } });
    expect(items(html)).toEqual(["Nov 12, 18:00: became a wave", "Nov 13, 21:00: high water, 205"]);
  });

  test("a year of hourly scans and many moments: a small drawing, a row a day", async () => {
    const start = Date.parse("2025-11-12T18:00:00+09:00");
    const iso = (h: number) => new Date(start + h * 3_600_000).toISOString();
    const html = await changed({
      formedAt: iso(0),
      history: {
        points: Array.from({ length: 8900 }, (_, h) => ({
          slot: "20251112T0900",
          at: iso(h),
          height: 100 + 90 * Math.sin(h / 50),
        })),
        annotations: Array.from({ length: 80 }, (_, i) => ({
          at: iso(i * 100),
          kind: "summary" as const,
        })),
      },
    });
    expect(items(html)).toHaveLength(82);
    expect(items(html)[0]).toBe("Nov 12, 2025, 18:00: became a wave");
    expect(html.match(/WaveLife-line" d="([^"]*)"/)?.[1]?.length).toBeLessThan(20_000);
    expect(tables(html).match(/<tr>/g)).toHaveLength(372);
  });
});

describe("model and source text renders as text", () => {
  test("a headline and a short title with markup add no element and no link", async () => {
    const text = '"><a href="javascript:alert(1)">x</a><script>alert(1)</script>';
    const html = await changed({
      headlines: [{ lang: "en", text }],
      shortTitles: [{ lang: "en", text }],
    });
    const m = main(html);
    expect(m).not.toContain("<script");
    expect(m).not.toContain('href="javascript');
    expect([...m.matchAll(/href="([^"]+)"/g)].map((x) => x[1])).toEqual([
      "/",
      `/api/v1/topics/${SLUG}`,
      `/zh/topic/${SLUG}`,
      `/ja/topic/${SLUG}`,
      "/about#who",
    ]);
    expect(html.match(/<title>/g)).toHaveLength(1);
  });
});
