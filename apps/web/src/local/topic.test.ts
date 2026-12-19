import { describe, expect, test } from "bun:test";
import type { Language } from "@bd/contracts";
import { type Edition, type ReadQueries, type TopicPage, TopicPageSchema } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { CLIPPINGS_SCREEN } from "@bd/ui/tokens";
import { prefixOf } from "../core/languages.ts";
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
      '<main class="page" id="main" tabindex="-1"><section class="TopicHeader" aria-labelledby="topic-title">',
    );
    expect(m).toContain('</ul></section><section class="WaveLife" aria-labelledby="topic-life">');
    expect(m).toContain(
      '</p></section><section class="Band" aria-labelledby="band-summary"><div class="Band-rail"><h2 id="band-summary" class="Band-name">What happened</h2>',
    );
    expect(m).toContain('</section><section class="Band" aria-labelledby="band-clippings">');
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
      ["31 echoes", "fetched and linked below"],
      ["Nov 12, 18:00", "a wave since then"],
    ]);
    // The page's one h1 is the headline; the wordmark is not a heading, and
    // no section of the masthead is the current page.
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('<a class="Masthead-link" href="/">Front page</a>');
    expect(html).toContain('<p class="Masthead-edition">');
    expect(html).toContain('<footer class="Footer">');
  });

  test("Copy link copies this page's path in this language; Get the JSON is the topic's", async () => {
    const q = createFixtureReadQueries("busy");
    const en = main(await (await get(q, `/topic/${SLUG}?x=1`)).text());
    expect(en).toContain(
      `<bd-island name="CopyLink" props="{&quot;path&quot;:&quot;/topic/${SLUG}&quot;,&quot;label&quot;:&quot;Copy link&quot;,&quot;copied&quot;:&quot;Copied&quot;,&quot;failed&quot;:&quot;Not copied&quot;}">`,
    );
    expect(en).toContain(`href="/api/v1/topics/${SLUG}" data-variant="secondary">Get the JSON</a>`);
    const zh = main(await (await get(q, `/zh-hans/topic/${SLUG}`)).text());
    expect(zh).toContain(`{&quot;path&quot;:&quot;/zh-hans/topic/${SLUG}&quot;`);
    expect(zh).toContain(`href="/api/v1/topics/${SLUG}"`);
  });

  test("in Chinese and Japanese: its text, its links and the headline in that language", async () => {
    const q = createFixtureReadQueries("busy");
    const zh = main(await (await get(q, `/zh-hans/topic/${SLUG}`)).text());
    expect(zh).toContain('<a class="TopicHeader-home" href="/zh-hans/">头版</a>');
    expect(zh).toMatch(/<h1 [^>]*lang="zh">/);
    expect(kicker(zh)).toBe("此刻最高的浪");
    expect(cells(zh)).toEqual([
      ["第 1 名", "头版共 16 个浪 | 共 16 个"],
      ["6 个来源", "各自独立"],
      ["31 条回波", "已抓取，链接见下"],
      ["11月12日 18:00", "成浪至今"],
    ]);
    const ja = main(await (await get(q, `/ja/topic/${SLUG}`)).text());
    expect(ja).toContain('<a class="TopicHeader-home" href="/ja/">一面</a>');
    expect(ja).toContain('aria-label="現在の位置"');
    expect(cells(ja)).toEqual([
      ["1 位", "一面の 16 の波のうち | 16 の波のうち"],
      ["情報源 6", "それぞれ独立"],
      ["エコー 31", "取得済み、下にリンク"],
      ["11月12日 18:00", "からの波"],
    ]);
  });

  test("a topic with no summary keeps its source's headline, and names no short title it lacks", async () => {
    const q = createFixtureReadQueries("busy");
    const plain = await topic(q, "open-weights-quarter-price");
    expect(plain.summary.status).toBe("none");
    const zh = main(await (await get(q, "/zh-hans/topic/open-weights-quarter-price")).text());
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

  test("a flat topic (issue 151, board 44): a line at the top, its peak, faded, and when it formed, peaked, went flat and its sources", async () => {
    const q = createFixtureReadQueries("busy");
    const m = main(await (await get(q, "/topic/chipmaker-arizona-plant-delay")).text());
    expect(m).toContain(
      '</div></div><p class="TopicHeader-aside">This wave went flat on Nov 12. The page stays as a record; no new echoes are added to it.</p><div class="TopicHeader-lead">',
    );
    expect(m).toContain('class="TopicHeader-title TopicHeader-fading"');
    expect(m).toContain(
      '<data class="TopicHeader-number TopicHeader-fading" value="142">142</data><span class="TopicHeader-peak">at its peak</span>',
    );
    // The number is the peak, so no change is told beside it.
    expect(delta(m)).toBeUndefined();
    expect(cells(m)).toEqual([
      ["Nov 6, 09:00", "became a wave"],
      ["Nov 10", "high water, 142"],
      ["Nov 12", "went flat"],
      [expect.stringMatching(/^\d+ sources?$/), "independent"],
    ]);
  });

  test("every topic of every fixture set is served in every language", async () => {
    for (const set of ["busy", "quiet", "fresh"] as const) {
      const q = createFixtureReadQueries(set);
      const { languages, defaultLanguage } = await q.siteMeta();
      const ranking = (await q.edition())?.ranking ?? [];
      for (const row of ranking) {
        for (const lang of languages) {
          const path = `${lang === defaultLanguage ? "" : `/${prefixOf(lang)}`}/topic/${row.slug}`;
          const want = (await q.topic(row.slug)) === null ? 404 : 200;
          expect({ path, status: (await get(q, path)).status }).toEqual({ path, status: want });
        }
      }
    }
  });
});

// #151: the topic page later in its life (board 44). The verdict's states are
// under "the call".
describe("a topic later in its life, issue 151", () => {
  const aside = (html: string) =>
    [...html.matchAll(/<p class="TopicHeader-aside">(.*?)<\/p>/g)].map((m) => m[1]);

  test("merged: one line under the breadcrumb per topic taken in, its name in its own language", async () => {
    const q = createFixtureReadQueries("busy");
    const want = {
      "": 'Includes “<span lang="en">Chipmaker founder ousted</span>”, merged on Nov 14. Its 9 echoes are in the clippings below.',
      "/zh-hans":
        '包含“<span lang="zh">芯片厂创始人出局</span>”，于11月14日并入。它的 9 条回波都在下面的剪报里。',
      "/ja":
        '「<span lang="ja">半導体創業者の解任</span>」を11月14日に統合しました。そのエコー 9 件は下の切り抜きにあります。',
    };
    for (const [prefix, line] of Object.entries(want)) {
      const html = await (await get(q, `${prefix}/topic/${SLUG}`)).text();
      expect(aside(html)).toEqual([line]);
      expect(html).toContain('</nav><div class="TopicHeader-actions">');
    }
  });

  test("merged, with no published summary: the topic taken in is named by its source's headline", async () => {
    const { mergedFrom } = await topic(createFixtureReadQueries("busy"), SLUG);
    const one = mergedFrom.map((m) => ({
      ...m,
      echoCount: 1,
      sourceHeadline: { lang: "de", text: "Gründer weg" },
    }));
    const summary = {
      status: "withdrawn" as const,
      withdrawnAt: "2026-11-15T09:00:00+09:00",
      reason: [{ lang: "en" as const, text: "x" }],
    };
    expect(aside(await changed({ mergedFrom: one, summary }))).toEqual([
      'Includes “<span lang="de">Gründer weg</span>”, merged on Nov 14. Its echo is in the clippings below.',
    ]);
    expect(aside(await changed({ mergedFrom: [] }))).toEqual([]);
  });

  test("a flat topic that took in another: the flat line first, then the merge", async () => {
    const flat = { state: "flat" as const, rank: null, wentFlatAt: "2026-11-18T09:00:00+09:00" };
    const lines = aside(await changed(flat));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toStartWith("This wave went flat on Nov 18.");
    expect(lines[1]).toStartWith("Includes “");
  });

  // ADR 0038, section 7: with radar's facts, "went flat" is ebbing or closed.
  const facts = (state: "ebb" | "closed") => ({
    state,
    early: 40,
    heat: 3,
    leadHours: 30,
    toWaveHours: 2.5,
    rising: false,
  });
  const flat = { state: "flat" as const, rank: null, wentFlatAt: "2026-11-18T09:00:00+09:00" };

  test("an ebbing wave (radar): ebbing, not flat, in every place the page said flat", async () => {
    const html = await changed({ ...flat, event: facts("ebb") });
    expect(aside(html)[0]).toBe(
      "This wave began to ebb on Nov 18: fewer new sources and less heat. A new independent source can make it a wave again.",
    );
    expect(html).toContain("it began to ebb on");
    expect(html).not.toContain("went flat");
    const zh = await changed({ ...flat, event: facts("ebb") }, { path: `/zh-hans/topic/${SLUG}` });
    expect(aside(zh)[0]).toStartWith("这个浪自11月18日起退潮");
  });

  test("a closed event (radar): closed, with no date", async () => {
    const html = await changed({ ...flat, event: facts("closed") });
    expect(aside(html)[0]).toBe(
      "This story closed: nothing new joined it for days. The page stays as a record; no new echoes are added to it.",
    );
  });

  test("a flat topic keeps every section: the life, the summary, the clippings; no call (taken off in 2026-12)", async () => {
    const q = createFixtureReadQueries("busy");
    for (const slug of ["chipmaker-arizona-plant-delay", "browser-ships-local-model"]) {
      const html = await (await get(q, `/topic/${slug}`)).text();
      expect(html).toContain('<section class="WaveLife"');
      for (const id of ["summary", "clippings"]) expect(band(html, id)).not.toBe("");
      expect(band(html, "call")).toBe("");
    }
  });

  test("a flat topic's strip ends with its sources", async () => {
    const flat = { state: "flat" as const, rank: null, wentFlatAt: "2026-11-18T09:00:00+09:00" };
    expect(cells(await changed(flat))[3]?.[1]).toBe("independent");
  });

  test("old links, old share cards and QR codes: every address of the merged topic moves permanently", async () => {
    const q = createFixtureReadQueries("busy");
    const meta = await q.siteMeta();
    // A card and its QR code carry the topic's page in the card's language (#129).
    for (const lang of meta.languages) {
      const prefix = lang === meta.defaultLanguage ? "" : `/${prefixOf(lang)}`;
      for (const query of ["", "?utm_source=qr"]) {
        const res = await get(q, `${prefix}/topic/chipmaker-founder-ousted${query}`);
        expect(res.status).toBe(301);
        expect(res.headers.get("location")).toBe(`${prefix}/topic/${SLUG}${query}`);
        const to = await get(q, res.headers.get("location") ?? "");
        expect(to.status).toBe(200);
      }
    }
  });
});

describe("a slug that is not a topic's page", () => {
  test("no topic: 404, in any language and for any text in its place", async () => {
    const q = createFixtureReadQueries("busy");
    for (const slug of ["nope", "constructor", "__proto__", "caf%C3%A9", "a%2Fb", "A B"]) {
      for (const prefix of ["", "/zh-hans"]) {
        const res = await get(q, `${prefix}/topic/${slug}`);
        expect({ slug, status: res.status }).toEqual({ slug, status: 404 });
        // The not-found page (#138), never a page about another topic.
        const html = await res.text();
        expect(html).toContain('class="NotFound"');
        expect(html).not.toContain("TopicHeader");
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
      ["/zh-hans/topic/chipmaker-founder-ousted?a=1", `/zh-hans/topic/${SLUG}?a=1`],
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
      ["1 echo", "fetched and linked below"],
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
    const html = await changed(flat);
    expect(cells(html)[2]).toEqual(["Flat", "not a wave right now"]);
    expect(html).toContain(
      '<p class="TopicHeader-aside">This wave went flat. The page stays as a record; no new echoes are added to it.</p>',
    );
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
    const zh = main(await (await get(q, `/zh-hans/topic/${SLUG}`)).text());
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
    const header = m.slice(0, m.indexOf('aria-labelledby="band-clippings"'));
    expect([...header.matchAll(/href="([^"]+)"/g)].map((x) => x[1])).toEqual([
      "/",
      `/api/v1/topics/${SLUG}`,
      `/zh-hans/topic/${SLUG}`,
      `/ja/topic/${SLUG}`,
      "/about#who",
    ]);
    expect(html.match(/<title>/g)).toHaveLength(1);
  });
});

// #128: the clippings, the call and the waves also up, under the header.

type Clip = TopicPage["clippings"][number];

const board03 = () => topic(createFixtureReadQueries("busy"), SLUG);
const between = (html: string, from: string, to: string) => {
  const start = html.indexOf(from);
  return start < 0 ? "" : html.slice(start, html.indexOf(to, start) + to.length);
};
/** A band of the page, by its section name's id; empty when it is not there. */
const band = (html: string, id: string) =>
  between(html, `<section class="Band" aria-labelledby="band-${id}"`, "</section>");
const clips = (html: string) =>
  [
    ...html.matchAll(
      /class="Clipping"(?: href="([^"]*)")?>.*?data-fill="(\w+)".*?data-kind="(\w+)".*?SourceTile-name">([^<]*)<\/span><\/span>(?:<span class="Clipping-count">([^<]*)<\/span>)?<\/span><span class="Clipping-title" lang="([^"]*)">([^<]*)<\/span><time [^>]*datetime="([^"]*)">([^<]*)<\/time>/g,
    ),
  ].map(([, href, fill, kind, name, count, lang, title, at, seen]) => ({
    href,
    fill,
    kind,
    name,
    count,
    lang,
    title,
    at,
    seen,
  }));
/** Splits the clippings into the first screen and what the button opens. */
const screens = (html: string) => {
  const section = band(html, "clippings");
  const cut = section.indexOf("<details");
  return cut < 0
    ? { shown: clips(section), rest: [] }
    : { shown: clips(section.slice(0, cut)), rest: clips(section.slice(cut)) };
};
const readAll = (html: string) => /<span class="Clippings-more">([^<]*)</.exec(html)?.[1];
const inOrder = (times: (string | undefined)[]) =>
  times.every((t, k) => k === 0 || Date.parse(times[k - 1] ?? "") <= Date.parse(t ?? ""));
/** `n` echoes from `sources` sources, newest first, the earliest at `start`. */
function echoes(n: number, sources: number, base: Clip): Clip[] {
  const start = Date.parse("2026-11-12T16:40:00+09:00");
  return Array.from({ length: n }, (_, k) => ({
    ...base,
    id: `e${k}`,
    groupId: `g${k % sources}`,
    groupName: `Source ${k % sources}`,
    url: `https://e.example/${k}`,
    firstSeenAt: new Date(start + k * 60_000).toISOString(),
  })).reverse();
}
async function clip(): Promise<Clip> {
  const first = (await board03()).clippings[0];
  if (first === undefined) throw new Error("no clippings");
  return first;
}

describe("the topic page's sections, issue 128", () => {
  test("the clippings come first, the waves also up last; no stub (taken off in 2026-12)", async () => {
    const m = main(await changed({}));
    expect(m).not.toContain('aria-labelledby="band-call"');
    const at = ["band-clippings", "band-related"].map((id) => m.indexOf(`aria-labelledby="${id}"`));
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(m.indexOf('class="TopicHeader"')).toBeLessThan(at[0] ?? 0);
  });

  test("board 03's clippings: one per source, in time order, with its tile, count and time", async () => {
    const { shown, rest } = screens(await changed({}));
    expect(shown).toHaveLength(6);
    expect(shown[0]).toEqual({
      href: "https://hackernews.example/item/41012",
      fill: "solid",
      kind: "forum",
      name: "Hacker News front page and Show HN",
      count: "9 echoes",
      lang: "en",
      title: "Chipmaker board moves to oust its founder",
      at: "2026-11-12T16:40:00+09:00",
      seen: "First seen Nov 12, 16:40",
    });
    expect(new Set(shown.map((c) => c.name)).size).toBe(6);
    expect(inOrder(shown.map((c) => c.at))).toBe(true);
    expect(shown.every((c) => c.count !== undefined)).toBe(true);
    expect(rest).toHaveLength(25);
    expect(inOrder(rest.map((c) => c.at))).toBe(true);
    expect(rest.some((c) => c.count !== undefined)).toBe(false);
  });

  test("every echo is there once, in its source's own words, with its own address", async () => {
    const page = await board03();
    const { shown, rest } = screens(await changed({}));
    const row = (href?: string, title?: string) => `${href} ${title}`;
    expect([...shown, ...rest].map((c) => row(c.href, c.title)).sort()).toEqual(
      page.clippings.map((c) => row(c.url, c.title.text.replaceAll('"', "&quot;"))).sort(),
    );
  });

  test("the rail counts the echoes and the sources, and says what the tiles mean", async () => {
    const section = band(await changed({}), "clippings");
    expect(section).toContain(
      "31 echoes from 6 independent sources. A publisher, company or community counts once, whichever feed carries it.",
    );
    expect(section).toContain("where the story started</li>");
    expect(section).toContain("picked it up later</li>");
  });

  test("the legend has only the tiles the page shows", async () => {
    const origin = { ...(await clip()), role: "origin" as const };
    const section = band(await changed({ clippings: [origin] }), "clippings");
    expect(section).toContain("where the story started</li>");
    expect(section).not.toContain("picked it up later</li>");
  });

  test("in Chinese and Japanese the interface changes, the headlines do not", async () => {
    const en = screens(await changed({})).shown.map((c) => [c.lang, c.title]);
    for (const [lang, all, seen] of [
      ["zh", "阅读全部 31 条回波", "首次出现于 11月12日 16:40"],
      ["ja", "31 のエコーをすべて読む", "初出 11月12日 16:40"],
    ]) {
      const html = await changed({}, { path: `/${prefixOf(lang as Language)}/topic/${SLUG}` });
      expect(readAll(html)).toBe(all);
      const { shown } = screens(html);
      expect(shown[0]?.seen).toBe(seen);
      expect(shown.map((c) => [c.lang, c.title])).toEqual(en);
    }
  });
});

describe("Read all N echoes", () => {
  test("N is every echo of the topic, the rest in a details that is closed", async () => {
    const html = await changed({});
    expect(readAll(html)).toBe("Read all 31 echoes");
    expect(html).toContain('<details class="Clippings-rest"><summary');
  });

  test("a full screen has no button; one echo more has one", async () => {
    const base = await clip();
    const six = await changed({ clippings: echoes(CLIPPINGS_SCREEN, 2, base) });
    expect(readAll(six)).toBeUndefined();
    expect(screens(six).shown).toHaveLength(CLIPPINGS_SCREEN);
    expect(inOrder(screens(six).shown.map((c) => c.at))).toBe(true);
    const seven = await changed({ clippings: echoes(CLIPPINGS_SCREEN + 1, 2, base) });
    expect(readAll(seven)).toBe("Read all 7 echoes");
    expect(screens(seven).rest).toHaveLength(1);
  });

  test("hundreds of echoes: one screen, each source's first on it, every other echo behind the button", async () => {
    const html = await changed({ clippings: echoes(412, 4, await clip()) });
    const { shown, rest } = screens(html);
    expect(readAll(html)).toBe("Read all 412 echoes");
    expect([shown.length, rest.length]).toEqual([CLIPPINGS_SCREEN, 412 - CLIPPINGS_SCREEN]);
    expect(shown.filter((c) => c.count !== undefined).map((c) => [c.name, c.count])).toEqual(
      [0, 1, 2, 3].map((k) => [`Source ${k}`, "103 echoes"]),
    );
    expect(inOrder(shown.map((c) => c.at))).toBe(true);
    expect(inOrder(rest.map((c) => c.at))).toBe(true);
  });

  test("more sources than a screen: the earliest six, the others' first echoes keep their count", async () => {
    const { shown, rest } = screens(await changed({ clippings: echoes(20, 10, await clip()) }));
    expect(shown.map((c) => c.name)).toEqual([0, 1, 2, 3, 4, 5].map((k) => `Source ${k}`));
    expect(rest.filter((c) => c.count === "2 echoes").map((c) => c.name)).toEqual(
      [6, 7, 8, 9].map((k) => `Source ${k}`),
    );
  });
});

describe("a clipping's edges", () => {
  test("one echo: singular, and nothing to open", async () => {
    const html = await changed({ sourceCount: 1, echoCount: 1, clippings: [await clip()] });
    const section = band(html, "clippings");
    expect(section).toContain("1 echo from 1 independent source. ");
    expect(screens(html).shown.map((c) => c.count)).toEqual(["1 echo"]);
    expect(readAll(html)).toBeUndefined();
  });

  test("no echo: no clippings, and the header does not say they are linked below", async () => {
    const html = await changed({ clippings: [] });
    expect(band(html, "clippings")).toBe("");
    expect(cells(html)[2]).toEqual(["31 echoes", "fetched so far"]);
  });

  test("fewer clippings than the topic counts: N is what is there, the header says fetched so far", async () => {
    const html = await changed({ clippings: echoes(9, 3, await clip()) });
    expect(readAll(html)).toBe("Read all 9 echoes");
    expect(band(html, "clippings")).toContain("9 echoes from 3 independent sources. ");
    expect(cells(html)[2]).toEqual(["31 echoes", "fetched so far"]);
  });

  test("clippings of one source read in the singular, whatever the topic counts", async () => {
    const html = await changed({ sourceCount: 6, clippings: echoes(3, 1, await clip()) });
    expect(band(html, "clippings")).toContain("3 echoes from 1 independent source. ");
    const two = await changed({ sourceCount: 1, clippings: echoes(3, 2, await clip()) });
    expect(band(two, "clippings")).toContain("3 echoes from 2 independent sources. ");
  });

  test("a source the site does not list has the newspaper icon and its own name", async () => {
    const [known] = screens(await changed({})).shown;
    expect(known?.kind).toBe("forum");
    const clippings = [{ ...(await clip()), groupId: "gone", groupName: "A source taken off" }];
    expect(screens(await changed({ clippings })).shown[0]).toMatchObject({
      kind: "press",
      name: "A source taken off",
    });
    // No favicon: the read contract has none.
    expect(band(await changed({}), "clippings")).not.toContain("SourceTile-favicon");
  });

  test("markup in a title or a source's name is text", async () => {
    const text = '<img src=x onerror=alert(1)>"><script>alert(1)</script>';
    const clippings = [{ ...(await clip()), title: { lang: "en", text }, groupName: text }];
    const section = band(await changed({ clippings }), "clippings");
    expect(section).not.toContain("<script");
    expect(section).not.toContain("<img");
    expect(section).toContain("&lt;script>alert(1)&lt;/script>");
  });

  test("an address that is not a web address is not a link, and the header does not say it is", async () => {
    const base = await clip();
    for (const url of ["javascript:alert(1)", "data:text/html,x", "ftp://a.example/x"]) {
      const html = await changed({ echoCount: 1, sourceCount: 1, clippings: [{ ...base, url }] });
      expect(screens(html).shown[0]).toMatchObject({ href: undefined, title: base.title.text });
      expect(html).not.toContain(`href="${url}"`);
      expect(cells(html)[2]).toEqual(["1 echo", "fetched so far"]);
    }
  });

  test("echoes out of order are put in order", async () => {
    const page = await board03();
    const html = await changed({ clippings: [...page.clippings].reverse() });
    expect(screens(html)).toEqual(screens(await changed({})));
  });
});

describe("also up right now", () => {
  const waves = (html: string) =>
    [
      ...band(html, "related").matchAll(
        /<data class="([^"]*)" value="([^"]*)">.*?<a class="Headline-link" href="([^"]*)" lang="\w+">([^<]*)<.*?<\/div>/g,
      ),
    ].map(([all, number, height, href, title]) => [
      href,
      height,
      title,
      number?.includes("RelatedWaves-new"),
      /RelatedWaves-delta">([^<]*)</.exec(all)?.[1],
    ]);

  test("board 03's three, red where formed today, with their change", async () => {
    const html = await changed({});
    expect(waves(html).map(([href, height, , red, delta]) => [href, height, red, delta])).toEqual([
      ["/topic/ai-lab-sued-over-agents", "181", true, "New today."],
      ["/topic/six-banks-offline", "171", true, "New today."],
      ["/topic/frontier-model-backlash", "144", false, "Down 18% in 24 hours."],
    ]);
    expect(band(html, "related")).toContain(
      '<a class="Band-link" href="/">Back to the front page</a>',
    );
  });

  test("links and headlines are in the page's language", async () => {
    const html = await changed({}, { path: `/zh-hans/topic/${SLUG}` });
    expect(waves(html).map(([href]) => String(href).startsWith("/zh-hans/topic/"))).toEqual([
      true,
      true,
      true,
    ]);
    expect(band(html, "related")).toContain('href="/zh-hans/">回到头版</a>');
  });

  test("none related, or none of them up: no section", async () => {
    expect(band(await changed({ related: [] }), "related")).toBe("");
    const { related } = await board03();
    const flat = related.map((r) => ({ ...r, state: "flat" as const }));
    expect(band(await changed({ related: flat }), "related")).toBe("");
    expect(
      waves(await changed({ related: [...flat.slice(0, 2), ...related.slice(2)] })),
    ).toHaveLength(1);
  });

  test("the topic itself is never listed, even when the read model relates it", async () => {
    const page = await board03();
    const [other] = page.related;
    if (other === undefined) throw new Error("no related wave");
    const self = { ...other, slug: SLUG };
    const html = await changed({ related: [self, other] });
    expect(waves(html).map(([href]) => href)).toEqual([`/topic/${other.slug}`]);
    expect(band(await changed({ related: [self] }), "related")).toBe("");
  });

  test("a wave the ranking does not list is not said to be new", async () => {
    const { related } = await board03();
    const html = await changed({ related }, { edition: () => null });
    expect(waves(html).map(([, , , red, delta]) => [red, delta])).toEqual([
      [false, undefined],
      [false, undefined],
      [false, "Down 18% in 24 hours."],
    ]);
  });
});
