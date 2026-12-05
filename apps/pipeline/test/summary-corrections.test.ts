import { describe, expect, test } from "bun:test";
import type { DeskEditor, PurgeRequest, SiteCache } from "@bd/ports";
import { createDeskActions } from "../src/core/desk.ts";
import { migratedDatabase, NOW } from "./helpers.ts";

const editor: DeskEditor = { id: "a@example.org", method: "access" };
const other: DeskEditor = { id: "b@example.org", method: "access" };

/** One wave with two published versions, a discarded attempt and its prediction. */
function setup(site?: SiteCache) {
  const { sqlite, db } = migratedDatabase();
  sqlite.run(
    `INSERT INTO topics (id, slug, name, state, created_at, formed_at)
     VALUES ('t1', 'chip-ban', 'Chip ban', 'up', ?1, ?1)`,
    [NOW - 86_400_000],
  );
  sqlite.run(
    `INSERT INTO topics (id, slug, name, state, created_at) VALUES ('t2', 'other', 'Other', 'echo', ?1)`,
    [NOW],
  );
  const add = sqlite.query(
    `INSERT INTO summaries (id, topic_id, version, status, reason, writer, slot, created_at)
     VALUES (?1, 't1', ?2, ?3, 'formed', 'fake', '20261204T0500', ?4)`,
  );
  add.run("s1", 1, "published", NOW - 3_600_000);
  add.run("s2", 2, "published", NOW - 1_800_000);
  add.run("sx", null, "discarded", NOW - 900_000);
  sqlite.run(
    `INSERT INTO predictions (id, topic_id, summary_id, lang, criterion, hash, registered_at, due_at)
     VALUES ('p1', 't1', 's1', 'en', 'It keeps rising for a week.', 'h', ?1, ?2)`,
    [NOW - 3_600_000, NOW + 6 * 86_400_000],
  );
  let now = NOW;
  const desk = createDeskActions(db, { now: () => now }, site);
  const all = <T>(q: string) => sqlite.query(q).all() as T[];
  return {
    desk,
    all,
    corrections: () =>
      all<{ id: string; summary_id: string; kind: string; editor: string; at: number }>(
        "SELECT id, summary_id, kind, editor, at FROM corrections ORDER BY at, id",
      ),
    texts: () =>
      all<{ correction_id: string; lang: string; text: string }>(
        "SELECT correction_id, lang, text FROM correction_texts ORDER BY lang",
      ),
    events: () =>
      all<{ type: string; topic_id: string; summary_id: string; correction_id: string }>(
        "SELECT type, topic_id, summary_id, correction_id FROM events ORDER BY id",
      ),
    audit: () =>
      all<{ editor: string; action: string; detail: string }>(
        "SELECT editor, action, detail FROM desk_audit ORDER BY id",
      ),
    summaries: () => all<Record<string, unknown>>("SELECT * FROM summaries ORDER BY id"),
    predictions: () => all<Record<string, unknown>>("SELECT * FROM predictions"),
    advance: (ms: number) => (now += ms),
    at: () => now,
  };
}

function recordingSite() {
  const purges: PurgeRequest[] = [];
  const site: SiteCache = {
    purge: async (request) => {
      purges.push(request);
      return { purged: 1 };
    },
  };
  return { site, purges };
}

describe("withdraw and correct a summary (#78)", () => {
  test("a withdrawal adds a row, its note, a withdrawn event and an audit row, then purges the topic", async () => {
    const { site, purges } = recordingSite();
    const s = setup(site);
    const summariesBefore = s.summaries();
    const predictionsBefore = s.predictions();
    const result = await s.desk.withdrawSummary(editor, {
      summaryId: "s2",
      topicId: "t1",
      texts: [{ lang: "en", text: "  The claim could not be confirmed.  " }],
    });
    expect(result.kind).toBe("ok");
    const id = result.kind === "ok" ? result.correctionId : "";
    expect(result).toEqual({ kind: "ok", correctionId: id, purged: true });
    expect(s.corrections()).toEqual([
      { id, summary_id: "s2", kind: "withdrawal", editor: editor.id, at: s.at() },
    ]);
    expect(s.texts()).toEqual([
      { correction_id: id, lang: "en", text: "The claim could not be confirmed." },
    ]);
    expect(s.events()).toEqual([
      { type: "withdrawn", topic_id: "t1", summary_id: "s2", correction_id: id },
    ]);
    expect(s.audit().map((r) => [r.editor, r.action, JSON.parse(r.detail)])).toEqual([
      [
        editor.id,
        "summary_withdraw",
        { correctionId: id, summaryId: "s2", topicId: "t1", langs: ["en"] },
      ],
    ]);
    expect(purges.map((p) => p.topicIds)).toEqual([["t1"]]);
    // Append-only: no summary and no prediction changed (invariants 4 and 5, ADR 0006).
    expect(s.summaries()).toEqual(summariesBefore);
    expect(s.predictions()).toEqual(predictionsBefore);
  });

  test("any published version can be withdrawn, an earlier one too; a withdrawal may have no note", async () => {
    const s = setup();
    const result = await s.desk.withdrawSummary(editor, { summaryId: "s1" });
    expect(result.kind).toBe("ok");
    expect(s.corrections().map((c) => [c.summary_id, c.kind])).toEqual([["s1", "withdrawal"]]);
    expect(s.texts()).toEqual([]);
    expect(s.predictions()).toHaveLength(1);
  });

  test("a version is withdrawn once; a second withdrawal, by anyone, writes nothing", async () => {
    const s = setup();
    expect((await s.desk.withdrawSummary(editor, { summaryId: "s2" })).kind).toBe("ok");
    s.advance(1000);
    expect(await s.desk.withdrawSummary(other, { summaryId: "s2" })).toEqual({
      kind: "withdrawn",
    });
    expect(s.corrections()).toHaveLength(1);
    expect(s.events()).toHaveLength(1);
    expect(s.audit()).toHaveLength(1);
  });

  test("two withdrawals sent at once add one row", async () => {
    const s = setup();
    const results = await Promise.all([
      s.desk.withdrawSummary(editor, { summaryId: "s2" }),
      s.desk.withdrawSummary(other, { summaryId: "s2" }),
    ]);
    expect(results.map((r) => r.kind).sort()).toEqual(["ok", "withdrawn"]);
    expect(s.corrections()).toHaveLength(1);
    expect(s.events()).toHaveLength(1);
    expect(s.audit()).toHaveLength(1);
  });

  test("a correction adds a note per language and a corrected event; corrections may repeat", async () => {
    const { site, purges } = recordingSite();
    const s = setup(site);
    const first = await s.desk.correctSummary(editor, {
      summaryId: "s1",
      texts: [
        { lang: "en", text: "The date was wrong." },
        { lang: "ja", text: "日付が誤っていました。" },
      ],
    });
    s.advance(1000);
    const second = await s.desk.correctSummary(editor, {
      summaryId: "s1",
      texts: [{ lang: "en", text: "The number was wrong too." }],
    });
    expect([first.kind, second.kind]).toEqual(["ok", "ok"]);
    expect(s.corrections().map((c) => [c.summary_id, c.kind])).toEqual([
      ["s1", "correction"],
      ["s1", "correction"],
    ]);
    expect(s.texts()).toHaveLength(3);
    expect(s.events().map((e) => [e.type, e.summary_id])).toEqual([
      ["corrected", "s1"],
      ["corrected", "s1"],
    ]);
    expect(s.audit().map((r) => r.action)).toEqual(["summary_correct", "summary_correct"]);
    expect(purges).toHaveLength(2);
  });

  test("the same editor twice in one millisecond: both corrections are written, the second withdrawal is refused", async () => {
    const s = setup();
    const first = await s.desk.correctSummary(editor, {
      summaryId: "s1",
      texts: [{ lang: "en", text: "The date was wrong." }],
    });
    const second = await s.desk.correctSummary(editor, {
      summaryId: "s1",
      texts: [{ lang: "en", text: "The number was wrong too." }],
    });
    expect([first.kind, second.kind]).toEqual(["ok", "ok"]);
    expect(
      s
        .texts()
        .map((t) => t.text)
        .sort(),
    ).toEqual(["The date was wrong.", "The number was wrong too."]);
    expect(s.corrections()).toHaveLength(2);
    expect(s.events()).toHaveLength(2);
    expect(s.audit()).toHaveLength(2);

    expect((await s.desk.withdrawSummary(editor, { summaryId: "s2" })).kind).toBe("ok");
    expect(await s.desk.withdrawSummary(editor, { summaryId: "s2" })).toEqual({
      kind: "withdrawn",
    });
    expect(s.corrections().filter((c) => c.kind === "withdrawal")).toHaveLength(1);
    expect(s.audit()).toHaveLength(3);
  });

  test("a withdrawn version cannot be corrected", async () => {
    const s = setup();
    await s.desk.withdrawSummary(editor, { summaryId: "s2" });
    s.advance(1000);
    expect(
      await s.desk.correctSummary(editor, {
        summaryId: "s2",
        texts: [{ lang: "en", text: "Too late." }],
      }),
    ).toEqual({ kind: "withdrawn" });
    expect(s.corrections()).toHaveLength(1);
    expect(s.texts()).toEqual([]);
  });

  test("refusals write nothing", async () => {
    const s = setup();
    const refused = [
      await s.desk.withdrawSummary(editor, { summaryId: "nope" }),
      await s.desk.withdrawSummary(editor, { summaryId: "sx" }),
      await s.desk.withdrawSummary(editor, { summaryId: "s1", topicId: "t2" }),
      await s.desk.correctSummary(editor, { summaryId: "s1" }),
      await s.desk.correctSummary(editor, { summaryId: "s1", texts: [] }),
      await s.desk.correctSummary(editor, { summaryId: "s1", texts: [{ lang: "en", text: " " }] }),
      await s.desk.correctSummary(editor, { summaryId: "s1", texts: [{ lang: "fr", text: "x" }] }),
      await s.desk.correctSummary(editor, {
        summaryId: "s1",
        texts: [
          { lang: "en", text: "a" },
          { lang: "en", text: "b" },
        ],
      }),
    ];
    expect(refused.map((r) => r.kind)).toEqual([
      "unknown",
      "unknown",
      "unknown",
      "invalid",
      "invalid",
      "invalid",
      "invalid",
      "invalid",
    ]);
    expect(s.corrections()).toEqual([]);
    expect(s.texts()).toEqual([]);
    expect(s.events()).toEqual([]);
    expect(s.audit()).toEqual([]);
  });

  test("a purge that fails leaves the withdrawal saved and says so", async () => {
    const s = setup({
      purge: async () => {
        throw new Error("site unreachable");
      },
    });
    const result = await s.desk.withdrawSummary(editor, { summaryId: "s2" });
    expect(result).toMatchObject({ kind: "ok", purged: false });
    expect(s.corrections()).toHaveLength(1);
  });
});
