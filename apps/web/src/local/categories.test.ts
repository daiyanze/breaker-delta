import { describe, expect, test } from "bun:test";
import type { RankRow, ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { byCategory, categoryName } from "../core/pages/categories.tsx";
import { createSite } from "../core/site.ts";
import { translator } from "../core/strings/index.ts";

// The latest front page's categories block (owner, 2026-12-20), as the
// site serves it. The site core cannot import fixtures (check-deps), so it
// is checked here.

const busy = createFixtureReadQueries("busy");

async function page(q: ReadQueries, path = "/"): Promise<string> {
  const res = await createSite(() => q).fetch(new Request(`http://x${path}`));
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  return res.text();
}

const block = (html: string) => {
  const from = html.indexOf('<section class="Categories"');
  return from < 0 ? "" : html.slice(from, html.indexOf("</section>", from));
};

/** The busy set with its ranking changed. */
async function ranked(change: (row: RankRow, i: number) => RankRow): Promise<ReadQueries> {
  const plain = await busy.edition();
  if (plain === null) throw new Error("busy has an edition");
  return { ...busy, edition: async () => ({ ...plain, ranking: plain.ranking.map(change) }) };
}

describe("the latest front page groups its waves by category", () => {
  test("a wave is in its own category's group, in the ranking's order; one with no category is in none", async () => {
    const edition = await busy.edition();
    if (edition === null) throw new Error("busy has an edition");
    const groups = byCategory(edition.ranking);
    const none = edition.ranking.filter((r) => r.category === null);
    expect(none.map((r) => r.slug)).toEqual(["robotaxi-permit-expands"]);
    expect([...groups.values()].flat()).toHaveLength(edition.ranking.length - none.length);
    for (const [key, rows] of groups) {
      expect(rows.every((r) => r.category === key)).toBe(true);
      expect(rows.map((r) => r.rank)).toEqual(rows.map((r) => r.rank).sort((a, b) => a - b));
    }
    // Categories by their tallest wave.
    const firsts = [...groups.values()].map((rows) => rows[0]?.rank ?? 0);
    expect(firsts).toEqual([...firsts].sort((a, b) => a - b));
  });

  test("the block is between the mosaic and the ranking, one item per category, the tallest wave its heading", async () => {
    const html = await page(busy);
    const at = (part: string) => html.indexOf(part);
    expect(at('<section class="Mosaic"')).toBeLessThan(at('<section class="Categories"'));
    expect(at('<section class="Categories"')).toBeLessThan(at('<section class="Ranking"'));
    const out = block(html);
    expect(out.split('<li class="Categories-item">').length - 1).toBe(8);
    expect(out).toContain(
      '<strong class="Categories-name">Infrastructure and chips</strong>' +
        '<span class="Categories-count">2 waves</span></p><h3 class="Categories-lead">' +
        '<a class="Categories-link" href="/topic/chipmaker-board-founder-ceo"',
    );
    expect(out).toContain('<span class="Categories-count">1 wave</span>');
    expect(out).not.toContain("robotaxi-permit-expands");
  });

  test("names are the page's language's; a key the strings do not know is shown as words", async () => {
    const zh = block(await page(busy, "/zh-hans/"));
    expect(zh).toContain('aria-label="板块"');
    expect(zh).toContain('<strong class="Categories-name">算力与芯片</strong>');
    expect(zh).toContain('<span class="Categories-count">2 个浪</span>');
    expect(categoryName("policy-business", translator("ja"))).toBe("政策とビジネス");
    expect(categoryName("space-launch", translator("en"))).toBe("space launch");
  });

  test("no wave has a category: no block; an earlier edition's page has none either", async () => {
    const plain = await ranked((row) => ({ ...row, category: null }));
    expect(await page(plain)).not.toContain('class="Categories"');
    const older = await page(busy, "/edition/20261119T0200");
    expect(older).toContain('<section class="Mosaic"');
    expect(older).not.toContain('class="Categories"');
  });
});
