import { describe, expect, test } from "bun:test";
import {
  type Language,
  type ReadQueries,
  type SiteMeta,
  type TopicPage,
  TopicPageSchema,
  UNVERIFIED_WORDING,
} from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { prefixOf } from "../core/languages.ts";
import { createSite } from "../core/site.ts";

// #127: "What happened" on the topic page, from the read contracts. The site
// core cannot import fixtures (check-deps), so it is checked here.

const BOARD = "chipmaker-board-founder-ceo";
const UNVERIFIED = "ai-lab-sued-over-agents";
const UNREAD = "six-banks-offline";
const WITHDRAWN = "retailer-extension-recall";
const NONE = "open-weights-quarter-price";
const LANGS: readonly Language[] = ["en", "zh", "ja"];
const MODEL_LINE = 'class="WhatHappened-small WhatHappened-model"';

const busy = createFixtureReadQueries("busy");
const prefix = (lang: Language) => (lang === "en" ? "" : `/${prefixOf(lang)}`);

async function page(q: ReadQueries, slug: string, lang: Language = "en"): Promise<string> {
  const site = createSite(() => q);
  const res = await site.fetch(new Request(`http://x${prefix(lang)}/topic/${slug}`));
  expect(res.status).toBe(200);
  return res.text();
}

async function topic(slug: string): Promise<TopicPage> {
  const lookup = await busy.topic(slug);
  if (lookup?.kind !== "topic") throw new Error(`no topic ${slug}`);
  return lookup.topic;
}

/** The page of `slug` with `change` made to its topic and `meta` to the site. */
async function changed(
  slug: string,
  change: Partial<TopicPage>,
  opts: { lang?: Language; meta?: Partial<SiteMeta> } = {},
): Promise<string> {
  const t = TopicPageSchema.parse({ ...(await topic(slug)), ...change });
  const q: ReadQueries = {
    ...busy,
    topic: async () => ({ kind: "topic", topic: t }),
    siteMeta: async () => ({ ...(await busy.siteMeta()), ...opts.meta }),
  };
  return page(q, slug, opts.lang);
}

/** The "What happened" band of a page. */
function section(html: string): string {
  const from = html.indexOf('<section class="Band" aria-labelledby="band-summary">');
  return html.slice(from, html.indexOf("</section>", from));
}
const published = async (slug: string) => {
  const { summary } = await topic(slug);
  if (summary.status !== "published") throw new Error(slug);
  return summary;
};
/** The clippings' band (#128), which holds every topic's echoes. */
const clippings = (html: string) => {
  const from = html.indexOf('<section class="Band" aria-labelledby="band-clippings">');
  expect(from).toBeGreaterThan(html.indexOf('aria-labelledby="band-summary"'));
  return html.slice(from, html.indexOf("</section>", from));
};
const echoLinks = (html: string) =>
  [
    ...clippings(html).matchAll(/<li class="Clippings-item"><a class="Clipping" href="([^"]+)"/g),
  ].map((m) => m[1]);

describe("a model-written summary", () => {
  test("always has the line that says a model wrote it, in every language of every set", async () => {
    let summaries = 0;
    for (const set of ["busy", "quiet"] as const) {
      const q = createFixtureReadQueries(set);
      const { languages } = await q.siteMeta();
      for (const row of (await q.edition())?.ranking ?? []) {
        const found = await q.topic(row.slug);
        if (found?.kind !== "topic" || found.topic.summary.status !== "published") continue;
        for (const lang of languages) {
          const s = section(await page(q, row.slug, lang));
          expect(s.indexOf(MODEL_LINE)).toBeGreaterThan(s.indexOf("WhatHappened-body"));
          expect(s).toContain(`href="${prefix(lang)}/about#who"`);
          summaries++;
        }
      }
    }
    expect(summaries).toBeGreaterThan(6);
  });

  test("the board's: rail, summary, version, model line, in the page's language", async () => {
    const s = section(await page(busy, BOARD));
    expect(s).toContain(`<p class="Band-note">Written by a model from this topic's echoes.</p>`);
    const en = (await published(BOARD)).texts[0];
    expect(s).toContain(
      `<p class="WhatHappened-body WhatHappened-drop" lang="en">${en?.body}</p><p class="WhatHappened-small">Version 3, updated Nov 19 at 14:08. <span lang="en">A sixth independent source arrived.</span></p>`,
    );
    expect(s).toContain(
      "A model wrote this summary. Code decided that this is a wave and computed its height and rank.",
    );
    const zh = section(await page(busy, BOARD, "zh"));
    expect(zh).toContain('lang="zh">据两家媒体');
    expect(zh).toContain("第 3 版，更新于 11月19日 14:08。");
    const ja = section(await page(busy, BOARD, "ja"));
    expect(ja).toContain('lang="ja">大手半導体');
    expect(ja).toContain("第 3 版、11月19日 14:08 更新。");
  });

  test("a flat topic's line does not say it is a wave or has a rank", async () => {
    const s = section(await page(busy, "chipmaker-arizona-plant-delay"));
    expect(s).toContain("Code decided that this was a wave and computed its height.");
    expect(s).not.toContain("is a wave");
  });

  test("links to the languages it is written in and the site has, not to the one shown", async () => {
    const also = (s: string) =>
      [...s.matchAll(/href="([^"]+)" hreflang="(\w+)" lang="\w+"/g)].map((m) => [m[2], m[1]]);
    expect(also(section(await page(busy, BOARD)))).toEqual([
      ["zh", `/zh-hans/topic/${BOARD}`],
      ["ja", `/ja/topic/${BOARD}`],
    ]);
    expect(also(section(await page(busy, BOARD, "zh")))).toEqual([
      ["en", `/topic/${BOARD}`],
      ["ja", `/ja/topic/${BOARD}`],
    ]);
    const two = { languages: ["en", "ja"] as Language[] };
    expect(also(section(await changed(BOARD, {}, { meta: two })))).toEqual([
      ["ja", `/ja/topic/${BOARD}`],
    ]);
    // Each of those pages shows the summary in that language.
    expect(section(await page(busy, BOARD, "ja"))).toMatch(/WhatHappened-drop" lang="ja"/);
  });

  test("with no text in the page's language, the default language's, marked as such", async () => {
    const summary = await published(BOARD);
    const texts = summary.texts.filter((x) => x.lang !== "zh");
    const s = section(await changed(BOARD, { summary: { ...summary, texts } }, { lang: "zh" }));
    expect(s).toMatch(/WhatHappened-drop" lang="en">The board/);
    expect(s).not.toContain('hreflang="en"');
    expect(s).toContain('hreflang="ja"');
    const only = summary.texts.filter((x) => x.lang === "ja");
    const j = section(await changed(BOARD, { summary: { ...summary, texts: only } }));
    expect(j).toMatch(/WhatHappened-drop" lang="ja"/);
    expect(j).not.toContain("WhatHappened-also");
  });

  test("markup in the model's text, a reason or a correction is text", async () => {
    const evil = '"><script>alert(1)</script><a href="javascript:x">y</a>';
    const summary = await published(BOARD);
    const t = await topic(BOARD);
    const text = [{ lang: "en" as const, text: evil }];
    const s = section(
      await changed(BOARD, {
        summary: { ...summary, reason: text, texts: [{ lang: "en", title: evil, body: evil }] },
        corrections: t.corrections.map((c) => ({ ...c, texts: text })),
        earlierVersions: t.earlierVersions.map((v) => ({ ...v, reason: text })),
      }),
    );
    expect(s).not.toContain("<script");
    expect(s).not.toContain('href="javascript');
    expect([...s.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(["/about#who"]);
  });
});

describe("corrections and earlier versions", () => {
  test("a correction sits above the summary, in the page's language, with its time", async () => {
    const s = section(await page(busy, BOARD));
    const notice = s.indexOf('<article class="Notice" data-kind="correction">');
    expect(notice).toBeGreaterThan(-1);
    expect(notice).toBeLessThan(s.indexOf("WhatHappened-body"));
    expect(s).toContain("Correction, Nov 18 at 09:30</h3>");
    expect(s).toContain("“more than 180,000”.</span> The original text is kept");
    expect(section(await page(busy, BOARD, "ja"))).toContain("訂正、11月18日 09:30</h3>");
  });

  test("the newest correction comes first", async () => {
    const one = { version: 1, texts: [{ lang: "en" as const, text: "x" }] };
    const s = section(
      await changed(BOARD, {
        corrections: [
          { ...one, id: "a", at: "2026-11-17T10:00:00+09:00" },
          { ...one, id: "b", at: "2026-11-18T01:00:00Z" },
        ],
      }),
    );
    expect(s.indexOf("Nov 18 at 10:00")).toBeLessThan(s.indexOf("Nov 17 at 10:00"));
  });

  test("a correction is above a first version too, and there is no list with no earlier version", async () => {
    const s = section(await page(busy, UNREAD));
    expect(s.indexOf("Correction, Nov 19 at 12:10")).toBeLessThan(s.indexOf("WhatHappened-body"));
    expect(s).toContain("Version 1, written Nov 19 at 10:06.");
    expect(s).not.toContain("<details");
  });

  test("earlier versions are collapsed by default, in a <details> that needs no script", async () => {
    const s = section(await page(busy, BOARD));
    expect(s).toContain(
      '<details class="WhatHappened-earlier"><summary class="WhatHappened-toggle">Earlier versions of this summary (2)</summary><ol class="WhatHappened-versions"><li>Version 2, Nov 16 at 09:00. <span lang="en">Five new echoes.</span> Corrected once.</li><li>Version 1, Nov 12 at 18:00. <span lang="en">Written when the wave formed.</span></li></ol></details>',
    );
    expect(s).not.toContain("bd-island");
    const t = await topic(BOARD);
    const twice = t.earlierVersions.map((v) => ({ ...v, corrections: 2 }));
    expect(await changed(BOARD, { earlierVersions: twice })).toContain("Corrected 2 times.");
  });
});

describe("the labels", () => {
  test("an unverified summary shows its label and the neutral words before the summary, no drop cap", async () => {
    const words = {
      en: "We could not confirm this with enough first-hand sources.",
      zh: "尚未经足够的第一手来源证实。",
      "zh-Hant": "尚未經足夠的第一手來源證實。",
      ja: "十分な数の一次情報源による確認が取れていません。",
    };
    for (const lang of LANGS) {
      const s = section(await page(busy, UNVERIFIED, lang));
      const label = s.indexOf(
        `<li class="WhatHappened-label" data-kind="unverified">${UNVERIFIED_WORDING[lang].label}</li>`,
      );
      const caution = s.indexOf(`<p class="WhatHappened-aside">${words[lang]}</p>`);
      const body = s.indexOf('<p class="WhatHappened-body" lang=');
      expect(label).toBeGreaterThan(-1);
      expect(caution).toBeGreaterThan(label);
      expect(body).toBeGreaterThan(caution);
      // `UNVERIFIED_WORDING`: "Nothing may show this note until …".
      expect(s).not.toContain(UNVERIFIED_WORDING[lang].note.split("{min}")[1] as string);
      expect(s).not.toContain("{min}");
    }
  });

  test("a summary written without the source text shows its label and what it rests on", async () => {
    for (const [lang, label, basis] of [
      ["en", "Source text not read", "their articles were not read."],
      ["zh", "未读原文", "没有读原文。"],
      ["ja", "原文未読", "記事本文は読んでいません。"],
    ] as const) {
      const s = section(await page(busy, UNREAD, lang));
      expect(s.indexOf(`data-kind="unread">${label}</li>`)).toBeLessThan(
        s.indexOf("WhatHappened-drop"),
      );
      expect(s).toContain(`data-kind="unread">${label}</li>`);
      expect(s.slice(s.indexOf(MODEL_LINE))).toContain(basis);
    }
  });

  test("both labels: unverified first whatever the data's order; none: no label", async () => {
    const summary = await published(BOARD);
    const both = section(
      await changed(BOARD, {
        summary: { ...summary, labels: ["source_text_not_read", "unverified"] },
      }),
    );
    const un = both.indexOf('data-kind="unverified"');
    expect(un).toBeGreaterThan(-1);
    expect(both.indexOf('data-kind="unread"')).toBeGreaterThan(un);
    expect(section(await page(busy, BOARD))).not.toContain("WhatHappened-label");
  });
});

describe("names or figures not in the sources (issue 659)", () => {
  test("shown as unverified, with its own note instead of the first-hand one", async () => {
    const summary = await published(BOARD);
    const facts = section(
      await changed(BOARD, { summary: { ...summary, labels: ["unverified", "facts_not_found"] } }),
    );
    expect(facts).toContain('data-kind="unverified"');
    expect(facts).toContain("Some names or figures in this summary were not found in its sources.");
    expect(facts).not.toContain("enough first-hand sources");
    const firstHand = section(
      await changed(BOARD, { summary: { ...summary, labels: ["unverified"] } }),
    );
    expect(firstHand).toContain("enough first-hand sources");
    expect(firstHand).not.toContain("were not found in its sources");
  });
});

/** Words only the model wrote, planted wherever the read contracts could hold them. */
const MARK = "Zebrafish";
const planted = (lang: Language = "en") => [{ lang, text: `${MARK} headline` }];

describe("a withdrawn summary", () => {
  test("is not shown: the note with its time and reason stays, and the echo list", async () => {
    const t = await topic(WITHDRAWN);
    for (const lang of LANGS) {
      const html = await page(busy, WITHDRAWN, lang);
      const s = section(html);
      expect(s).toContain('<p class="WhatHappened-aside" data-kind="withdrawn">');
      for (const gone of ["WhatHappened-body", "WhatHappened-model", "<details", "Band-note"]) {
        expect(s).not.toContain(gone);
      }
      expect(echoLinks(html)).toEqual(t.clippings.map((c) => c.url));
      for (const c of t.clippings)
        expect(clippings(html)).toContain(`lang="${c.title.lang}">${c.title.text}<`);
    }
    expect(section(await page(busy, WITHDRAWN))).toContain(
      '<strong>We withdrew this summary on Nov 19 at 12:20.</strong> <span lang="en">It named the wrong company.',
    );
  });

  test("leaves no model-written word anywhere in the page: title, head, attributes, lists", async () => {
    const t = await topic(BOARD);
    const summary = (await topic(WITHDRAWN)).summary;
    expect(summary.status).toBe("withdrawn");
    for (const lang of LANGS) {
      const html = await changed(
        BOARD,
        {
          summary,
          headlines: LANGS.map((l) => planted(l)[0] as { lang: Language; text: string }),
          shortTitles: LANGS.map((l) => planted(l)[0] as { lang: Language; text: string }),
          corrections: t.corrections.map((c) => ({ ...c, texts: planted() })),
          earlierVersions: t.earlierVersions.map((v) => ({ ...v, reason: planted() })),
        },
        { lang },
      );
      expect(html).not.toContain(MARK);
      expect(html).toContain(`<title>${t.sourceHeadline.text} · `);
      expect(html).toMatch(new RegExp(`<h1 [^>]*lang="en">${t.sourceHeadline.text}</h1>`));
      expect(html).not.toContain("TopicHeader-here");
      expect(html.match(/withdrew|撤回/g)?.length).toBe(1);
    }
    // The same plants show while the summary is published, so the test reads them.
    const html = await changed(BOARD, { headlines: planted(), shortTitles: planted() });
    expect(html).toContain(`<title>${MARK} headline`);
    expect(html).toContain(`aria-current="page">${MARK} headline`);
  });
});

describe("the life of the wave, above", () => {
  test("names each moment in the site's own words, with no summary text, withdrawn or none", async () => {
    const t = await topic(BOARD);
    const kinds = ["formed", "summary", "correction", "withdrawn", "merged", "went_flat", "peak"];
    const annotations = kinds.map((kind, i) => ({
      at: `2026-11-1${i + 2}T09:00:00+09:00`,
      kind: kind as TopicPage["history"]["annotations"][number]["kind"],
    }));
    const life = (html: string) => {
      const from = html.indexOf('<section class="WaveLife"');
      expect(from).toBeGreaterThan(-1);
      return html.slice(from, html.indexOf("</section>", from));
    };
    for (const slug of [WITHDRAWN, NONE]) {
      const { summary } = await topic(slug);
      const history = { ...t.history, annotations };
      const bare = { summary, history, headlines: [], shortTitles: [], corrections: [] };
      for (const lang of LANGS) {
        const full = await changed(
          BOARD,
          {
            ...bare,
            headlines: planted(lang),
            shortTitles: planted(lang),
            corrections: t.corrections.map((c) => ({ ...c, texts: planted(lang) })),
            earlierVersions: t.earlierVersions.map((v) => ({ ...v, reason: planted(lang) })),
            mergedFrom: t.mergedFrom.map((m) => ({ ...m, shortTitles: planted(lang) })),
          },
          { lang },
        );
        expect(full).not.toContain(MARK);
        // The chart is the same whatever the model wrote.
        expect(life(full)).toBe(life(await changed(BOARD, bare, { lang })));
      }
      const en = life(await changed(BOARD, bare));
      for (const what of ["new summary", "summary corrected", "summary withdrawn"]) {
        expect(en).toContain(what);
      }
    }
  });
});

describe("the clippings, the call and the related waves, issue 128", () => {
  const CALL = "Axolotl test";
  const REASON = "Axolotl reason";
  const OTHER = "Pangolin headline";
  /** A topic whose every field the model writes is planted, in a state of its summary. */
  async function plant(state: string, lang: Language) {
    const t = await topic(BOARD);
    const { summary } = await topic(state);
    if (t.prediction === null) throw new Error("no test");
    const mine = planted(lang);
    const other = [{ lang, text: OTHER }];
    const verdict = {
      id: "v1",
      outcome: "miss" as const,
      status: "confirmed" as const,
      decidedAt: "2026-11-26T20:00:00+09:00",
      reason: [{ lang, text: REASON }],
      revises: null,
    };
    const full = {
      summary,
      headlines: mine,
      shortTitles: mine,
      corrections: t.corrections.map((c) => ({ ...c, texts: mine })),
      earlierVersions: t.earlierVersions.map((v) => ({ ...v, reason: mine })),
      mergedFrom: t.mergedFrom.map((m) => ({ ...m, shortTitles: mine })),
      clippings: t.clippings.map((c) => ({
        ...c,
        wave: { slug: t.slug, shortTitles: mine, height: t.height },
      })),
      prediction: {
        ...t.prediction,
        criterion: { lang, text: CALL },
        // A confirmed revision, so the struck-through earlier ruling's reason is planted too.
        verdicts: [
          verdict,
          {
            ...verdict,
            id: "v2",
            outcome: "hit" as const,
            decidedAt: "2026-11-28T20:00:00+09:00",
            revises: "v1",
          },
          { ...verdict, id: "v3", status: "proposed" as const, revises: "v2" },
        ],
      },
      related: t.related.map((r) => ({ ...r, headlines: other, shortTitles: other })),
    };
    return { t, html: await changed(BOARD, full, { lang }) };
  }

  test("withdrawn: no model-written word of the topic but the locked test, which stays", async () => {
    for (const lang of LANGS) {
      const { t, html } = await plant(WITHDRAWN, lang);
      expect(html).not.toContain(MARK);
      expect(html).not.toContain(REASON);
      // The test is there once, as the stub's text, and in no attribute.
      expect(html.split(CALL)).toHaveLength(2);
      expect(html).toContain(`<p class="TicketStub-criterion" lang="${lang}">${CALL}</p>`);
      // Another topic's headline is its own: the contract says nothing of its summary.
      expect(html.split(OTHER)).toHaveLength(t.related.length + 1);
      expect([...echoLinks(html)].sort()).toEqual(t.clippings.map((c) => c.url).sort());
    }
  });

  test("no summary yet: no model-written word at all, and no stub; related waves by their source's headline", async () => {
    for (const lang of LANGS) {
      const { t, html } = await plant(NONE, lang);
      for (const word of [MARK, CALL, REASON, OTHER]) expect(html).not.toContain(word);
      expect(html).not.toContain("TicketStub");
      expect(html).not.toContain("band-call");
      for (const r of t.related) {
        expect(html).toContain(`lang="${r.sourceHeadline.lang}">${r.sourceHeadline.text}</a>`);
      }
      expect([...echoLinks(html)].sort()).toEqual(t.clippings.map((c) => c.url).sort());
    }
  });

  test("published: the same plants show, so the two tests above read them", async () => {
    for (const lang of LANGS) {
      const { t, html } = await plant(BOARD, lang);
      expect(html).toContain(`${MARK} headline`);
      expect(html).toContain(CALL);
      expect(html.split(OTHER)).toHaveLength(t.related.length + 1);
      // A confirmed verdict's reason shows beside a published summary (#151,
      // board 44), the current one and the struck-through earlier one, so the
      // withdrawn test above reads both; a proposed one never.
      expect(html.split(REASON)).toHaveLength(3);
      expect(html).toMatch(new RegExp(`<s>[^<]*<span[^>]*>${REASON}</span></s>`));
    }
  });

  test("the fixtures' withdrawn and summary-less topics: a stub and none, in every language", async () => {
    for (const lang of LANGS) {
      const withdrawn = await page(busy, WITHDRAWN, lang);
      const test = (await topic(WITHDRAWN)).prediction?.criterion.text;
      expect(withdrawn).toContain(`>${test}</p>`);
      expect((await topic(NONE)).prediction).not.toBeNull();
      expect(await page(busy, NONE, lang)).not.toContain("TicketStub");
    }
  });
});

describe("a wave with no summary", () => {
  test("shows the note and the echo list only", async () => {
    const t = await topic(NONE);
    for (const lang of LANGS) {
      const html = await page(busy, NONE, lang);
      const s = section(html);
      expect(s).toContain('data-kind="none"');
      for (const gone of ["WhatHappened-body", "WhatHappened-model", "<details", "Band-note"]) {
        expect(s).not.toContain(gone);
      }
      expect(echoLinks(html)).toEqual(t.clippings.map((c) => c.url));
      for (const c of t.clippings)
        expect(clippings(html)).toContain(`lang="${c.title.lang}">${c.title.text}<`);
    }
  });

  test("has no model-written text, even when the topic carries a headline from somewhere", async () => {
    const html = await changed(NONE, { headlines: planted(), shortTitles: planted() });
    expect(html).not.toContain(MARK);
  });

  test("says when it became a wave and when the summary is due, if it is", async () => {
    const at = "2026-11-19T15:00:00+09:00";
    const none = (reason: "pending" | "no_writer" | "failed_checks", expectedAt: string | null) =>
      changed(NONE, { summary: { status: "none", reason, expectedAt } });
    for (const reason of ["pending", "failed_checks"] as const) {
      expect(section(await none(reason, at))).toMatch(
        /<strong>No summary yet\.<\/strong> <span lang="en">This became a wave on Nov \d+ at \d\d:\d\d\. The summary is written on the next run, about Nov 19 at 15:00\.<\/span>/,
      );
      const open = section(await none(reason, null));
      expect(open).toContain("This became a wave on");
      expect(open).not.toContain("next run");
    }
    expect(section(await none("no_writer", null))).toContain(
      '<strong>This site does not write summaries.</strong> <span lang="en">What follows are the sources\' own headlines.</span>',
    );
  });

  test("in every state of the summary the echoes are listed once, as clippings, every one linked", async () => {
    for (const slug of [BOARD, UNVERIFIED, UNREAD, WITHDRAWN, NONE]) {
      const html = await page(busy, slug);
      expect(html.match(/id="band-clippings"/g)).toHaveLength(1);
      const urls = (await topic(slug)).clippings.map((c) => c.url);
      expect(echoLinks(html).sort()).toEqual(urls.sort());
      for (const url of urls) expect(html.split(`href="${url}"`)).toHaveLength(2);
    }
  });
});
