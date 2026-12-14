import { describe, expect, test } from "bun:test";
import { type ChangeType, ChangeTypeSchema, type ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../core/site.ts";

// The Changes page (#134), as the site serves it. The site core cannot
// import fixtures (check-deps), so it is checked here.

async function page(q: ReadQueries, path = "/changes"): Promise<string> {
  const res = await createSite(() => q).fetch(new Request(`http://x${path}`));
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  return res.text();
}

const main = (html: string) => html.slice(html.indexOf("<main"), html.indexOf("</main>"));

/** Each row's kind, title link and time, in order. */
const rows = (html: string) =>
  [
    ...html.matchAll(
      /<div class="ChangeRow" data-kind="(\w+)"><span class="ChangeRow-kind"><span class="ChangeRow-tag">([^<]+)<\/span><\/span><span class="ChangeRow-body"><span class="ChangeRow-main"><a class="ChangeRow-title" href="([^"]+)" lang="(\w+)">[^<]+<\/a>[\s\S]*?<time class="ChangeRow-time" datetime="([^"]+)">([^<]+)<\/time>/g,
    ),
  ].map(([, kind, tag, href, lang, at, time]) => ({ kind, tag, href, lang, at, time }));

/** The bands' names, in order. */
const runs = (html: string) =>
  [...html.matchAll(/<h2 id="band-changes-\d{8}T\d{4}" class="Band-name">([^<]+)<\/h2>/g)].map(
    (m) => m[1],
  );

/** The filters' labels and hrefs, and which one is current. */
const filters = (html: string) =>
  [
    ...html.matchAll(/<a class="Filters-item" href="([^"]+)"( aria-current="page")?>([^<]+)<\/a>/g),
  ].map(([, href, current, label]) => ({ href, label, current: current !== undefined }));

describe("the Changes page, issue 134", () => {
  test("the header, then a band per run, newest first, with its count (board 11)", async () => {
    const html = main(await page(createFixtureReadQueries("busy")));
    expect(html).toContain('<h1 class="PageHero-title">What changed?</h1>');
    expect(runs(html)).toEqual(["14:00", "13:00", "12:00", "11:00"]);
    expect(html).toContain('<p class="Band-note">4 changes in this edition</p>');
    expect(html).toContain('<p class="Band-note">1 change in this edition</p>');
    expect(html).not.toContain("ChangeRows-empty");
  });

  test("every change the read contract has is a row, in its order, with its tag and time", async () => {
    const q = createFixtureReadQueries("busy");
    const all = (await q.changes()).runs.flatMap((r) => r.changes);
    const got = rows(main(await page(q)));
    expect(got.map((r) => r.kind)).toEqual(all.map((c) => c.type));
    expect(got.map((r) => r.at)).toEqual(all.map((c) => c.at));
    // The clock time in the site's time zone (Asia/Tokyo in the set).
    expect(got.map((r) => r.time)).toEqual([
      "14:02",
      "14:02",
      "14:08",
      "14:02",
      "13:06",
      "12:10",
      "12:20",
      "12:05",
      "11:02",
    ]);
  });

  test("the seven kinds, each with its own tag", async () => {
    const got = rows(main(await page(createFixtureReadQueries("busy"))));
    const tags = Object.fromEntries(got.map((r) => [r.kind, r.tag]));
    expect(tags).toEqual({
      wave_formed: "New wave",
      wave_rising: "Rising fast",
      summary_updated: "Summary updated",
      corrected: "Correction",
      withdrawn: "Withdrawn",
      verdict: "Verdict in",
      went_flat: "Went flat",
    });
    expect(Object.keys(tags).sort()).toEqual([...ChangeTypeSchema.options].sort());
  });

  test("a title links to its topic's page, in the page's language", async () => {
    const q = createFixtureReadQueries("busy");
    const slugs = (await q.changes()).runs.flatMap((r) => r.changes.map((c) => c.topic.slug));
    expect(rows(main(await page(q))).map((r) => r.href)).toEqual(slugs.map((s) => `/topic/${s}`));
    const ja = rows(main(await page(q, "/ja/changes")));
    expect(ja.map((r) => r.href)).toEqual(slugs.map((s) => `/ja/topic/${s}`));
  });

  test("the title is the headline in the page's language, else the source's own", async () => {
    const q = createFixtureReadQueries("busy");
    const html = main(await page(q, "/zh-hans/changes"));
    const first = (await q.changes()).runs[0]?.changes[0];
    const want = first?.topic.headlines.find((h) => h.lang === "zh") ?? first?.topic.sourceHeadline;
    expect(want).toBeDefined();
    expect(html).toContain(`lang="${want?.lang}">${want?.text}</a>`);
    expect(html).toContain('<h1 class="PageHero-title">有什么变化？</h1>');
    expect(html).toContain('<span class="ChangeRow-tag">新浪</span>');
  });

  test("the filters: Everything first and current, then one per kind on its own URL", async () => {
    const html = main(await page(createFixtureReadQueries("busy")));
    expect(filters(html)).toEqual([
      { href: "/changes", label: "Everything", current: true },
      { href: "/changes?type=wave_formed", label: "New waves", current: false },
      { href: "/changes?type=wave_rising", label: "Rising", current: false },
      { href: "/changes?type=summary_updated", label: "Summaries", current: false },
      { href: "/changes?type=corrected", label: "Corrections", current: false },
      { href: "/changes?type=withdrawn", label: "Withdrawn", current: false },
      { href: "/changes?type=verdict", label: "Verdicts", current: false },
      { href: "/changes?type=went_flat", label: "Went flat", current: false },
    ]);
  });

  test("a filter asks for that kind only, and marks it", async () => {
    const q = createFixtureReadQueries("busy");
    let asked: readonly ChangeType[] | undefined;
    const spy: ReadQueries = {
      ...q,
      changes: (opts) => {
        asked = opts?.types;
        return q.changes(opts);
      },
    };
    const html = main(await page(spy, "/changes?type=summary_updated"));
    expect(asked).toEqual(["summary_updated"]);
    expect(rows(html).map((r) => r.kind)).toEqual(["summary_updated", "summary_updated"]);
    expect(runs(html)).toEqual(["14:00", "13:00"]);
    expect(filters(html).filter((f) => f.current)).toEqual([
      { href: "/changes?type=summary_updated", label: "Summaries", current: true },
    ]);
    // The front page's link to what went flat (#122) lands on that filter.
    const flat = main(await page(q, "/changes?type=went_flat"));
    expect(rows(flat).map((r) => r.kind)).toEqual(["went_flat"]);
  });

  test("a type that is not a change type, or a junk slot, is ignored", async () => {
    const q = createFixtureReadQueries("busy");
    const plain = rows(main(await page(q)));
    expect(rows(main(await page(q, "/changes?type=nope")))).toEqual(plain);
    expect(rows(main(await page(q, "/changes?before=yesterday")))).toEqual(plain);
    const html = main(await page(q, "/changes?type=nope"));
    expect(filters(html)[0]?.current).toBe(true);
  });

  test("earlier runs: the button goes to before nextBefore, keeping the filter", async () => {
    const q = createFixtureReadQueries("busy");
    const { nextBefore } = await q.changes();
    expect(nextBefore).toBe("20261119T0200");
    expect(main(await page(q))).toContain(
      `<p class="ChangeRows-earlier"><a class="Button" href="/changes?before=${nextBefore}">Show earlier editions</a></p>`,
    );
    expect(main(await page(q, "/changes?type=verdict"))).toContain(
      `href="/changes?type=verdict&amp;before=${nextBefore}">Show earlier editions</a>`,
    );
    let asked: string | undefined;
    const spy: ReadQueries = {
      ...q,
      changes: (opts) => {
        asked = opts?.before;
        return q.changes(opts);
      },
    };
    await page(spy, `/changes?before=${nextBefore}`);
    expect(asked).toBe(nextBefore ?? "");
  });

  test("with no earlier run there is no button", async () => {
    const html = main(await page(createFixtureReadQueries("quiet")));
    expect(runs(html)).toEqual(["14:00"]);
    expect(html).not.toContain("ChangeRows-earlier");
  });

  test("nothing changed yet: one sentence, and the filters still there", async () => {
    const html = main(await page(createFixtureReadQueries("fresh")));
    expect(runs(html)).toEqual([]);
    expect(html).toContain(
      '<p class="ChangeRows-empty">Nothing has changed yet. After each scan, what changed shows here.</p>',
    );
    expect(filters(html)).toHaveLength(8);
  });

  test("a filter with nothing in it says so", async () => {
    const html = main(await page(createFixtureReadQueries("quiet"), "/changes?type=verdict"));
    expect(html).toContain(
      '<p class="ChangeRows-empty">No change of this kind in these editions.</p>',
    );
  });

  test("past the oldest run it says there is nothing earlier, not that nothing changed", async () => {
    const html = main(
      await page(createFixtureReadQueries("busy"), "/changes?before=20261119T0200"),
    );
    expect(runs(html)).toEqual([]);
    expect(html).toContain('<p class="ChangeRows-empty">There are no earlier changes.</p>');
  });

  test("the masthead marks Changes", async () => {
    const html = await page(createFixtureReadQueries("busy"));
    expect(html).toContain(
      '<a class="Masthead-link" href="/changes" aria-current="page">Changes</a>',
    );
    expect(html).toContain("<title>Changes · Breaker Delta</title>");
  });
});
