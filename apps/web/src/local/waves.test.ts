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

const rows = (html: string) =>
  [...html.matchAll(/<a class="IndexRow" href="\/(?:\w\w\/)?topic\/([^"]+)"/g)].map((m) => m[1]);
const notices = (html: string) => html.match(/<article class="Notice">/g)?.length ?? 0;

/** `q` with other values for the two settings, as `SiteMeta` carries them. */
const showing = (
  q: ReadQueries,
  shown: { indexShown?: number; ebbShown?: number },
): ReadQueries => ({
  ...q,
  siteMeta: async () => ({ ...(await q.siteMeta()), ...shown }),
});

describe("the waves page", () => {
  const busy = createFixtureReadQueries("busy");

  test("the whole ranking in its order, every row at every width, and every wave going out", async () => {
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
    expect(notices(html)).toBe(edition.ebb.notices.length);
  });

  test("in the page's language, links included", async () => {
    const html = await page(busy, "/zh/waves");
    expect(html).toContain("<title>全部的浪 · Breaker Delta</title>");
    expect(rows(html)).toHaveLength(16);
    expect(html).toContain('href="/zh/topic/');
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

  test("ebbShown notices and a link to the rest; no link when no more are going out", async () => {
    const edition = await busy.edition();
    if (edition === null) throw new Error("busy has an edition");
    const count = edition.ebb.notices.length;
    expect(count).toBeGreaterThan(1);
    const one = await page(showing(busy, { ebbShown: 1 }), "/");
    expect(notices(one)).toBe(1);
    expect(one).toContain(
      `<a class="FadingNotices-flat" href="/waves#band-fading">All ${count} waves going out</a>`,
    );
    const all = await page(showing(busy, { ebbShown: count }), "/");
    expect(notices(all)).toBe(count);
    expect(all).not.toContain("/waves#band-fading");
  });

  test("an older edition's page lists every row and every notice", async () => {
    // An earlier run of the busy set (`newsstand.test.ts`).
    const older = "20261119T0200";
    const then = await busy.edition({ slot: older });
    if (then === null) throw new Error("busy has that edition");
    const html = await page(showing(busy, { indexShown: 1, ebbShown: 1 }), `/edition/${older}`);
    expect(rows(html)).toEqual(then.ranking.map((r) => r.slug));
    expect(notices(html)).toBe(then.ebb.notices.length);
    expect(html).not.toContain("Index-all");
  });
});
