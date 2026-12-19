import { describe, expect, test } from "bun:test";
import type { RankRow, ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../core/site.ts";

// The latest front page's mosaic (owner, 2026-12-19), as the site serves
// it. The site core cannot import fixtures (check-deps), so it is checked
// here.

const busy = createFixtureReadQueries("busy");

async function page(q: ReadQueries, path = "/"): Promise<string> {
  const res = await createSite(() => q).fetch(new Request(`http://x${path}`));
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  return res.text();
}

const main = (html: string) => html.slice(html.indexOf("<main"), html.indexOf("</main>"));

/** The busy set with its ranking changed. */
async function ranked(change: (row: RankRow, i: number) => RankRow): Promise<ReadQueries> {
  const plain = await busy.edition();
  if (plain === null) throw new Error("busy has an edition");
  return { ...busy, edition: async () => ({ ...plain, ranking: plain.ranking.map(change) }) };
}

const tones = (html: string) =>
  [
    ...html.matchAll(
      /<article class="Mosaic-(?:lead|tile)"(?: data-size="\w+")? data-tone="(\w+)"/g,
    ),
  ].map((m) => m[1]);

describe("the latest front page is the mosaic", () => {
  test("the lead is the tallest wave: its headline, its height and what the sources say of it", async () => {
    const edition = await busy.edition();
    const top = edition?.ranking[0];
    if (top === undefined) throw new Error("busy has waves");
    const html = main(await page(busy));
    expect(html).toStartWith(
      '<main class="page" id="main" tabindex="-1"><section class="Mosaic" aria-label="Front page">',
    );
    expect(html).toContain(
      '<strong class="Mosaic-flag">Lead</strong><span>Tallest wave of the 14:00 edition</span>',
    );
    expect(html).toContain(
      `<h2 class="Mosaic-lead-title"><a class="Mosaic-link" href="/topic/${top.slug}" lang="en">`,
    );
    expect(html).toContain(
      `<p class="Mosaic-lead-meta">${top.sourceCount} independent sources, ${top.echoCount} echoes</p>`,
    );
    expect(html).toContain(`<span class="Mosaic-sun-number">${Math.round(top.height)}</span>`);
    // The three tiers, the index and the newspaper box are on an edition's own page.
    for (const gone of ["Headline", "IndexRow", "NewsBox", "band-front"]) {
      expect(html).not.toContain(gone);
    }
  });

  test("code decides a tile's tone: formed today (the site's day) is new, down over 24 hours is fading", async () => {
    const edition = await busy.edition();
    if (edition === null) throw new Error("busy has an edition");
    const today = edition.startsAt;
    const before = "2026-11-10T03:00:00Z";
    const q = await ranked((row, i) => ({
      ...row,
      formedAt: i === 1 ? today : before,
      change24h: i < 6 ? ([12.6, null, -12.6, 0.4, -0.4, null][i] as number | null) : 5,
    }));
    const html = main(await page(q));
    expect(tones(html).slice(0, 6)).toEqual(["up", "new", "fading", "up", "up", "up"]);
    expect(html).toContain('<span class="Mosaic-sun-note">Wave height, up 13% in 24 hours</span>');
    const deltas = [...html.matchAll(/<p class="Mosaic-figures">.*?<\/p>/g)].map(
      (m) => /<span class="Mosaic-delta">([^<]+)</.exec(m[0])?.[1] ?? "",
    );
    // A rounded 0 is level and says nothing; so does a wave back up with no change to name.
    expect(deltas.slice(0, 5)).toEqual(["New", "Down 13%", "", "", ""]);
  });

  test("the subscribe tile only when the site sends email, with its own field; the footer keeps its form", async () => {
    const html = await page(busy, "/zh-hans/");
    const from = html.indexOf('<div class="Mosaic-subscribe">');
    const tile = html.slice(from, html.indexOf("</bd-island>", from));
    expect(tile).toContain('action="/zh-hans/subscribe"');
    expect(tile).toContain('id="mosaic-email"');
    expect(tile).toContain("新成的浪，寄到你的邮箱。");
    expect(html.match(/<form class="SubscribeForm-form"/g)).toHaveLength(2);
    const off: ReadQueries = {
      ...busy,
      siteMeta: async () => ({ ...(await busy.siteMeta()), mail: { enabled: false } }),
    };
    const none = await page(off);
    expect(none).not.toContain("Mosaic-subscribe");
    expect(none).not.toContain('<form class="SubscribeForm-form"');
  });

  test("the editions tile: the three newest runs other than this one", async () => {
    const html = main(await page(busy));
    const papers = [
      ...html.matchAll(/<a class="Mosaic-paper" href="([^"]+)" aria-label="([^"]+)">([^<]+)</g),
    ];
    expect(papers.map((m) => m[1])).toEqual([
      "/edition/20261119T0400",
      "/edition/20261119T0300",
      "/edition/20261119T0200",
    ]);
    expect(papers[0]?.slice(2)).toEqual(["Open the 13:00 edition, 15 up", "13:00"]);
    // The newsstand is on no page for now (owner, 2026-12-19): no link to it.
    expect(html).not.toContain("#newsstand");
    // When the list of runs cannot be read the tile is left out and the page still answers.
    const failing: ReadQueries = {
      ...busy,
      editionList: async () => {
        throw new Error("no list");
      },
    };
    const error = console.error;
    console.error = () => {};
    try {
      const without = main(await page(failing));
      expect(without).not.toContain("Mosaic-editions");
      expect(without).toContain("Mosaic-lead");
    } finally {
      console.error = error;
    }
  });

  test("in each language; a headline keeps its own", async () => {
    const zh = main(await page(busy, "/zh-hans/"));
    expect(zh).toContain('<section class="Mosaic" aria-label="头版">');
    expect(zh).toContain(
      '<strong class="Mosaic-flag">头条</strong><span>14:00 版此刻最高的浪</span>',
    );
    expect(zh).toContain('<a class="Ranking-all" href="/zh-hans/waves">看完整排名</a>');
    const ja = main(await page(busy, "/ja/"));
    expect(ja).toContain('<strong class="Mosaic-flag">トップ</strong>');
    expect(ja).toContain('href="/ja/topic/');
  });

  test("no wave up: the empty state, no mosaic", async () => {
    expect(await page(createFixtureReadQueries("fresh"))).not.toContain("Mosaic");
  });

  test("an edition's own page is the mosaic too: its day on the lead, the way back, every other wave in the list", async () => {
    const slot = "20261119T0200";
    const then = await busy.edition({ slot });
    if (then === null) throw new Error("busy has that edition");
    const older = main(await page(busy, `/edition/${slot}`));
    expect(older).toContain('<section class="Mosaic" aria-label="Front page">');
    expect(older).not.toContain('aria-labelledby="band-front"');
    for (const gone of ["NewsBox", "Headline", 'class="Index"', "TideTable"]) {
      expect({ gone, there: older.includes(gone) }).toEqual({ gone, there: false });
    }
    expect(older).toContain("Tallest wave of the 11:00 edition, Nov 19");
    expect(older).toContain('<a class="Mosaic-all" href="/">Back to the latest edition</a>');
    // The tiles and the list hold that run's waves, all of them, and no link to the ranking of the latest.
    const slugs = [...older.matchAll(/href="\/topic\/([^"]+)"/g)].map((m) => m[1]);
    expect(slugs).toEqual(then.ranking.map((r) => r.slug));
    expect(older).not.toContain('href="/waves"');
    // In its language, the way back stays in it.
    const zh = main(await page(busy, `/zh-hans/edition/${slot}`));
    expect(zh).toContain("11月19日 11:00 版最高的浪");
    expect(zh).toContain('<a class="Mosaic-all" href="/zh-hans/">回到最新一版</a>');
    // The latest edition's own page has no way back and links to the ranking.
    const latest = main(await page(busy, "/edition/20261119T0500"));
    expect(latest).not.toContain("Back to the latest edition");
    expect(latest).toContain("Tallest wave of the 14:00 edition<");
  });
});
