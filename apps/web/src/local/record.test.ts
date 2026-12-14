import { describe, expect, test } from "bun:test";
import type { ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries, FIXTURE_SET_NAMES } from "@bd/fixtures";
import { createSite } from "../core/site.ts";

// The track record's overview (#130; the rows under it are in
// `ledger.test.ts`), as the site serves it. The site core
// cannot import fixtures (check-deps), so it is checked here.

async function page(q: ReadQueries, path = "/record"): Promise<string> {
  const res = await createSite(() => q).fetch(new Request(`http://x${path}`));
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  return res.text();
}

const main = (html: string) => html.slice(html.indexOf("<main"), html.indexOf("</main>"));

/** The kinds of the field's marks, in order, without the legend's. */
const marks = (html: string) => {
  const list = /<ol class="VerdictMarks-list"[\s\S]*?<\/ol>/.exec(html)?.[0] ?? "";
  return [...list.matchAll(/data-mark="(\w+)"/g)].map((m) => m[1] as string);
};

describe("the track record page, issue 130", () => {
  test("before any verdict: no percentage anywhere, and the first due date (board 06)", async () => {
    const q = createFixtureReadQueries("quiet");
    const record = await q.trackRecord();
    expect(record.score.rate).toBeNull();
    const html = main(await page(q));
    expect(html).not.toContain("%");
    expect(html).not.toContain("RecordHero-score");
    expect(html).toContain(
      '<p class="RecordHero-none">No verdicts yet.</p><p class="RecordHero-detail">2 waves are registered. The first test comes due on Nov 26, in 7 days. Until one is confirmed there is no hit rate to show.</p>',
    );
    expect(marks(html)).toEqual(["waiting", "waiting"]);
  });

  test("before any wave: no percentage, no mark, and it says so", async () => {
    const html = main(await page(createFixtureReadQueries("fresh")));
    expect(html).not.toContain("%");
    expect(html).toContain(
      '<p class="RecordHero-none">No verdicts yet.</p><p class="RecordHero-detail">No wave has formed yet, so no test is locked.</p>',
    );
    expect(html).toContain(
      '<p class="WaveField-empty">No waves yet. Each one gets a mark here when it forms.</p>',
    );
    expect(marks(html)).toEqual([]);
  });

  test("with no edition there is no day to count from: the due date alone", async () => {
    const q = createFixtureReadQueries("quiet");
    const html = main(await page({ ...q, edition: async () => null }));
    expect(html).toContain("The first test comes due on Nov 26. Until one is confirmed");
  });

  test("with verdicts: the rate, what it is of, the counts, and a mark per wave (board 07)", async () => {
    const q = createFixtureReadQueries("busy");
    const record = await q.trackRecord();
    const html = main(await page(q));
    expect(html).toContain(
      '<p class="RecordHero-score"><span class="RecordHero-value">50%</span> <span class="RecordHero-label">of 4 confirmed verdicts held up</span></p><p class="RecordHero-detail">1 hit, 2 partial, 1 miss. A partial counts as half.</p>',
    );
    expect(html).not.toContain("No verdicts yet");
    expect(record.marks.length).toBe(23);
    expect(marks(html)).toEqual(record.marks.map((m) => m.mark));
    expect(html).toContain('<ol class="VerdictMarks-list" aria-label="23 waves, oldest first">');
    expect(html).toContain(
      '<p class="WaveField-note">23 registered, oldest first. One mark each.</p>',
    );
  });

  test("board 07's own numbers", async () => {
    const q = createFixtureReadQueries("busy");
    const plain = await q.trackRecord();
    const html = main(
      await page({
        ...q,
        trackRecord: async () => ({
          ...plain,
          score: {
            rate: (17 + 6 * 0.5) / 28,
            confirmed: 28,
            hit: 17,
            partial: 6,
            miss: 5,
            undetermined: 3,
          },
        }),
      }),
    );
    expect(html).toContain(
      '<span class="RecordHero-value">71%</span> <span class="RecordHero-label">of 28 confirmed verdicts held up</span></p><p class="RecordHero-detail">17 hits, 6 partial, 5 misses. A partial counts as half. 3 undecided verdicts are left out of the rate.</p>',
    );
  });

  test("the page's parts in the boards' order", async () => {
    const html = main(await page(createFixtureReadQueries("busy")));
    expect([...html.matchAll(/<(h[12])[^>]*>([^<]+)<\/h[12]>/g)].map((m) => [m[1], m[2]])).toEqual([
      ["h1", "Were we right?"],
      ["h2", "Every wave so far"],
      ["h2", "The ledger"],
      ["h2", "Overdue"],
      ["h2", "By summary writer"],
      ["h2", "How a verdict is made"],
    ]);
    expect(html.match(/<li class="VerdictSteps-step">/g)).toHaveLength(4);
    expect(html.match(/aria-label="A rubber stamp beside an ink pad"/g)).toHaveLength(1);
    expect(html.match(/<li class="VerdictMarks-key">/g)).toHaveLength(6);
  });

  test("the note names the reviewWindowDays setting, in each language", async () => {
    const base = createFixtureReadQueries("busy");
    const q: ReadQueries = {
      ...base,
      siteMeta: async () => ({ ...(await base.siteMeta()), reviewWindowDays: 30 }),
    };
    const en = main(await page(q));
    expect(en).toContain("30 days later we check it against outside reporting");
    const zh = main(await page(q, "/zh-hans/record"));
    expect(zh).toContain("30 天后对照外部报道检验");
    const ja = main(await page(q, "/ja/record"));
    expect(ja).toContain("30 日後に外部の報道と照らし合わせ");
    // The overview's own text: a test in the ledger may name its days itself.
    for (const html of [en, zh, ja]) {
      const note = /<p class="RecordHero-note">[^<]*/.exec(html)?.[0] ?? "";
      expect(note).toContain("30");
      expect(note).not.toContain("14");
    }
  });

  test("in each language: the heading, the score's text, the legend and the steps", async () => {
    const q = createFixtureReadQueries("busy");
    const zh = await page(q, "/zh-hans/record");
    expect(zh).toContain('<html lang="zh-Hans">');
    expect(zh).toContain("<title>战绩 · Breaker Delta</title>");
    expect(zh).toContain('<h1 class="RecordHero-title">我们说对了吗？</h1>');
    expect(zh).toContain(
      '<span class="RecordHero-value">50%</span> <span class="RecordHero-label">4 条已确认结论的命中率</span>',
    );
    expect(zh).toContain("</svg>还没到期</li>");
    expect(zh).toContain("结论是怎么来的");
    const ja = await page(q, "/ja/record");
    expect(ja).toContain("<title>的中記録 · Breaker Delta</title>");
    expect(ja).toContain('<h1 class="RecordHero-title">当たったか？</h1>');
    expect(ja).toContain("</svg>期限前</li>");
    expect(ja).toContain("判定ができるまで");
  });

  test("its head, header and footer: the title, the strip, Track record marked, one h1", async () => {
    for (const set of FIXTURE_SET_NAMES) {
      const html = await page(createFixtureReadQueries(set));
      expect(html).toContain("<title>Track record · Breaker Delta</title>");
      expect(html).toContain('<link rel="alternate" hreflang="en" href="http://x/record"/>');
      expect(html).toContain('<header class="page"><div class="DateStrip">');
      expect(html).toContain(
        '<a class="Masthead-link" href="/record" aria-current="page">Track record</a>',
      );
      expect(html.match(/<h1/g)).toHaveLength(1);
      expect(html).toContain('</main><footer class="Footer">');
    }
  });
});
