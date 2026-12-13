import { describe, expect, test } from "bun:test";
import type { ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../core/site.ts";

// The front band's three parts and "Just changed" in its rail (front page
// redesign, 2026-12), as the site serves them. The site core cannot import
// fixtures (check-deps), so they are checked here.

const busy = createFixtureReadQueries("busy");

async function page(q: ReadQueries, path = "/"): Promise<string> {
  const res = await createSite(() => q).fetch(new Request(`http://x${path}`));
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  return res.text();
}

const kinds = (html: string) =>
  [
    ...html.matchAll(/<li class="LatestChanges-item"><div class="ChangeRow" data-kind="(\w+)">/g),
  ].map((m) => m[1]);

const showing = (q: ReadQueries, latestChangesShown: number): ReadQueries => ({
  ...q,
  siteMeta: async () => ({ ...(await q.siteMeta()), latestChangesShown }),
});

describe("the front band's three parts", () => {
  test("the headlines in their column, then the rail with the box and the list, then the index", async () => {
    const html = await page(busy);
    const body = html.indexOf('<div class="Band-body">');
    const aside = html.indexOf('<div class="Band-aside"><section class="NewsBox"');
    const latest = html.indexOf('<section class="LatestChanges"');
    const start = html.indexOf('<div class="Band-start"><bd-island name="Index"');
    expect(body).toBeGreaterThan(-1);
    expect(aside).toBeGreaterThan(body);
    expect(latest).toBeGreaterThan(aside);
    expect(start).toBeGreaterThan(latest);
    expect(html).toContain('<div class="Headline" data-column>');
  });
});

describe("just changed, in the front band's rail", () => {
  test("the newest latestChangesShown changes in the Changes page's order, and the link to it", async () => {
    const changes = (await busy.changes()).runs.flatMap((run) => run.changes);
    expect(changes.length).toBeGreaterThan(5);
    const html = await page(busy);
    expect(html).toContain('<h2 id="latest-name" class="LatestChanges-name">Just changed</h2>');
    expect(kinds(html)).toEqual(changes.slice(0, 5).map((c) => c.type));
    expect(html).toContain('<a class="LatestChanges-all" href="/changes">See every change</a>');
    expect(kinds(await page(showing(busy, 2)))).toEqual(changes.slice(0, 2).map((c) => c.type));
  });

  test("in the page's language", async () => {
    const html = await page(busy, "/zh-hans/");
    expect(html).toContain('class="LatestChanges-name">刚刚变化</h2>');
    expect(html).toContain('<a class="LatestChanges-all" href="/zh-hans/changes">查看全部变化</a>');
  });

  test("the setting at 0: no list, and the changes are not read", async () => {
    let reads = 0;
    const counted: ReadQueries = {
      ...showing(busy, 0),
      changes: (opts) => {
        reads += 1;
        return busy.changes(opts);
      },
    };
    expect(await page(counted)).not.toContain("LatestChanges");
    expect(reads).toBe(0);
  });

  test("an older edition's page has no list", async () => {
    expect(await page(busy, "/edition/20261119T0200")).not.toContain("LatestChanges");
  });

  test("a failed read leaves the list out and keeps the page", async () => {
    const failing: ReadQueries = {
      ...busy,
      changes: async () => {
        throw new Error("no changes");
      },
    };
    const html = await page(failing);
    expect(html).not.toContain("LatestChanges");
    expect(html).toContain('<section class="NewsBox"');
  });

  test("nothing changed yet: no list", async () => {
    const none: ReadQueries = { ...busy, changes: async () => ({ runs: [], nextBefore: null }) };
    expect(await page(none)).not.toContain("LatestChanges");
  });
});
