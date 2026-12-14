import { describe, expect, test } from "bun:test";
import type { ReadQueries, TrackRecord } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../core/site.ts";

// The track record's rows (#131), as the site serves them. The site core
// cannot import fixtures (check-deps), so it is checked here.

async function page(q: ReadQueries, path = "/record"): Promise<string> {
  const res = await createSite(() => q).fetch(new Request(`http://x${path}`));
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  return res.text();
}

/** One band of the page, by its id. */
function band(html: string, id: string): string {
  const start = html.indexOf(`<section class="Band" aria-labelledby="band-${id}">`);
  expect(start).toBeGreaterThan(0);
  return html.slice(start, html.indexOf("</section>", start));
}

const rows = (html: string) => html.split('<li class="Ledger-row">').slice(1);
const topics = (html: string) =>
  [...html.matchAll(/class="Ledger-topic" href="([^"]+)"/g)].map((m) => m[1]);
const stamps = (html: string) =>
  [...html.matchAll(/class="Stamp" data-kind="(\w+)">([^<]+)</g)].map((m) => [m[1], m[2]]);

/** `busy` with its track record changed. */
async function busyWith(change: (record: TrackRecord) => TrackRecord): Promise<ReadQueries> {
  const q = createFixtureReadQueries("busy");
  const record = change(await q.trackRecord());
  return { ...q, trackRecord: async () => record };
}

describe("the ledger, issue 131", () => {
  test("one row per wave, oldest first, with its test word for word", async () => {
    const q = createFixtureReadQueries("busy");
    const record = await q.trackRecord();
    const html = await page(q);
    const overdue = new Set(record.overdue.map((r) => r.slug));
    const listed = record.ledger.filter((r) => !overdue.has(r.slug));
    expect(topics(band(html, "ledger"))).toEqual(listed.map((r) => `/topic/${r.slug}`));
    expect(listed.length + record.overdue.length).toBe(record.registered);
    for (const row of record.ledger) {
      expect(html).toContain(
        `<p class="Ledger-criterion" lang="${row.prediction.criterion.lang}">${row.prediction.criterion.text}</p>`,
      );
    }
    expect(band(html, "ledger")).toContain("Show all 22 waves");
  });

  test("a stamp is the read contract's mark: all six can show", async () => {
    const kinds = ["waiting", "under_review", "hit", "partial", "miss", "undetermined"] as const;
    const q = await busyWith((record) => ({
      ...record,
      overdue: [],
      ledger: record.ledger.slice(0, kinds.length),
      marks: record.marks.map((m, i) => ({ ...m, mark: kinds[i] ?? "waiting" })),
    }));
    expect(stamps(band(await page(q), "ledger"))).toEqual([
      ["due", "Due Nov 11"],
      ["under_review", "Under review"],
      ["hit", "Hit"],
      ["partial", "Partial, revised"],
      ["miss", "Miss"],
      ["undetermined", "Undecided"],
    ]);
  });

  test("before any verdict: due stamps, the due date in each (board 06)", async () => {
    const html = await page(createFixtureReadQueries("quiet"));
    expect(stamps(band(html, "ledger"))).toEqual([
      ["due", "Due Nov 26"],
      ["due", "Due Dec 3"],
    ]);
    expect(rows(band(html, "ledger"))[0]).toContain(
      '<div class="Ledger-dates"><span>A wave since Nov 12</span><span>Waiting</span></div>',
    );
    expect(band(html, "overdue")).toContain(
      '<p class="Ledger-empty">Nothing is due yet. A verdict left unconfirmed past its due date and the grace period will be listed here, in the open.</p>',
    );
    expect(band(html, "writers")).toContain(
      '<p class="WriterScores-empty">Every summary records its writer. Once verdicts land, each writer gets its own hit rate here.</p>',
    );
  });

  test("a verdict: its reason as stored, the due date and when it was confirmed", async () => {
    const [first] = rows(band(await page(createFixtureReadQueries("busy")), "ledger"));
    expect(first).toContain(
      '<p class="Ledger-evidence" lang="en">A new season was confirmed, but no date.</p>',
    );
    expect(first).toContain(
      "<span>A wave since Oct 28</span><span>Due Nov 11</span><span>Confirmed Nov 12</span>",
    );
  });

  test("a revised verdict keeps the earlier one struck through (ADR 0013)", async () => {
    const revised = rows(band(await page(createFixtureReadQueries("busy")), "ledger"))[2] ?? "";
    expect(revised).toContain('data-kind="partial">Partial, revised<');
    expect(revised).toContain(
      'Earlier verdict: <s>Undecided. <span lang="en">The reports we found did not mention other vendors either way.</span></s>',
    );
    expect(revised).toContain("<span>Due Nov 15</span><span>Revised Nov 18</span>");
  });

  test("before any wave: a sentence in each section, and no row", async () => {
    const html = await page(createFixtureReadQueries("fresh"));
    expect(band(html, "ledger")).toContain(
      '<p class="Ledger-empty">No wave has formed yet, so no test is locked.</p>',
    );
    expect(band(html, "overdue")).toContain("Nothing is due yet.");
    expect(band(html, "writers")).toContain("WriterScores-empty");
    expect(html).not.toContain("Ledger-row");
  });
});

describe("overdue, issue 131", () => {
  test("calls past due with no confirmed verdict are listed separately, and only there", async () => {
    const q = createFixtureReadQueries("busy");
    const html = await page(q);
    const list = band(html, "overdue");
    expect(topics(list)).toEqual(["/topic/chip-export-rule-draft"]);
    expect(stamps(list)).toEqual([["under_review", "Under review"]]);
    expect(list).toContain("The model proposes “hit”. Waiting for a person to confirm.");
    expect(list).toContain("<span>A wave since Nov 1</span><span>Due Nov 15</span>");
    expect(topics(band(html, "ledger"))).not.toContain("/topic/chip-export-rule-draft");
    expect(html.match(/href="\/topic\/chip-export-rule-draft"/g)).toHaveLength(1);
  });

  test("the read contract's list decides: past due inside the grace period stays in the ledger", async () => {
    const q = await busyWith((record) => ({ ...record, overdue: [] }));
    const html = await page(q);
    expect(topics(band(html, "ledger"))).toContain("/topic/chip-export-rule-draft");
    expect(stamps(band(html, "ledger"))).toContainEqual(["under_review", "Under review"]);
    expect(band(html, "overdue")).toContain(
      '<p class="Ledger-empty">Nothing is overdue. A verdict left unconfirmed past its due date and the grace period is listed here, in the open.</p>',
    );
  });

  test("overdue with no verdict proposed says so; no overdue row is folded", async () => {
    const q = await busyWith((record) => ({
      ...record,
      overdue: record.ledger
        .slice(0, 8)
        .map((r) => ({ ...r, prediction: { ...r.prediction, verdicts: [] } })),
      marks: record.marks.map((m) => ({ ...m, mark: "under_review" })),
    }));
    const list = band(await page(q), "overdue");
    expect(rows(list)).toHaveLength(8);
    expect(list).not.toContain("<details");
    expect(list.match(/No verdict proposed yet\./g)).toHaveLength(8);
  });

  test("with every wave overdue, the ledger has a sentence", async () => {
    const q = await busyWith((record) => ({ ...record, overdue: record.ledger }));
    expect(band(await page(q), "ledger")).toContain(
      '<p class="Ledger-empty">No test is listed here right now.</p>',
    );
  });
});

describe("by summary writer, issue 131", () => {
  test("each writer with its name, its summaries and its own rate (board 07)", async () => {
    const list = band(await page(createFixtureReadQueries("busy")), "writers");
    expect(list).toContain("<strong>free-primary</strong>, 24 summaries, 50% held up</p><svg");
    expect(list).toContain("<strong>paid-fallback</strong>, 4 summaries, 50% held up</p><svg");
  });

  test("a writer with no rate beside one with a rate: no percentage, no bar", async () => {
    const q = await busyWith((record) => ({
      ...record,
      byWriter: [
        { writer: "a", summaries: 1, rate: null },
        { writer: "b", summaries: 0, rate: 0 },
      ],
    }));
    const list = band(await page(q), "writers");
    expect(list).toContain("<strong>a</strong>, 1 summary, no hit rate yet</p></li>");
    expect(list).toContain("<strong>b</strong>, 0 summaries, 0% held up</p><svg");
  });
});

test("in Chinese and Japanese: the page's text, the wave's name, the test as it was written", async () => {
  const q = createFixtureReadQueries("busy");
  const zh = await page(q, "/zh-hans/record");
  expect(band(zh, "ledger")).toContain("显示全部 22 个浪");
  expect(band(zh, "ledger")).toContain("<span>11月12日成浪</span><span>还没到期</span>");
  expect(band(zh, "ledger")).toContain(
    '<a class="Ledger-topic" href="/zh-hans/topic/airline-bans-booking-agents" lang="zh">禁止智能体订票</a>',
  );
  expect(band(zh, "ledger")).toContain(
    '<p class="Ledger-criterion" lang="en">Another US airline or booking platform announces the same rule.</p>',
  );
  expect(band(zh, "overdue")).toContain("模型提议“命中”，等待人工确认。");
  expect(band(zh, "writers")).toContain("<strong>free-primary</strong>，24 条摘要，命中率 50%");
  const ja = await page(q, "/ja/record");
  expect(band(ja, "ledger")).toContain("<span>11月12日から波</span><span>期限前</span>");
  expect(band(ja, "overdue")).toContain("モデルは「的中」を提案しています。");
  expect(band(ja, "writers")).toContain("<strong>free-primary</strong>、要約 24 件、的中率 50%");
});

test("a site in Chinese or Japanese reads its own first: a reason in the page's language when there is one", async () => {
  const q = await busyWith((record) => ({
    ...record,
    ledger: record.ledger.map((row) => ({
      ...row,
      prediction: {
        ...row.prediction,
        verdicts: row.prediction.verdicts.map((v) => ({
          ...v,
          reason: [...v.reason, { lang: "ja" as const, text: "新しい時期だけが確認された。" }],
        })),
      },
    })),
  }));
  const html = band(await page(q, "/ja/record"), "ledger");
  expect(html).toContain('<p class="Ledger-evidence" lang="ja">新しい時期だけが確認された。</p>');
});

test("a row the contract has no mark for shows its confirmed verdict, else its due date", async () => {
  const q = await busyWith((record) => ({ ...record, marks: [] }));
  const html = band(await page(q), "ledger");
  expect(stamps(html).slice(0, 3)).toEqual([
    ["partial", "Partial"],
    ["miss", "Miss"],
    ["partial", "Partial, revised"],
  ]);
  expect(stamps(html)).toContainEqual(["due", "Due Nov 19"]);
});
