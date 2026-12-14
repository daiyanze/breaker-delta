import { describe, expect, test } from "bun:test";
import type { EchoItem, ReadQueries } from "@bd/contracts";
import { LANGUAGE_TAGS } from "@bd/contracts";
import { createFixtureReadQueries, FIXTURE_SET_NAMES } from "@bd/fixtures";
import { ECHOES_MORE, ECHOES_SHOWN } from "@bd/ui/tokens";
import { prefixOf } from "../core/languages.ts";
import { shownCount } from "../core/pages/echoes.tsx";
import { createSite } from "../core/site.ts";
import { translator } from "../core/strings/index.ts";

// The Echoes page (#135), as the site serves it. The site core cannot
// import fixtures (check-deps), so it is checked here.

async function page(q: ReadQueries, path = "/echoes"): Promise<string> {
  const res = await createSite(() => q).fetch(new Request(`http://x${path}`));
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  return res.text();
}

const main = (html: string) => html.slice(html.indexOf("<main"), html.indexOf("</main>"));

/** The classifieds band and the rows band, apart. */
function halves(html: string) {
  const body = main(html);
  const at = body.indexOf('aria-labelledby="band-in-wave"');
  return { boxes: body.slice(0, at), rows: body.slice(at) };
}

const boxHrefs = (html: string) =>
  [...html.matchAll(/<a class="ClassifiedAd" data-variant="(?!own)\w+" href="([^"]*)"/g)].map(
    (m) => m[1],
  );
const rowHrefs = (html: string) =>
  [...html.matchAll(/<a class="WaveEchoes-row" href="([^"]*)"/g)].map((m) => m[1]);
const filters = (html: string) =>
  [...html.matchAll(/<a class="Filters-item" href="([^"]*)"( aria-current="page")?>([^<]*)</g)].map(
    (m) => ({ href: m[1], label: m[3], current: m[2] !== undefined }),
  );
/** Each source tile with the source's name after it: the tile's markup and the name. */
const tiles = (html: string) =>
  [
    ...html.matchAll(
      /(<span class="SourceTile" data-size="\w+"><span class="SourceTile-tile"[\s\S]*?<\/svg><\/span>)<span class="SourceTile-name">([^<]*)</g,
    ),
  ].map((m) => ({ tile: m[1] as string, name: m[2] as string }));

describe("the Echoes page, issue 135", () => {
  test("is served in every set and language, the masthead marking Echoes", async () => {
    for (const set of FIXTURE_SET_NAMES) {
      const q = createFixtureReadQueries(set);
      for (const lang of (await q.siteMeta()).languages) {
        const prefix = lang === "en" ? "" : `/${prefixOf(lang)}`;
        const html = await page(q, `${prefix}/echoes`);
        expect(html).toContain(`<html lang="${LANGUAGE_TAGS[lang]}"`);
        expect(html).toMatch(/<a [^>]*href="[^"]*\/echoes" aria-current="page"/);
        expect(html.match(/<h1/g)).toHaveLength(1);
      }
    }
  });

  test("the header, then the echoes not in a wave as boxes, each to its own URL (board 13)", async () => {
    const q = createFixtureReadQueries("busy");
    const echoes = await q.echoes();
    const html = await page(q);
    expect(main(html)).toStartWith(
      '<main class="page" id="main" tabindex="-1"><div class="PageHero"><div class="PageHero-head"><h1 class="PageHero-title">Every echo.</h1><p class="PageHero-text">An echo is one item from one source, exactly as it was published. Most never become waves. All 214 from today are here, with their original headlines and links.</p></div>',
    );
    const { boxes } = halves(html);
    expect(boxes).toContain(
      '<h2 id="band-classifieds" class="Band-name">Classifieds</h2><p class="Band-note">171 of today’s echoes are not in a wave yet, each seeking another source.</p>',
    );
    expect(boxHrefs(boxes)).toEqual(echoes.single.items.map((e) => e.url));
    expect(boxes).toContain(
      '<span class="SourceTile-name">Hacker News front page and Show HN, 13:42</span></span><span class="ClassifiedAd-title" lang="en">Show HN: a terminal that explains its own error messages</span><span class="ClassifiedAd-text">Seeks another source.</span>',
    );
    expect(boxes).not.toContain("Band-link");
    expect(boxes).not.toContain("<details");
  });

  test("an echo in a wave links to that wave's topic page, which the site serves", async () => {
    const q = createFixtureReadQueries("busy");
    const echoes = await q.echoes();
    for (const prefix of ["", "/zh-hans", "/ja"]) {
      const { rows } = halves(await page(q, `${prefix}/echoes`));
      const hrefs = rowHrefs(rows);
      expect(hrefs).toEqual(echoes.inWave.items.map((e) => `${prefix}/topic/${e.wave?.slug}`));
      for (const href of new Set(hrefs)) await page(q, href);
    }
    const { rows } = halves(await page(q));
    expect(rows).toContain(
      '<h2 id="band-in-wave" class="Band-name">Already in a wave</h2><p class="Band-note">43 of today’s echoes belong to a wave.</p>',
    );
    expect(rows).toContain(
      '<span class="SourceTile-name">Hacker News front page and Show HN</span></span><span class="WaveEchoes-time">13:40</span></span><span class="WaveEchoes-title" lang="en">Board will not bring the founder back</span><span class="WaveEchoes-wave"><span class="WaveEchoes-part">part of a wave</span><data class="WaveEchoes-height" value="196">196</data>',
    );
  });

  test("no model-written text: a row is part of a wave, the wave not named (#63)", async () => {
    for (const set of FIXTURE_SET_NAMES) {
      const q = createFixtureReadQueries(set);
      const { inWave } = await q.echoes();
      for (const lang of (await q.siteMeta()).languages) {
        const prefix = lang === "en" ? "" : `/${prefixOf(lang)}`;
        const { rows } = halves(await page(q, `${prefix}/echoes`));
        const lines = [...rows.matchAll(/<span class="WaveEchoes-part">([^<]*)</g)].map(
          (m) => m[1],
        );
        // The first screen's rows (#517).
        expect(lines).toHaveLength(Math.min(inWave.items.length, ECHOES_SHOWN.rows));
        for (const line of lines) expect(line).toBe(translator(lang)("echoes.wave.part"));
        // No short title (the summary model's) is shown, in any language.
        for (const e of inWave.items)
          for (const s of e.wave?.shortTitles ?? []) expect(lines).not.toContain(s.text);
      }
    }
  });

  test("the Chinese page's rows: the site's own words only", async () => {
    const { rows } = halves(await page(createFixtureReadQueries("busy"), "/zh-hans/echoes"));
    expect(rows).toContain('<span class="WaveEchoes-part">属于一个浪</span>');
    expect(rows).not.toContain("创始人 CEO 出局");
  });

  test("source icons are drawn the same way in both halves", async () => {
    const q = createFixtureReadQueries("busy");
    const { boxes, rows } = halves(await page(q));
    const inBoxes = tiles(boxes);
    const inRows = tiles(rows);
    expect(inBoxes).toHaveLength(11);
    expect(inRows).toHaveLength(4);
    // A box's name has the time after it; the tile before it is the same as the row's.
    const byGroup = (list: typeof inBoxes) =>
      new Map(list.map((x) => [x.name.replace(/, \d\d:\d\d$/, ""), x.tile]));
    const boxTiles = byGroup(inBoxes);
    const rowTiles = byGroup(inRows);
    const shared = [...rowTiles.keys()].filter((name) => boxTiles.has(name));
    expect(shared.sort()).toEqual([
      "Bluesky key accounts",
      "Hacker News front page and Show HN",
      "Tech media and independent authors",
    ]);
    for (const name of shared) expect(rowTiles.get(name)).toBe(boxTiles.get(name));
    for (const { tile } of [...inBoxes, ...inRows]) {
      expect(tile).toContain('data-size="small"');
      expect(tile).toContain('data-fill="outline"');
    }
  });

  test("a filter per kind of source today, each its own URL that keeps the rest of the query", async () => {
    const q = createFixtureReadQueries("busy");
    const html = await page(q, "/echoes?set=busy");
    expect(filters(html)).toEqual([
      { href: "/echoes?set=busy", label: "All sources", current: true },
      { href: "/echoes?set=busy&amp;source=lab_blog", label: "Lab blogs", current: false },
      { href: "/echoes?set=busy&amp;source=code_host", label: "Code hosts", current: false },
      { href: "/echoes?set=busy&amp;source=forum", label: "Forums", current: false },
      { href: "/echoes?set=busy&amp;source=key_accounts", label: "Key accounts", current: false },
      { href: "/echoes?set=busy&amp;source=press", label: "Press", current: false },
      { href: "/echoes?set=busy&amp;source=search", label: "News search", current: false },
    ]);
    expect(filters(await page(q, "/ja/echoes"))[3]).toEqual({
      href: "/ja/echoes?source=forum",
      label: "フォーラム",
      current: false,
    });
  });

  test("a filter keeps the echoes of its kind of source, and counts those", async () => {
    const q = createFixtureReadQueries("busy");
    const echoes = await q.echoes();
    const forums = new Set(["hackernews", "lobsters", "devto"]);
    const of = (items: EchoItem[]) => items.filter((e) => forums.has(e.groupId));
    const html = await page(q, "/echoes?source=forum");
    const { boxes, rows } = halves(html);
    expect(boxHrefs(boxes)).toEqual(of(echoes.single.items).map((e) => e.url));
    expect(rowHrefs(rows)).toEqual(of(echoes.inWave.items).map((e) => `/topic/${e.wave?.slug}`));
    expect(boxes).toContain(
      `<p class="Band-note">${of(echoes.single.items).length} of today’s echoes are not in a wave yet`,
    );
    expect(rows).toContain('<p class="Band-note">One of today’s echoes belongs to a wave.</p>');
    expect(filters(html).filter((f) => f.current)).toEqual([
      { href: "/echoes?source=forum", label: "Forums", current: true },
    ]);
    // The header still counts the whole day.
    expect(html).toContain("All 214 from today are here");
  });

  test("a kind with no echo today: its filter is current and both lists say so", async () => {
    const html = await page(createFixtureReadQueries("busy"), "/echoes?source=papers");
    expect(filters(html).filter((f) => f.current)).toEqual([
      { href: "/echoes?source=papers", label: "Papers", current: true },
    ]);
    expect(html).toContain(
      '<p class="Classifieds-none">No echo is waiting for another source.</p>',
    );
    expect(html).toContain('<p class="WaveEchoes-empty">No echo of today is in a wave yet.</p>');
  });

  test("a value that is no kind of source shows every source", async () => {
    const q = createFixtureReadQueries("busy");
    const html = await page(q, "/echoes?source=nope");
    expect(filters(html)[0]).toEqual({
      href: "/echoes",
      label: "All sources",
      current: true,
    });
    expect(boxHrefs(html)).toHaveLength(11);
  });

  test("before any echo: the header, both sentences, no box but the site's own, no row", async () => {
    const html = main(await page(createFixtureReadQueries("fresh")));
    expect(html).toContain("None has come in today yet; each one is listed here");
    expect(html).toContain(
      '<p class="Classifieds-none">No echo is waiting for another source.</p>',
    );
    expect(html).toContain('<p class="WaveEchoes-empty">No echo of today is in a wave yet.</p>');
    expect(filters(html)).toEqual([{ href: "/echoes", label: "All sources", current: true }]);
    expect(html).not.toContain("Band-note");
  });

  test("each list shows its first screen and links to the next batch; the rest is not in the page (issue 517)", async () => {
    const q = createFixtureReadQueries("busy");
    const day = await q.echoes();
    const copies = (items: EchoItem[], n: number) =>
      Array.from({ length: n }, (_, i) => {
        const e = items[i % items.length] as EchoItem;
        return { ...e, id: `${e.id}-${i}`, url: `${e.url}?copy=${i}` };
      });
    const single = copies(day.single.items, 40);
    const inWave = copies(day.inWave.items, 30);
    const asked: (number | undefined)[] = [];
    const busy: ReadQueries = {
      ...q,
      // As the contract says: `limit` caps each list, totals unaffected.
      echoes: async (opts) => {
        asked.push(opts?.limit);
        const n = opts?.limit ?? Number.POSITIVE_INFINITY;
        return {
          ...day,
          single: { total: 40, items: single.slice(0, n) },
          inWave: { total: 30, items: inWave.slice(0, n) },
        };
      },
    };
    const first = halves(await page(busy));
    expect(asked.pop()).toBe(Math.max(ECHOES_SHOWN.boxes, ECHOES_SHOWN.rows));
    expect(boxHrefs(first.boxes)).toEqual(single.slice(0, ECHOES_SHOWN.boxes).map((e) => e.url));
    expect(first.boxes).not.toContain("<details");
    const nextBoxes = ECHOES_SHOWN.boxes + ECHOES_MORE.boxes;
    expect(first.boxes).toContain(
      `<a class="Button" href="/echoes?boxes=${nextBoxes}#classifieds">Show ${ECHOES_MORE.boxes} more</a>`,
    );
    expect(rowHrefs(first.rows)).toHaveLength(ECHOES_SHOWN.rows);
    const nextRows = ECHOES_SHOWN.rows + ECHOES_MORE.rows;
    expect(first.rows).toContain(
      `<a class="Button" href="/echoes?rows=${nextRows}#in-wave">Show ${ECHOES_MORE.rows} more</a>`,
    );

    // The next batch of boxes; the rows' link keeps it.
    const second = halves(await page(busy, `/echoes?boxes=${nextBoxes}`));
    expect(asked.pop()).toBe(nextBoxes);
    expect(boxHrefs(second.boxes)).toEqual(single.slice(0, nextBoxes).map((e) => e.url));
    expect(second.boxes).toContain(
      `href="/echoes?boxes=${nextBoxes + ECHOES_MORE.boxes}#classifieds">Show ${40 - nextBoxes} more</a>`,
    );
    expect(second.rows).toContain(`href="/echoes?boxes=${nextBoxes}&amp;rows=${nextRows}#in-wave"`);

    // Every row: no link; the Chinese page keeps its prefix.
    const all = halves(await page(busy, `/zh-hans/echoes?rows=${nextRows + ECHOES_MORE.rows}`));
    expect(rowHrefs(all.rows)).toHaveLength(30);
    expect(all.rows).not.toContain("WaveEchoes-more");
    expect(all.boxes).toContain(
      `href="/zh-hans/echoes?rows=${nextRows + ECHOES_MORE.rows}&amp;boxes=`,
    );

    // A filter reads the whole day, since the query layer cannot pick by kind.
    await page(busy, "/echoes?source=forum");
    expect(asked.pop()).toBeUndefined();
  });

  test("a shown count is the first screen plus whole batches; anything else is the first screen", () => {
    expect(shownCount(null, 11, 24)).toBe(11);
    expect(shownCount("", 11, 24)).toBe(11);
    expect(shownCount("abc", 11, 24)).toBe(11);
    expect(shownCount("-5", 11, 24)).toBe(11);
    expect(shownCount("11", 11, 24)).toBe(11);
    expect(shownCount("12.5", 11, 24)).toBe(11);
    expect(shownCount("12", 11, 24)).toBe(35);
    expect(shownCount("35", 11, 24)).toBe(35);
    expect(shownCount("36", 11, 24)).toBe(59);
    // At most a hundred batches, whatever the URL says.
    expect(shownCount("999999999", 11, 24)).toBe(11 + 100 * 24);
  });

  test("/echoes/ is not the page", async () => {
    const res = await createSite(() => createFixtureReadQueries("busy")).fetch(
      new Request("http://x/echoes/"),
    );
    expect(res.status).toBe(404);
  });
});
