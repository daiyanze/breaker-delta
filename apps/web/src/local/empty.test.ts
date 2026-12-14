import { describe, expect, test } from "bun:test";
import type { Edition, Language, ReadQueries, SiteMeta } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { prefixOf } from "../core/languages.ts";
import { createSite } from "../core/site.ts";

// #137: what a fresh install shows before and just after the first scan, a
// quiet day, and a site stopped for longer than it keeps editions (#330).
// The site core cannot import fixtures (check-deps), so it is checked here.

async function page(q: ReadQueries, path = "/"): Promise<string> {
  return (await createSite(() => q).fetch(new Request(`http://x${path}`))).text();
}

const LANGS: readonly Language[] = ["en", "zh", "ja"];
const home = (lang: Language) => (lang === "en" ? "/" : `/${prefixOf(lang)}/`);

/** The page's `<main>`. */
const main = (html: string) =>
  html.slice(
    html.indexOf('<main class="page" id="main" tabindex="-1">'),
    html.indexOf("</main>") + 7,
  );

/** The date strip's tag and line. */
const strip = (html: string) =>
  html.slice(
    html.indexOf('<div class="DateStrip-when">'),
    html.indexOf('<div class="DateStrip-controls">'),
  );

/** What a reader sees between the strip and the footer, tags removed. */
const visible = (html: string) =>
  `${strip(html)} ${main(html)}`
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** A number 0 standing alone (not part of 10, 2.0 or the 00 of 15:00). */
const ZERO = /(?<![\d.:])0(?![\d.:])/;

const fresh = () => createFixtureReadQueries("fresh");

/** The quiet set with its edition replaced. */
function quietWith(change: (e: Edition) => Edition): ReadQueries {
  const base = createFixtureReadQueries("quiet");
  return {
    ...base,
    async edition(opts) {
      const e = await base.edition(opts);
      return e === null ? null : change(e);
    },
  };
}

/** A site whose last finished run is older than it keeps editions: no edition, a last run. */
function stopped(lastRunAt = "2026-11-12T14:02:00+09:00"): ReadQueries {
  const base = createFixtureReadQueries("fresh");
  return {
    ...base,
    async siteMeta(): Promise<SiteMeta> {
      return { ...(await base.siteMeta()), lastRunAt, lastSlot: "20261112T0500" };
    },
  };
}

describe("before the first scan (boards 17 and 18)", () => {
  test("the page says what is missing, when the first scan runs and what to do now", async () => {
    const html = main(await page(fresh()));
    expect(html.slice(0, html.indexOf("<path"))).toBe(
      '<main class="page" id="main" tabindex="-1"><section class="EmptyState"><div class="EmptyState-body">' +
        '<h2 class="EmptyState-title">No waves yet.</h2>' +
        '<p class="EmptyState-text">A story becomes a wave when a second independent source picks it up. The first scan runs at 15:00.</p>' +
        '<a class="Button" href="/sources">Check the sources</a></div>' +
        '<svg class="EmptyState-sunrise" viewBox="0 0 1216 230" role="img" aria-label="A calm sea at sunrise with a small sailboat">',
    );
    // The sunrise (boards 17 and 18) is the page's one drawing, and the last
    // thing in the empty state. The fresh set writes no summaries, so the
    // band that says so follows it (#90), as board 17's "A model to write
    // summaries" does.
    expect(html.match(/<svg/g)?.length).toBe(1);
    expect(html).toContain(
      '</svg></section><section class="Band" aria-labelledby="band-no-writer">',
    );
    expect(html.endsWith("</p></div></section></main>")).toBe(true);
  });

  test("the sunrise is named in the page's language", async () => {
    const html = main(await page(fresh(), home("zh")));
    expect(html).toContain('aria-label="日出时平静的海面和一条小帆船"');
  });

  test("the next scan time is the site meta's nextRunAt in the site's time zone", async () => {
    const base = fresh();
    const later: ReadQueries = {
      ...base,
      async siteMeta() {
        return { ...(await base.siteMeta()), nextRunAt: "2026-11-19T07:45:00Z" };
      },
    };
    const html = await page(later);
    // 07:45 UTC is 16:45 in Tokyo; the strip and the text agree.
    expect(main(html)).toContain("The first scan runs at 16:45.");
    expect(strip(html)).toContain("first scan at 16:45");
  });

  test("in every language: no 0, at most one button, the button in the page's language", async () => {
    for (const lang of LANGS) {
      const html = await page(fresh(), home(lang));
      expect({ lang, zero: ZERO.exec(visible(html))?.[0] ?? null }).toEqual({ lang, zero: null });
      expect({ lang, buttons: main(html).match(/class="Button"/g)?.length ?? 0 }).toEqual({
        lang,
        buttons: 1,
      });
      expect(main(html)).toContain(`href="${lang === "en" ? "" : `/${prefixOf(lang)}`}/sources"`);
      expect(main(html)).toContain("15:00");
    }
  });
});

describe("a scan that found no wave", () => {
  /** The first scan, which found no wave: the edition and every paper on the stand. */
  const none = (): ReadQueries => {
    const q = quietWith((e) => ({
      ...e,
      ranking: [],
      waveCount: 0,
      formedToday: 0,
      seaState: "calm",
      tideTable: [],
      ebb: { ...e.ebb, notices: [] },
    }));
    return {
      ...q,
      async editionList(opts) {
        const list = await q.editionList(opts);
        return list === null
          ? null
          : { ...list, slots: list.slots.map((s) => ({ ...s, waveCount: 0, top: [] })) };
      },
    };
  };

  test("the front band gives way to one honest sentence, and the strip has words for the count", async () => {
    const html = await page(none());
    expect(main(html)).toContain(
      '<section class="EmptyState"><div class="EmptyState-body"><h2 class="EmptyState-title">No waves yet.</h2>' +
        '<p class="EmptyState-text">No story in the 14:00 edition has enough independent sources yet to be a wave. The next scan runs at 14:30.</p></div></section>',
    );
    expect(main(html)).not.toContain('id="band-front"');
    expect(strip(html)).toContain(">No waves up<");
    expect(strip(html)).toContain(">scanned 14:00<");
    expect(main(html)).toContain(">none up<");
    const text = visible(html);
    const at = ZERO.exec(text)?.index;
    expect(at === undefined ? null : text.slice(at - 60, at + 20)).toBeNull();
  });

  test("the bands after it are laid out as usual, each with its sentence", async () => {
    const html = main(await page(none()));
    expect(html).toContain('aria-labelledby="band-fading"');
    expect(html).toContain("No wave is going out.");
    expect(html).toContain('aria-labelledby="band-verdicts"');
    expect(html).toContain('aria-labelledby="band-classifieds"');
    expect(html).not.toContain('id="band-quiet"');
  });
});

describe("a quiet day (board 19)", () => {
  test("two waves: the front band as usual, and Quiet seas where the tide table is left out", async () => {
    const html = main(await page(createFixtureReadQueries("quiet")));
    expect(html).toContain('aria-labelledby="band-front"');
    expect(html).not.toContain('aria-labelledby="band-tide"');
    expect(html).toContain(
      '<h2 id="band-quiet" class="Band-name">Quiet seas</h2></div><div class="Band-body"><p>2 waves are up. The tide table is left out until 2 or more form in a day.</p></div>',
    );
    // No drawing of its own: board 19's sunset is the fading notices' drawing,
    // and the EmptyState README forbids drawing it twice (README over board).
    expect(html.match(/class="FadingNotices-sunset"/g)?.length).toBe(1);
    expect(html).not.toContain(
      '<div class="Band-rail" data-art><div class="Band-heading"><h2 id="band-quiet"',
    );
    // In the board's place: after the front band, before the fading notices.
    expect(html.indexOf('id="band-front"')).toBeLessThan(html.indexOf('id="band-quiet"'));
    expect(html.indexOf('id="band-quiet"')).toBeLessThan(html.indexOf('id="band-fading"'));
  });

  test("one wave reads in the singular; the tideMinWaves setting is the number named", async () => {
    const base = quietWith((e) => ({ ...e, ranking: e.ranking.slice(0, 1), waveCount: 1 }));
    const q: ReadQueries = {
      ...base,
      async siteMeta() {
        return { ...(await base.siteMeta()), tideMinWaves: 3 };
      },
    };
    expect(main(await page(q))).toContain(
      "<p>One wave is up. The tide table is left out until 3 or more form in a day.</p>",
    );
  });

  test("a busy day, and a calm day whose tide table shows, have no Quiet seas", async () => {
    expect(main(await page(createFixtureReadQueries("busy")))).not.toContain('id="band-quiet"');
    const base = createFixtureReadQueries("quiet");
    const shows: ReadQueries = {
      ...base,
      async siteMeta() {
        return { ...(await base.siteMeta()), tideMinWaves: 1 };
      },
    };
    const html = main(await page(shows));
    expect(html).toContain('aria-labelledby="band-tide"');
    expect(html).not.toContain('id="band-quiet"');
  });
});

describe("a site stopped longer than it keeps editions (issue 330)", () => {
  test("no page says nothing was scanned or that a first scan is coming; the front page says when the last scan was", async () => {
    for (const lang of LANGS) {
      for (const path of ["", "record", "topic/no-such-topic"]) {
        const html = await page(stopped(), `${home(lang)}${path}`);
        const text = visible(html);
        // The strip's and the front page's fresh-install words in each
        // language. (The fresh set's empty track record still says no wave
        // has a mark yet: that is the record's data, not a scan to come.)
        for (const words of [
          "first scan",
          "has been scanned",
          "首次扫描",
          "第一次扫描",
          "初回スキャン",
          "最初のスキャン",
        ])
          expect({ lang, path, words, found: text.includes(words) }).toEqual({
            lang,
            path,
            words,
            found: false,
          });
      }
    }
    const html = await page(stopped());
    expect(main(html)).toBe(
      '<main class="page" id="main" tabindex="-1"><section class="EmptyState"><div class="EmptyState-body"><h2 class="EmptyState-title">No recent edition.</h2>' +
        '<p class="EmptyState-text">The last scan ran on Nov 12 at 14:02, and nothing newer has come in since, so there is no edition to show.</p>' +
        '<a class="Button" href="/record">Open the track record</a></div></section></main>',
    );
  });

  test("the strip is the last scan's day, with no sea state, no 0 and the last scan's time", async () => {
    const html = await page(stopped());
    expect(strip(html)).toContain('datetime="2026-11-12"');
    expect(strip(html)).toContain("No. 316. The last edition.");
    expect(strip(html)).toContain(">No new edition<");
    expect(strip(html)).toContain("last scan at 14:02");
    expect(ZERO.test(visible(html))).toBe(false);
    const ja = await page(stopped(), "/ja/");
    expect(strip(ja)).toContain("最終スキャン 14:02");
    expect(main(ja)).toContain("最後のスキャンは 11月12日 14:02 でした。");
  });
});
