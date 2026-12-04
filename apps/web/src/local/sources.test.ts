import { describe, expect, test } from "bun:test";
import type { ReadQueries, SourceGroup } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../core/site.ts";

// The sources page and a group's page (issue 136), as the site serves them.
// The site core cannot import fixtures (check-deps), so they are checked here.

async function get(q: ReadQueries, path: string): Promise<Response> {
  return createSite(() => q).fetch(new Request(`http://x${path}`));
}

async function page(q: ReadQueries, path: string): Promise<string> {
  const res = await get(q, path);
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  const html = await res.text();
  return html.slice(html.indexOf("<main"), html.indexOf("</main>"));
}

const busy = () => createFixtureReadQueries("busy");

/** The rows' statuses in page order: [text, problem]. */
const statuses = (html: string) =>
  [...html.matchAll(/<p class="SourceRow-status"( data-problem)?>([^<]*)<\/p>/g)].map((m) => [
    m[2],
    m[1] !== undefined,
  ]);

describe("the sources page, issue 136", () => {
  test("two groups, first-hand then relaying, each with its own rows (boards 15 and 16)", async () => {
    const html = await page(busy(), "/sources");
    expect(html).toContain('<h1 class="PageHero-title">Where we listen.</h1>');
    const started = html.indexOf('id="band-started"');
    const spread = html.indexOf('id="band-spread"');
    expect(started).toBeGreaterThan(-1);
    expect(spread).toBeGreaterThan(started);
    const firstHand = html.slice(started, spread);
    expect(firstHand).toContain('href="/sources/hackernews"');
    expect(firstHand).not.toContain('href="/sources/google_news"');
    expect(html.slice(spread)).toContain('href="/sources/google_news"');
    expect(html.match(/<li class="SourceList-item">/g)).toHaveLength(8);
  });

  test("the header says how many groups reported at the last scan, in the site's time", async () => {
    const html = await page(busy(), "/sources");
    expect(html).toContain(
      '<p class="PageHero-text">6 of 8 source groups reported at 14:00. A group counts as a single source',
    );
  });

  test("every status is words, and a problem says since when (README)", async () => {
    expect(statuses(await page(busy(), "/sources"))).toEqual([
      ["Healthy", false],
      ["Healthy", false],
      ["Healthy", false],
      ["Slow since 14:00", true],
      ["Healthy", false],
      ["Failing since 11:00", true],
      ["Healthy", false],
      ["Healthy", false],
    ]);
  });

  test("a problem that began on an earlier day gives its date; paused and not scanned are not problems", async () => {
    const q = busy();
    const list = await q.sources();
    const at = (i: number, status: SourceGroup["status"]) =>
      list.groups.map((g, k) => (k === i ? { ...g, status } : g));
    const groups = at(5, {
      state: "failing",
      since: "2026-11-18T23:00:00+09:00",
      lastScanAt: "2026-11-18T22:00:00+09:00",
    });
    groups[6] = {
      ...(groups[6] as SourceGroup),
      status: { ...(groups[6] as SourceGroup).status, state: "off" },
    };
    groups[7] = {
      ...(groups[7] as SourceGroup),
      status: { ...(groups[7] as SourceGroup).status, state: "not_scanned" },
    };
    const html = await page({ ...q, sources: async () => ({ ...list, groups }) }, "/sources");
    expect(statuses(html).slice(5)).toEqual([
      ["Failing since Nov 18, 23:00", true],
      ["Paused", false],
      ["Not scanned yet", false],
    ]);
  });

  test("each bar has its number beside it, against the most in its own group", async () => {
    const html = await page(busy(), "/sources");
    const rows = [
      ...html.matchAll(
        /class="SourceRow-value" width="(\d+)" height="1"><\/rect><\/svg><span class="SourceRow-number">([^<]*)<\/span>/g,
      ),
    ].map((m) => [m[1], m[2]]);
    // First-hand: 456, 252, 108, 204 echoes (most 456); relaying: 624, 276, 528, 120 (most 624).
    expect(rows).toEqual([
      ["100", "456 echoes"],
      ["55", "252 echoes"],
      ["24", "108 echoes"],
      ["45", "204 echoes"],
      ["100", "624 echoes"],
      ["44", "276 echoes"],
      ["85", "528 echoes"],
      ["19", "120 echoes"],
    ]);
  });

  test("a fresh install: none scanned, every bar empty, and it says so", async () => {
    const html = await page(createFixtureReadQueries("fresh"), "/sources");
    expect(html).toContain("8 source groups are set up and none has been scanned yet.");
    expect(statuses(html).every(([text, problem]) => text === "Not scanned yet" && !problem)).toBe(
      true,
    );
    expect(html).not.toMatch(/class="SourceRow-value" width="[1-9]/);
  });

  test("in Japanese, the strings and the links are the language's", async () => {
    const html = await page(busy(), "/ja/sources");
    expect(html).toContain("どこに耳を澄ませているか。");
    expect(html).toContain('href="/ja/sources/official_blogs"');
    expect(html).toContain("11:00 から失敗");
  });
});

describe("a source group's page, issue 136", () => {
  test("the header: breadcrumb, the large tile and name as the one h1, and the status figure", async () => {
    const html = await page(busy(), "/sources/google_news");
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('<a class="SourceHeader-home" href="/sources">Sources</a>');
    expect(html).toContain('aria-current="page">Where they spread</span>');
    expect(html).toContain('<span class="SourceTile" data-size="large">');
    expect(html).toContain(
      '<span class="SourceHeader-value" data-problem>Failing since 11:00</span><span class="SourceHeader-label">last scan 10:00</span>',
    );
    expect(html).toContain(
      '<p class="SourceHeader-text">Topic feeds. However many outlets or accounts it reads, the group counts as one source.</p>',
    );
  });

  test("its scans, in a strip with the counts in words", async () => {
    const html = await page(busy(), "/sources/google_news");
    expect(html).toContain('aria-label="The last 48 scans: 44 reported, 0 late, 4 missed"');
    expect(html).toContain("44 reported, 0 late and 4 missed.");
  });

  test("its echoes today, each linking to the original, and the waves it took part in", async () => {
    const q = busy();
    const detail = await q.source("official_blogs");
    const html = await page(q, "/sources/official_blogs");
    expect(html.match(/<a class="SourceEchoes-row"/g)).toHaveLength(
      detail?.recentEchoes.length ?? -1,
    );
    expect(html).toContain(
      '<a class="SourceEchoes-row" href="https://official-blogs.example/item/41098"><time class="SourceEchoes-time" datetime="2026-11-19T13:20:00+09:00">13:20</time>',
    );
    expect(html).toContain("Seeks a second source");
    expect(html).toContain("Part of Open-weights model, 126");
    expect(html).toContain('<h2 id="band-waves" class="Band-name">Waves it took part in</h2>');
    expect(html).toContain("It was the first source, Nov 19.");
    expect(html).toContain("It joined as source 2, Nov 17.");
    expect(html).not.toContain("Band-link");
  });

  test("before its first scan: no strip, a sentence, and no waves band", async () => {
    const html = await page(createFixtureReadQueries("fresh"), "/sources/hackernews");
    expect(html).toContain("It has not been scanned yet.");
    expect(html).not.toContain("ScanHistory-strip");
    expect(html).toContain('<span class="SourceHeader-label">no scan yet</span>');
    expect(html).not.toContain('id="band-waves"');
  });

  test("who is inside: every member name, in the read model's order, last on the page (boards 22 and 23)", async () => {
    const q = busy();
    const detail = await q.source("official_blogs");
    const html = await page(q, "/sources/official_blogs");
    expect(html).toContain('<h2 id="band-inside" class="Band-name">Who is inside</h2>');
    expect(html).toContain("17 names, read as one source.");
    const names = [...html.matchAll(/<li class="SourceMembers-item">([^<]*)<\/li>/g)].map(
      (m) => m[1],
    );
    expect(names).toEqual(detail?.memberNames ?? []);
    expect(html.indexOf('id="band-inside"')).toBeGreaterThan(html.indexOf('id="band-waves"'));
  });

  test("who is inside, in Japanese: the band's text is the language's, the names stay", async () => {
    const html = await page(busy(), "/ja/sources/google_news");
    expect(html).toContain("中にいるのは");
    expect(html).toContain("2 件、1 つの情報源として数えます。");
    expect(html).toContain('<li class="SourceMembers-item">Artificial intelligence</li>');
  });

  test("a group with no member names has no 'Who is inside' band; its waves band stays", async () => {
    const q = busy();
    const detail = await q.source("official_blogs");
    if (detail === null) throw new Error("the busy fixtures have official_blogs");
    const html = await page(
      { ...q, source: async () => ({ ...detail, memberNames: [] }) },
      "/sources/official_blogs",
    );
    expect(html).not.toContain('id="band-inside"');
    expect(html).not.toContain("SourceMembers");
    expect(html).toContain('<h2 id="band-waves" class="Band-name">Waves it took part in</h2>');
  });

  test("a group the read model does not know is a 404", async () => {
    expect((await get(busy(), "/sources/nobody")).status).toBe(404);
  });
});
