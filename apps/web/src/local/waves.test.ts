import { describe, expect, test } from "bun:test";
import type { ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../core/site.ts";

// The waves page and the front page's cuts (front page redesign, 2026-12),
// as the site serves them. The site core cannot import fixtures
// (check-deps), so they are checked here.

async function page(q: ReadQueries, path: string): Promise<string> {
  const res = await createSite(() => q).fetch(new Request(`http://x${path}`));
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  return res.text();
}

/** A spare index row (`indexFillRows`): in the markup, shown only where the column has room. */
const SPARE = /<li class="Index-item" data-spare>[\s\S]*?<\/li>/g;
/** The index's rows that show without script. */
const rows = (html: string) =>
  [
    ...html
      .replace(SPARE, "")
      .matchAll(/<a class="IndexRow" href="\/(?:[\w-]+\/)?topic\/([^"]+)"/g),
  ].map((m) => m[1]);
const notices = (html: string) => html.match(/<article class="Notice">/g)?.length ?? 0;

/** `q` with other values for the two settings, as `SiteMeta` carries them. */
const showing = (
  q: ReadQueries,
  shown: { indexShown?: number; ebbShown?: number; indexFillRows?: number },
): ReadQueries => ({
  ...q,
  siteMeta: async () => ({ ...(await q.siteMeta()), ...shown }),
});

describe("the waves page", () => {
  const busy = createFixtureReadQueries("busy");

  test("the whole ranking in its order, every row at every width, and no fading notices", async () => {
    const edition = await busy.edition();
    if (edition === null) throw new Error("busy has an edition");
    const html = await page(busy, "/waves");
    expect(html).toContain("<title>All waves · Breaker Delta</title>");
    expect(html).toContain("Every wave.");
    expect(html).toContain("The 16 waves up on the 14:00 run, tallest first.");
    expect(rows(html)).toEqual(edition.ranking.map((r) => r.slug));
    expect(html).toContain('<ol id="index-list" class="Index-list Index-open">');
    expect(html).not.toContain("Index-more");
    expect(html).not.toContain("Index-all");
    expect(notices(html)).toBe(0);
  });

  test("in the page's language, links included", async () => {
    const html = await page(busy, "/zh-hans/waves");
    expect(html).toContain("<title>全部的浪 · Breaker Delta</title>");
    expect(rows(html)).toHaveLength(16);
    expect(html).toContain('href="/zh-hans/topic/');
  });

  test("no edition: what the front page says; no wave up: one sentence", async () => {
    const none = await page({ ...busy, edition: async () => null }, "/waves");
    expect(none).toContain("EmptyState");
    expect(rows(none)).toEqual([]);
    expect(await page(createFixtureReadQueries("fresh"), "/waves")).toContain("No waves yet.");
  });
});

describe("the latest front page shows the first of each list", () => {
  const busy = createFixtureReadQueries("busy");

  test("indexShown rows and a link to the waves page; no link when the ranking is no longer", async () => {
    const edition = await busy.edition();
    if (edition === null) throw new Error("busy has an edition");
    const three = await page(showing(busy, { indexShown: 3 }), "/");
    expect(rows(three)).toEqual(edition.ranking.slice(0, 3).map((r) => r.slug));
    expect(three).toContain('<a class="Index-all" href="/waves">All 16 waves</a>');
    const all = await page(showing(busy, { indexShown: 16 }), "/");
    expect(rows(all)).toHaveLength(16);
    expect(all).not.toContain("Index-all");
    // With no link, the phone button is back.
    expect(all).toContain(">Show all 16 waves</button>");
  });

  test("past indexShown, up to indexFillRows rows are sent as spare ones, for a column with room", async () => {
    const edition = await busy.edition();
    if (edition === null) throw new Error("busy has an edition");
    const spare = (html: string) =>
      (html.match(SPARE) ?? []).map((li) => /href="\/topic\/([^"]+)"/.exec(li)?.[1]);
    const slugs = edition.ranking.map((r) => r.slug);
    // The default: 10 show, and the ranking's other 6 are under the limit of 30.
    const front = await page(busy, "/");
    expect(rows(front)).toEqual(slugs.slice(0, 10));
    expect(spare(front)).toEqual(slugs.slice(10));
    expect(front).toContain("&quot;first&quot;:10");
    expect(front).toContain('<a class="Index-all" href="/waves">All 16 waves</a>');
    // The limit cuts them.
    const twelve = await page(showing(busy, { indexFillRows: 12 }), "/");
    expect(spare(twelve)).toEqual(slugs.slice(10, 12));
    // 0, or a limit not above indexShown: none, and the index is not told to fill.
    for (const indexFillRows of [0, 10]) {
      const none = await page(showing(busy, { indexFillRows }), "/");
      expect(rows(none)).toEqual(slugs.slice(0, 10));
      expect(spare(none)).toEqual([]);
      expect(none).not.toContain("&quot;first&quot;");
    }
  });

  test("no fading notices on the front page (taken off in 2026-12)", async () => {
    expect(notices(await page(busy, "/"))).toBe(0);
  });

  test("an older edition's page lists every row", async () => {
    // An earlier run of the busy set (`newsstand.test.ts`).
    const older = "20261119T0200";
    const then = await busy.edition({ slot: older });
    if (then === null) throw new Error("busy has that edition");
    const html = await page(showing(busy, { indexShown: 1 }), `/edition/${older}`);
    expect(rows(html)).toEqual(then.ranking.map((r) => r.slug));
    expect(html).not.toContain("Index-all");
  });
});

describe("early signals on the waves page (issue 677)", () => {
  const busy = createFixtureReadQueries("busy");

  test("above the ranking, unconfirmed, each a link to where it was first seen", async () => {
    const html = await page(busy, "/waves");
    const early = html.indexOf('id="band-early"');
    expect(early).toBeGreaterThan(-1);
    expect(early).toBeLessThan(html.indexOf('class="IndexRow"'));
    expect(html).toContain("Unconfirmed");
    expect(html).toContain('href="https://example.com/blog/speech-3b"');
    expect(html).toContain("Official blogs · 1 source · attention 78");
    expect(html).toContain("GitHub breakout repositories · 2 sources · attention 72");
    const zh = await page(busy, "/zh-hans/waves");
    expect(zh).toContain("早期信号");
    expect(zh).toContain("未经证实");
  });

  test("no section when the edition has none", async () => {
    const none: ReadQueries = {
      ...busy,
      edition: async (opts) => {
        const e = await busy.edition(opts);
        return e === null ? null : { ...e, early: [] };
      },
    };
    expect(await page(none, "/waves")).not.toContain('id="band-early"');
  });

  test("with radar's facts (ADR 0038) the band is radar's resonances, by early score", async () => {
    const radar: ReadQueries = {
      ...busy,
      edition: async (opts) => {
        const e = await busy.edition(opts);
        if (e === null) return null;
        const event = (early: number) => ({
          state: "resonance" as const,
          early,
          heat: 2,
          leadHours: null,
          toWaveHours: null,
          rising: false,
        });
        return { ...e, early: e.early.map((s, i) => ({ ...s, event: event(64.6 - i * 10) })) };
      },
    };
    const html = await page(radar, "/waves");
    expect(html).toContain('id="band-early"');
    expect(html).toContain("Resonance");
    expect(html).not.toContain("Unconfirmed");
    expect(html).toContain("Official blogs · 1 source · early score 65");
    expect(html).not.toContain("attention 78");
    const zh = await page(radar, "/zh-hans/waves");
    expect(zh).toContain("共鸣");
    expect(zh).toContain("早期分 65");
  });
});
