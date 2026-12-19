import { describe, expect, setSystemTime, test } from "bun:test";
import type { Language } from "@bd/contracts";
import { RankRowSchema, type ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { prefixOf } from "../core/languages.ts";
import { change } from "../core/pages/front.tsx";
import { localClock } from "../core/pages/tide.tsx";
import { createSite } from "../core/site.ts";
import { translator } from "../core/strings/index.ts";

/** Every page opens its body with the skip link to `<main id="main">` (#377). */
const SKIP_LINK = /^<a class="skip-link" href="#main">[^<]+<\/a>/;

// The site core cannot import fixtures (check-deps), so the pages it renders
// from fixture data are checked here. The pages are Preact (#271): the
// renderer writes no line breaks and escapes `<`, `&` and, in attributes, `"`.

/**
 * The front page the site serves from `q`, as HTML; `/` is English, the
 * default. The layer is the fixtures', so the site is told so, as
 * `select.ts` tells it (ADR 0021).
 */
async function front(q: ReadQueries | null, lang?: string): Promise<string> {
  const path = lang === undefined || lang === "en" ? "/" : `/${prefixOf(lang as Language)}/`;
  return (
    await createSite(() => q, { fixtures: true }).fetch(new Request(`http://x${path}`))
  ).text();
}

/** The ranking page (`/waves`), where the index of every wave is. */
async function wavesPage(q: ReadQueries, lang?: string): Promise<string> {
  const pre = lang === undefined || lang === "en" ? "" : `/${prefixOf(lang as Language)}`;
  return (
    await createSite(() => q, { fixtures: true }).fetch(new Request(`http://x${pre}/waves`))
  ).text();
}

/** The tide page (`/tide`), where the tide table is since 2026-12. */
async function tide(q: ReadQueries, lang?: string): Promise<string> {
  const pre = lang === undefined || lang === "en" ? "" : `/${prefixOf(lang as Language)}`;
  return (
    await createSite(() => q, { fixtures: true }).fetch(new Request(`http://x${pre}/tide`))
  ).text();
}

/** The page after its `<head>`, which holds the document's own two scripts (#272). */
const body = (html: string) => html.slice(html.indexOf("</head>"));

describe("every page uses the band", () => {
  const pages = async () => ({
    placeholder: await front(null),
    busy: await front(createFixtureReadQueries("busy")),
    fresh: await front(createFixtureReadQueries("fresh")),
  });

  test("all page content sits in bands inside the page width, after the newsstand, issue 116", async () => {
    for (const [name, html] of Object.entries(await pages())) {
      const body = html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
      const outside = body
        .replace(SKIP_LINK, "")
        .replace(
          /^<header class="page"><div class="Masthead" data-compact data-bar[\s\S]*?<\/header>/,
          "",
        )
        .replace(
          /^<main class="page" id="main" tabindex="-1">(?:<section class="Newsstand"[\s\S]*?<\/section>)?(?:<section class="(?:Band|EmptyState|Mosaic)"[\s\S]*?<\/section>|<p><small>[^<]*<\/small><\/p>)+<\/main>(?:<footer class="Footer">[\s\S]*<\/footer>)?$/,
          "",
        );
      expect({ name, outside }).toEqual({ name, outside: "" });
    }
  });

  test("each page has its heading and its bands, named by their rail headings", async () => {
    const { placeholder, busy, fresh } = await pages();
    expect(placeholder).toContain('<html lang="en">');
    expect(placeholder).toContain('<span class="Masthead-name">Breaker Delta</span></a></h1>');
    expect(placeholder).toContain('aria-labelledby="band-scaffold"');
    expect(placeholder).toContain("2.0 scaffold. The site arrives in milestone M3.");
    // The latest front page is the mosaic (2026-12-19), its lead the page's first heading after the masthead.
    expect(busy).toContain('<section class="Mosaic" aria-label="Front page">');
    expect(busy).toContain('<h2 class="Mosaic-lead-title">');
    expect(busy).not.toContain('aria-labelledby="band-front"');
    // The tide table has its own page (2026-12).
    expect(busy).not.toContain('id="band-tide"');
    expect(await tide(createFixtureReadQueries("busy"))).toContain(
      '<h2 id="band-tide" class="Band-name">Tide table</h2>',
    );
    expect(busy).toContain("Tallest wave of the 14:00 edition");
    expect(busy).toContain("16 waves up");
    // Before the first scan the page's content is the empty state (#137),
    // and, as the fresh set writes no summaries, the one band that says so (#90).
    expect(fresh).toContain('<h2 class="EmptyState-title">No waves yet.</h2>');
    expect(fresh.match(/class="Band"/g)).toHaveLength(1);
    expect(fresh).toContain('aria-labelledby="band-no-writer"');
  });

  test("a front page with waves says so when no summaries are written, and not otherwise (#90)", async () => {
    const busy = createFixtureReadQueries("busy");
    expect(await front(busy)).not.toContain('aria-labelledby="band-no-writer"');
    const none: ReadQueries = {
      ...busy,
      async siteMeta() {
        return { ...(await busy.siteMeta()), summariesEnabled: false };
      },
    };
    const html = await front(none);
    expect(html).toContain('<section class="Mosaic" aria-label="Front page">');
    expect(html).toContain('<h2 id="band-no-writer" class="Band-name">No summaries</h2>');
    expect(html).toContain("This site does not write summaries.");
  });

  test("the front page holds the theme switch island; the placeholder holds no island, issues 272 and 105", async () => {
    const { placeholder, busy, fresh } = await pages();
    for (const html of [busy, fresh]) {
      expect(html).toContain(
        '</details></div><bd-island name="ThemeSwitch" props="{&quot;toDark&quot;:&quot;Switch to dark mode&quot;,&quot;toLight&quot;:&quot;Switch to light mode&quot;}"><button type="button" class="ThemeSwitch">',
      );
      // In the date strip, before the search link (#109).
      expect(html).toContain(
        '<span class="ThemeSwitch-name ThemeSwitch-to-dark">Switch to dark mode</span><span class="ThemeSwitch-name ThemeSwitch-to-light">Switch to light mode</span></button></bd-island><span class="SearchEntry">',
      );
    }
    // Its names come from the string tables (#107), so they follow the page's language.
    const zh = await front(createFixtureReadQueries("busy"), "zh");
    expect(zh).toContain(
      '<bd-island name="ThemeSwitch" props="{&quot;toDark&quot;:&quot;切换到深色模式&quot;,&quot;toLight&quot;:&quot;切换到浅色模式&quot;}"><button type="button" class="ThemeSwitch">',
    );
    expect(zh).toContain(
      '<span class="ThemeSwitch-name ThemeSwitch-to-dark">切换到深色模式</span><span class="ThemeSwitch-name ThemeSwitch-to-light">切换到浅色模式</span></button></bd-island>',
    );
    expect(placeholder).not.toContain("<bd-island");
    for (const html of [placeholder, busy]) {
      expect(html).toContain('<script type="module" src="/client/loader.js"></script>');
    }
  });
});

// #109: the date strip, from the edition's fields in the site's time zone.
// The date strip (#109) stood above the masthead until 2026-12-19; since
// then the masthead's row says the edition (`Masthead`'s `edition`).
describe("the edition in the masthead's row", () => {
  /** The edition's paragraph. */
  const when = (html: string) => {
    const at = html.indexOf('<p class="Masthead-edition">');
    return at === -1 ? "" : html.slice(at, html.indexOf("</p>", at) + 4);
  };

  test("the busy edition: its time on the tag, its day and its counts", async () => {
    const html = await front(createFixtureReadQueries("busy"));
    expect(when(html)).toBe(
      '<p class="Masthead-edition"><strong class="Masthead-edition-tag">14:00 edition</strong><span class="Masthead-edition-text"><time datetime="2026-11-19">Thursday, Nov 19</time>, 16 waves up, 5 new today</span></p>',
    );
    expect(html).not.toContain("DateStrip");
  });

  test("the counts come from the edition", async () => {
    const base = createFixtureReadQueries("quiet");
    const plain = await base.edition();
    if (plain === null) throw new Error("quiet has an edition");
    const html = await front(base);
    expect(when(html)).toContain("</time>, 2 waves up, 1 new today<");
    const one = { ...plain, waveCount: 1, formedToday: 3 };
    const changed = await front({ ...base, edition: async () => one });
    expect(when(changed)).toContain("</time>, 1 wave up, 3 new today<");
    // None formed today: the count alone, the tag has the time.
    const none = await front({ ...base, edition: async () => ({ ...plain, formedToday: 0 }) });
    expect(when(none)).toContain("</time>, 2 waves up<");
  });

  test("before the first scan: the next run's day, no tag, no waves, the first scan's time", async () => {
    const html = await front(createFixtureReadQueries("fresh"), "zh");
    expect(when(html)).not.toContain("Masthead-edition-tag");
    // Words, not a 0 (#137).
    expect(when(html)).toContain(
      '<time datetime="2026-11-19">11月19日 星期四</time>，还没有浪，15:00 首次扫描<',
    );
  });

  test("the day is the site's: a run just after midnight in Tokyo is the next day", async () => {
    const base = createFixtureReadQueries("busy");
    const plain = await base.edition();
    if (plain === null) throw new Error("busy has an edition");
    const late = { ...plain, startsAt: "2026-12-31T15:30:00Z", label: "00:30" };
    const html = await front({ ...base, edition: async () => late }, "ja");
    expect(when(html)).toContain('<strong class="Masthead-edition-tag">00:30 版</strong>');
    expect(when(html)).toContain('<time datetime="2027-01-01">1月1日（金）</time>');
  });

  test("the row's tools are the language menu, the theme switch and the search link in the page's language", async () => {
    const html = await front(createFixtureReadQueries("busy"), "ja");
    const at = html.indexOf('<div class="Masthead-tools">');
    const tools = html.slice(at, html.indexOf("</header>", at));
    expect(tools).toStartWith('<div class="Masthead-tools"><div class="LanguageMenu">');
    expect(tools).toContain('</details></div><bd-island name="ThemeSwitch"');
    expect(tools).toContain('</bd-island><span class="SearchEntry"><a class="Button');
    expect(tools).toContain('href="/ja/search"');
    expect(tools).toContain('<span class="SearchEntry-label">検索</span></a></span></div>');
  });
});

// #110: every public page opens with the same masthead, in its own language.
describe("every page has the masthead", () => {
  const masthead = (html: string) => {
    // In the page's header, after the skip link (#377) and the date strip where the page has one (#109).
    const at = html.indexOf('<div class="Masthead" data-compact data-bar');
    const body = html.slice(html.indexOf("<body>") + 6).replace(SKIP_LINK, "");
    return body.startsWith('<header class="page">') && at !== -1
      ? html.slice(at, html.indexOf("</header>", at))
      : "";
  };

  test("the placeholder and every fixture set's front page, the front page marked", async () => {
    const pages = [
      await front(null),
      ...(await Promise.all(
        (["busy", "fresh", "quiet"] as const).map((s) => front(createFixtureReadQueries(s))),
      )),
    ];
    for (const html of pages) {
      const m = masthead(html);
      expect(m).toContain('<h1 class="Masthead-title"><a class="Masthead-home" href="/">');
      expect(m).toContain('<nav class="Masthead-nav" aria-label="Main">');
      expect(m).toContain('<a class="Masthead-link" href="/" aria-current="page">Front page</a>');
      expect(m).toContain('<a class="Masthead-link" href="/sources">Sources</a>');
      // Changes, Echoes and the track record were taken off the site in 2026-12.
      for (const gone of ["/changes", "/echoes", "/record"]) {
        expect(m).not.toContain(`class="Masthead-link" href="${gone}"`);
      }
      // The one-row masthead: one navigation, no "Sections" disclosure, no wave band.
      expect(m).toContain('<div class="Masthead" data-compact data-bar');
      expect(m).not.toContain("Masthead-sections");
      expect(m).not.toContain("Masthead-wave");
      expect(m.match(/aria-current="page"/g)?.length).toBe(1);
      expect(html.match(/class="Masthead"/g)?.length).toBe(1);
    }
  });

  test("its links and labels are in the page's language", async () => {
    const zh = masthead(await front(createFixtureReadQueries("busy"), "zh"));
    expect(zh).toContain('<a class="Masthead-home" href="/zh-hans/">');
    expect(zh).toContain('<nav class="Masthead-nav" aria-label="主导航">');
    expect(zh).toContain('<a class="Masthead-link" href="/zh-hans/" aria-current="page">头版</a>');
    expect(zh).toContain('<a class="Masthead-link" href="/zh-hans/waves">排名</a>');
    expect(zh).toContain('<span class="Masthead-name">Breaker Delta</span>');
    const ja = masthead(await front(createFixtureReadQueries("busy"), "ja"));
    expect(ja).toContain('<a class="Masthead-link" href="/ja/sources">ソース</a>');
  });

  // #147: the wordmark is never translated; the site's own name in the page's language is beside it.
  test("the Chinese and Japanese pages add the site's name in their language beside the wordmark", async () => {
    const busy = createFixtureReadQueries("busy");
    expect(masthead(await front(busy, "zh"))).toContain(
      '<span class="Masthead-name">Breaker Delta</span><span class="Masthead-local">浪尖</span></a>',
    );
    expect(masthead(await front(busy, "ja"))).toContain(
      '<span class="Masthead-name">Breaker Delta</span><span class="Masthead-local"><ruby>波頭<rt>なみがしら</rt></ruby></span></a>',
    );
    expect(masthead(await front(busy, "en"))).not.toContain("Masthead-local");
  });
});

// #111: every page ends with the footer, in the page's language. The form
// shows only when the site sends email (#81 hides it otherwise).
describe("the footer", () => {
  test("the busy set sends email, so its footer has the form; fresh and quiet do not", async () => {
    const busy = await front(createFixtureReadQueries("busy"));
    expect(busy).toContain(
      '</main><footer class="Footer"><div class="Footer-sea"><div class="Footer-sky">',
    );
    expect(busy).toContain(
      '<div class="Footer-top" id="subscribe"><bd-island name="SubscribeForm"',
    );
    expect(busy).toContain('<form class="SubscribeForm-form" method="post" action="/subscribe">');
    expect(busy).toContain(">One email a day, with the new waves.</label>");
    for (const set of ["fresh", "quiet"] as const) {
      const html = await front(createFixtureReadQueries(set));
      expect(html).toContain('</main><footer class="Footer"><div class="Footer-sea">');
      expect(html).not.toContain("Footer-top");
      expect(html).not.toContain("<form");
    }
  });

  test("its text and links follow the page's language", async () => {
    const zh = await front(createFixtureReadQueries("busy"), "zh");
    expect(zh).toContain('action="/zh-hans/subscribe"');
    expect(zh).toContain(">每天一封邮件，带来新成的浪。</label>");
    expect(zh).toContain('<nav class="Footer-nav" aria-label="页脚">');
    expect(zh).toContain('<a class="Footer-link" href="/zh-hans/about#height">浪高是怎么算的</a>');
    // The columns' titles, in order (owner, 2026-12-19).
    expect(
      [...zh.matchAll(/<h2 class="Footer-group-title" id="[^"]+">([^<]+)<\/h2>/g)].map((m) => m[1]),
    ).toEqual(["阅读", "订阅", "数据与开源", "关于"]);
    expect(zh).toContain('<span class="Footer-note">Breaker Delta 是开源项目。</span>');
    // Every link, column by column, in the page's language; the repository ends the third.
    const links = (html: string) =>
      [...html.matchAll(/<a class="Footer-link" href="([^"]+)"/g)].map((m) => m[1]);
    const repo = "https://github.com/daiyanze/breakerdelta";
    const all = (pre: string) => [
      `${pre}/`,
      `${pre}/reports`,
      `${pre}/waves`,
      `${pre}/tide`,
      `${pre}/sources`,
      "#subscribe",
      `${pre}/feed.xml`,
      `${pre}/about#open`,
      `${pre}/about#own`,
      repo,
      `${pre}/about`,
      `${pre}/about#height`,
      `${pre}/privacy`,
      `${pre}/terms`,
    ];
    expect(links(zh)).toEqual(all("/zh-hans"));
    const ja = await front(createFixtureReadQueries("busy"), "ja");
    expect(links(ja)).toEqual(all("/ja"));
    const en = await front(createFixtureReadQueries("busy"));
    expect(links(en)).toEqual(all(""));
    expect(en).toContain(
      '<a class="Footer-link" href="https://github.com/daiyanze/breakerdelta">GitHub</a>',
    );
  });
});

describe("the footer bar, issue 519", () => {
  test("starts with the copyright line, the year in the site's time zone", async () => {
    const q = createFixtureReadQueries("busy");
    const { timeZone } = await q.siteMeta();
    expect(timeZone).toBe("Asia/Tokyo");
    // 15:30 UTC on Dec 31 is already the new year in Tokyo.
    setSystemTime(new Date("2026-12-31T15:30:00Z"));
    try {
      for (const lang of ["en", "zh", "ja"]) {
        const html = await front(q, lang);
        expect(html).toContain(
          '<div class="Footer-notes"><span class="Footer-note">© 2027 Breaker Delta</span><span class="Footer-note">',
        );
      }
    } finally {
      setSystemTime();
    }
  });
});

describe("the line under a headline, issue 119", () => {
  // The wording of a wave's 24-hour change, as the topic page and the related
  // waves show it. The front page's tiles word theirs in `mosaic.test.ts`.
  test("no change 24 hours ago: today, yesterday or earlier", () => {
    const cases: ["today" | "yesterday" | "earlier", string, string, string][] = [
      ["today", "New today.", "今天新成。", "きょうできた波。"],
      ["yesterday", "Formed yesterday.", "昨天新成。", "きのうできた波。"],
      [
        "earlier",
        "Up again after going flat.",
        "退平后再次涌起。",
        "いったん凪いだあと、ふたたび立った波。",
      ],
    ];
    for (const [formed, en, zh, ja] of cases) {
      const row = { change24h: null };
      expect(change(row, formed, translator("en"))).toEqual({ delta: en, fading: false });
      expect(change(row, formed, translator("zh")).delta).toBe(zh);
      expect(change(row, formed, translator("ja")).delta).toBe(ja);
    }
  });

  test("a change is worded as it is shown, rounded; a rounded 0 is level and not going out", () => {
    const cases: [number, string, boolean][] = [
      [-0.3, "Level over 24 hours.", false],
      [0, "Level over 24 hours.", false],
      [0.4, "Level over 24 hours.", false],
      [-0.5, "Level over 24 hours.", false],
      [-0.6, "Down 1% in 24 hours.", true],
      [0.5, "Up 1% in 24 hours.", false],
      [-18.4, "Down 18% in 24 hours.", true],
      [62.7, "Up 63% in 24 hours.", false],
    ];
    for (const [change24h, delta, fading] of cases) {
      expect({ change24h, ...change({ change24h }, "earlier", translator("en")) }).toEqual({
        change24h,
        delta,
        fading,
      });
    }
    expect(change({ change24h: -0.3 }, "earlier", translator("zh")).delta).toBe("24 小时内持平。");
    expect(change({ change24h: -0.3 }, "earlier", translator("ja")).delta).toBe(
      "24 時間で横ばい。",
    );
  });
});

// #46: a model-written headline that holds markup renders as text. The
// pipeline refuses such text before storing it (`writesNoMarkup`); this is
// the second guard, at render.
describe("model text renders as text", () => {
  test("a headline with markup adds no element and no link", async () => {
    const base = createFixtureReadQueries("busy");
    const plain = await base.edition();
    if (plain === null) throw new Error("busy has an edition");
    const injected = [
      '<a href="javascript:alert(1)">x</a>',
      "<img src=x onerror=alert(1)>",
      "</a><script>alert(1)</script>",
      '" onmouseover="alert(1)',
    ];
    const ranking = plain.ranking.map((row, i) => ({
      ...row,
      headlines: row.headlines.map((h) => ({ ...h, text: injected[i % injected.length] ?? "" })),
    }));
    const html = await front({ ...base, edition: async () => ({ ...plain, ranking }) }, "en");
    const before = await front(base, "en");
    const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
    expect(count(html, /<a\b/g)).toBe(count(before, /<a\b/g));
    expect(body(html)).not.toContain("<script");
    expect(html).not.toContain("<img");
    const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
    // The site's own links: topics, the changes that went flat (#122), the
    // track record (#123), the echoes and the site's own ad (#124), and the
    // box's editions (#116).
    expect(main).not.toMatch(
      /href="(?!\/topic\/|\/\?day=\d{4}-\d{2}-\d{2}#back-issues"|\/edition\/\d{8}T\d{4}(?:#newsstand)?"|https:\/\/|\/changes\?type=went_flat"|\/changes"|\/record"|\/echoes"|\/reports\/(?:daily|weekly|monthly)\/[\d-]+"|\/waves"|\/privacy"|\/about#own")/,
    );
    expect(html).not.toContain('" onmouseover');
    expect(html).toContain("&lt;img src=x onerror=alert(1)>");
  });
});

// #271: escaping is the renderer's. Fixture text with `<script>` and `&`, and
// an attribute with `"`, appear only in their escaped forms.
describe("the renderer escapes fixture text", () => {
  test("<script>, & and an attribute's quote appear only escaped", async () => {
    const base = createFixtureReadQueries("busy");
    const plain = await base.edition();
    if (plain === null) throw new Error("busy has an edition");
    const [first, ...rest] = plain.ranking;
    if (first === undefined) throw new Error("busy has waves");
    const marked = {
      ...first,
      headlines: first.headlines.map((h) => ({ ...h, text: 'A <script>x</script> & "b"' })),
    };
    const edition = { ...plain, ranking: [marked, ...rest] };
    const html = await front({ ...base, edition: async () => edition }, "en");
    expect(html).toContain(">A &lt;script>x&lt;/script> &amp; &quot;b&quot;</a>");
    expect(body(html)).not.toContain("<script");
    expect(html).not.toContain(" & ");
  });
});

// #121: the tide table, from the edition's `tideTable` and the site's time zone.
describe("the tide table", () => {
  test("the tide page is the band alone, one dot and one link per wave", async () => {
    const html = await tide(createFixtureReadQueries("busy"));
    const main = html.slice(html.indexOf("<main"));
    expect(main).not.toContain('<section class="Newsstand"');
    expect(main).not.toContain('id="band-front"');
    // The fading notices, "Were we right?" and the classifieds were taken off in 2026-12.
    for (const gone of ["band-fading", "band-verdicts", "band-classifieds"]) {
      expect(main).not.toContain(`id="${gone}"`);
    }
    expect(main).toContain('<h2 id="band-tide" class="Band-name">Tide table</h2>');
    expect(main).toContain('aria-label="5 stories became waves today, between 08:00 and 14:00."');
    expect(main.match(/<circle class="TideTable-dot"/g)?.length).toBe(5);
    // Latest first; a wave with no summary keeps its source's own headline.
    expect(main).toContain(
      '<a class="TideTable-link" href="/topic/open-weights-quarter-price"><span class="TideTable-at">14:00</span><span class="TideTable-title" lang="en">Open-weights model released with pricing at 25% of flagship</span><span class="TideTable-wave">126</span></a>',
    );
    expect(main).toContain('<text class="TideTable-nowLabel" x="58.333%" y="22">now</text>');
  });

  test("in Chinese, its text and links are the page's language", async () => {
    const html = await tide(createFixtureReadQueries("busy"), "zh");
    expect(html).toContain('<h2 id="band-tide" class="Band-name">潮汐表</h2>');
    expect(html).toContain('aria-label="今天有 5 个故事成了浪，时间在 08:00 到 14:00 之间。"');
    expect(html).toContain(
      '<a class="TideTable-link" href="/zh-hans/topic/six-banks-offline"><span class="TideTable-at">10:00</span><span class="TideTable-title" lang="zh">美国六家银行同一个下午相继宕机</span>',
    );
    expect(html).toContain(">满潮 09:30</text>");
  });

  test("no chart with one new wave (board 19): the band says why; none on a flat sea or on the front page", async () => {
    const quiet = await tide(createFixtureReadQueries("quiet"));
    expect(quiet).not.toContain("TideTable");
    expect(quiet).toContain(
      '<p class="Band-note">Fewer than 2 stories became waves today, so there is no tide to draw yet. The other ranges show the waves still up.</p>',
    );
    expect(await tide(createFixtureReadQueries("fresh"))).not.toContain('id="band-tide"');
    for (const set of ["busy", "quiet", "fresh"] as const) {
      expect(await front(createFixtureReadQueries(set))).not.toContain("TideTable");
    }
  });

  test("how many waves it needs is the tideMinWaves setting, issue 303", async () => {
    const busy = createFixtureReadQueries("busy");
    const quiet = createFixtureReadQueries("quiet");
    const needing = (q: ReadQueries, tideMinWaves: number): ReadQueries => ({
      ...q,
      siteMeta: async () => ({ ...(await q.siteMeta()), tideMinWaves }),
    });
    // Busy has five waves formed today, quiet one.
    expect(await tide(needing(busy, 5))).toContain("TideTable");
    expect(await tide(needing(busy, 6))).not.toContain("TideTable");
    expect(await tide(needing(busy, 6))).toContain("Fewer than 6 stories became waves today");
    expect(await tide(quiet)).not.toContain("TideTable");
    expect(await tide(needing(quiet, 1))).toContain("TideTable");
  });

  test("a formation time is read in the site's time zone", () => {
    expect(localClock("2026-11-19T08:00:00+09:00", "Asia/Tokyo")).toEqual({ at: "08:00", hour: 8 });
    expect(localClock("2026-11-18T23:30:00Z", "Asia/Tokyo")).toEqual({ at: "08:30", hour: 8.5 });
    expect(localClock("2026-11-19T00:45:00+09:00", "UTC")).toEqual({ at: "15:45", hour: 15.75 });
  });
});

describe("the index, issue 120", () => {
  /** The index island's server markup. */
  const indexOf = (html: string) =>
    html.slice(html.indexOf('<aside class="Index"'), html.indexOf("</aside>") + 8);
  const ROW =
    /<a class="IndexRow" href="([^"]+)"><span class="IndexRow-rank">(\d+)<\/span><span class="IndexRow-title" lang="([\w-]+)">([^<]+)<\/span><span class="IndexRow-leader" aria-hidden="true"><\/span><span class="IndexRow-change( IndexRow-new)?">([^<]*)<\/span><data class="IndexRow-number( IndexRow-new)?" value="([\d.]+)">(\d+)<\/data><\/a>/g;
  const rowsOf = (html: string) =>
    [...indexOf(html).matchAll(ROW)].map((m) => ({
      href: m[1],
      rank: Number(m[2]),
      lang: m[3],
      title: m[4],
      change: m[6],
      red: m[5] !== undefined && m[7] !== undefined,
      number: Number(m[9]),
    }));

  test("every wave, tallest first, each linking to its topic page, on the ranking page", async () => {
    const q = createFixtureReadQueries("busy");
    const edition = await q.edition();
    if (edition === null) throw new Error("busy has an edition");
    const en = await wavesPage(q);
    // Without the spare rows (`indexFillRows`), which show only where the column has room.
    const rows = rowsOf(en.replace(/<li class="Index-item" data-spare>[\s\S]*?<\/li>/g, ""));
    const top = edition.ranking;
    expect(rows).toHaveLength(16);
    expect(rows.map((r) => r.href)).toEqual(top.map((r) => `/topic/${r.slug}`));
    expect(rows.map((r) => r.rank)).toEqual(top.map((r) => r.rank));
    expect(rows.map((r) => r.number)).toEqual(top.map((r) => Math.round(r.height)));
    // The short title, not the headline.
    expect(rows[0]?.title).toBe("Founder CEO ousted");
  });

  test("the change: new (red) for a wave formed today, the rounded percent otherwise, nothing when level", async () => {
    const en = rowsOf(await wavesPage(createFixtureReadQueries("busy")));
    const at = (rank: number) => en[rank - 1];
    expect(at(1)).toMatchObject({ change: "+63%", red: false });
    expect(at(2)).toMatchObject({ change: "new", red: true });
    expect(at(5)).toMatchObject({ change: "−18%", red: false });
    expect(at(7)).toMatchObject({ change: "new", red: true });
    expect(en.filter((r) => r.red).map((r) => r.rank)).toEqual([2, 3, 4, 6, 7]);
  });

  test("a null change on a wave that formed before today shows nothing and is not red", async () => {
    const base = createFixtureReadQueries("busy");
    const plain = await base.edition();
    if (plain === null) throw new Error("busy has an edition");
    const yesterday = { change24h: null, formedAt: "2026-11-18T23:30:00+09:00" };
    const ranking = plain.ranking.map((r, i) =>
      i === 7 ? RankRowSchema.parse({ ...r, ...yesterday }) : r,
    );
    const rows = rowsOf(await wavesPage({ ...base, edition: async () => ({ ...plain, ranking }) }));
    expect(rows[7]).toMatchObject({ change: "", red: false });
  });

  // Review of #301: the change is shown rounded, so a fraction under 0.5 is level.
  test("the change is the rounded percent: 12.6 is +13%, -12.6 is −13%, ±0.4 is level", async () => {
    const base = createFixtureReadQueries("busy");
    const plain = await base.edition();
    if (plain === null) throw new Error("busy has an edition");
    const changes = new Map([
      [0, 12.6],
      [4, -12.6],
      [7, 0.4],
      [8, -0.4],
    ]);
    const ranking = plain.ranking.map((r, i) => {
      const change24h = changes.get(i);
      return change24h === undefined ? r : RankRowSchema.parse({ ...r, change24h });
    });
    const rows = rowsOf(await wavesPage({ ...base, edition: async () => ({ ...plain, ranking }) }));
    expect([0, 4, 7, 8].map((i) => rows[i]?.change)).toEqual(["+13%", "−13%", "", ""]);
  });

  test("the text follows the page's language, the titles keep theirs", async () => {
    const q = createFixtureReadQueries("busy");
    const en = indexOf(await wavesPage(q));
    expect(en).toContain('<h2 id="index-name" class="Index-name">The ranking</h2>');
    expect(en).not.toContain("Index-all");
    expect(en).toContain(
      '<p class="Index-note">Red numbers formed today. The change is over 24 hours.</p>',
    );
    const zhHtml = await wavesPage(q, "zh");
    const zh = rowsOf(zhHtml);
    expect(zh[0]).toMatchObject({ lang: "zh", title: "创始人 CEO 出局", change: "+63%" });
    expect(zh[1]).toMatchObject({ change: "新", red: true });
    // Rank 7 has no Chinese short title or headline: its title keeps its own language.
    expect(zh[6]?.lang).not.toBe("zh");
    expect(indexOf(await wavesPage(q, "ja"))).toContain(
      '<h2 id="index-name" class="Index-name">順位</h2>',
    );
  });

  test("a quiet sea's two waves: no button; a flat sea: no index", async () => {
    const quiet = indexOf(await wavesPage(createFixtureReadQueries("quiet")));
    expect(rowsOf(quiet)).toHaveLength(2);
    expect(quiet).not.toContain("<button");
    expect(await wavesPage(createFixtureReadQueries("fresh"))).not.toContain("Index");
  });
});
