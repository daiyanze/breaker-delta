import { describe, expect, test } from "bun:test";
import type { DeskEditor } from "@bd/ports";
import { createDeskActions } from "../src/core/desk.ts";
import { migratedDatabase, NOW } from "./helpers.ts";

const editor: DeskEditor = { id: "a@example.org", method: "access" };
const other: DeskEditor = { id: "b@example.org", method: "access" };
const PROPOSED = "vproposed";

/** One topic with a due test, and the verdict the review step proposed for it. */
function setup() {
  const { sqlite, db } = migratedDatabase();
  sqlite.run(
    `INSERT INTO topics (id, slug, name, state, created_at, formed_at)
     VALUES ('t1', 'chip-ban', 'Chip ban', 'flat', ?1, ?1)`,
    [NOW - 20 * 86_400_000],
  );
  sqlite.run(
    `INSERT INTO predictions (id, topic_id, summary_id, lang, criterion, hash, registered_at, due_at)
     VALUES ('p1', 't1', 's1', 'en', 'It keeps rising for a week.', 'h', ?1, ?2)`,
    [NOW - 20 * 86_400_000, NOW - 6 * 86_400_000],
  );
  sqlite.run(
    `INSERT INTO verdicts (id, prediction_id, outcome, status, lang, reason, evidence_ids, writer, decided_at)
     VALUES (?1, 'p1', 'hit', 'proposed', 'en', 'Three reports agree.', '["ev1"]', 'fake', ?2)`,
    [PROPOSED, NOW - 86_400_000],
  );
  let now = NOW;
  const desk = createDeskActions(db, { now: () => now });
  const all = <T>(q: string) => sqlite.query(q).all() as T[];
  const verdicts = () =>
    all<Record<string, unknown>>("SELECT * FROM verdicts ORDER BY decided_at, rowid");
  const audit = () =>
    all<{ editor: string; action: string; detail: string }>(
      "SELECT editor, action, detail FROM desk_audit ORDER BY id",
    );
  const events = () =>
    all<{ type: string; topic_id: string; verdict_id: string }>(
      "SELECT type, topic_id, verdict_id FROM events ORDER BY id",
    );
  return { desk, verdicts, audit, events, advance: (ms: number) => (now += ms), at: () => now };
}

describe("desk verdicts (#80)", () => {
  test("the tab lists a proposed verdict as waiting, with its test and evidence", async () => {
    const { desk } = setup();
    const view = await desk.verdicts();
    expect(view.confirmed).toEqual([]);
    expect(view.waiting.map((t) => [t.predictionId, t.slug, t.criterion.text])).toEqual([
      ["p1", "chip-ban", "It keeps rising for a week."],
    ]);
    expect(view.waiting[0]?.verdicts.map((v) => [v.id, v.status, v.outcome])).toEqual([
      [PROPOSED, "proposed", "hit"],
    ]);
  });

  test("confirming adds a confirmed row as proposed, audited with an event; the proposal stays", async () => {
    const { desk, verdicts, audit, events, at } = setup();
    const before = verdicts();
    const result = await desk.ruleVerdict(editor, { kind: "confirm", verdictId: PROPOSED });
    expect(result.kind).toBe("ok");
    const rows = verdicts();
    expect(rows[0]).toEqual(before[0] as Record<string, unknown>);
    expect(rows.slice(1)).toEqual([
      {
        id: result.kind === "ok" ? result.verdictId : "",
        prediction_id: "p1",
        outcome: "hit",
        status: "confirmed",
        lang: "en",
        reason: "Three reports agree.",
        evidence_ids: '["ev1"]',
        revises: null,
        writer: "fake",
        editor: editor.id,
        decided_at: at(),
      },
    ]);
    expect(audit().map((r) => [r.editor, r.action])).toEqual([[editor.id, "verdict_confirm"]]);
    expect(events()).toEqual([
      {
        type: "verdict",
        topic_id: "t1",
        verdict_id: result.kind === "ok" ? result.verdictId : "",
      },
    ]);
    const view = await desk.verdicts();
    expect(view.waiting).toEqual([]);
    expect(view.confirmed.map((t) => t.predictionId)).toEqual(["p1"]);
  });

  test("overruling needs a reason and stores the editor's outcome, not as a revision", async () => {
    const { desk, verdicts, audit } = setup();
    const rule = { kind: "rule" as const, verdictId: PROPOSED, outcome: "miss", lang: "en" };
    expect(await desk.ruleVerdict(editor, { ...rule, reason: "  " })).toEqual({
      kind: "no-reason",
    });
    expect(await desk.ruleVerdict(editor, { ...rule, outcome: "maybe", reason: "x" })).toEqual({
      kind: "invalid",
    });
    expect(verdicts()).toHaveLength(1);
    expect(audit()).toEqual([]);
    const result = await desk.ruleVerdict(editor, { ...rule, reason: "It fell on day 3." });
    expect(result.kind).toBe("ok");
    const added = verdicts()[1];
    expect(added).toMatchObject({
      outcome: "miss",
      status: "confirmed",
      reason: "It fell on day 3.",
      evidence_ids: "[]",
      revises: null,
      writer: null,
      editor: editor.id,
    });
    expect(audit().map((r) => r.action)).toEqual(["verdict_overrule"]);
  });

  test("a confirmed verdict is revised by a new row naming it; no row is edited", async () => {
    const { desk, verdicts, advance } = setup();
    const first = await desk.ruleVerdict(editor, { kind: "confirm", verdictId: PROPOSED });
    if (first.kind !== "ok") throw new Error("not confirmed");
    const before = verdicts();
    advance(60_000);
    const rule = { kind: "rule" as const, verdictId: first.verdictId, outcome: "miss", lang: "en" };
    expect(await desk.ruleVerdict(other, { ...rule, reason: "" })).toEqual({ kind: "no-reason" });
    expect(await desk.ruleVerdict(other, { kind: "confirm", verdictId: first.verdictId })).toEqual({
      kind: "stale",
    });
    const revised = await desk.ruleVerdict(other, { ...rule, reason: "A later report." });
    if (revised.kind !== "ok") throw new Error("not revised");
    const rows = verdicts();
    expect(rows.slice(0, before.length)).toEqual(before);
    expect(rows.slice(before.length)).toHaveLength(1);
    expect(rows.at(-1)).toMatchObject({
      id: revised.verdictId,
      outcome: "miss",
      status: "confirmed",
      revises: first.verdictId,
      editor: other.id,
    });
    // Only the last confirmed verdict can be revised: the earlier one is stale now.
    expect(await desk.ruleVerdict(editor, { ...rule, reason: "Again." })).toEqual({
      kind: "stale",
    });
    expect(
      await desk.ruleVerdict(editor, { ...rule, verdictId: revised.verdictId, reason: "Again." }),
    ).toMatchObject({ kind: "ok" });
  });

  test("two rulings on one proposal store one: the later hears stale and writes nothing", async () => {
    const { desk, verdicts, audit, events } = setup();
    const [a, b] = await Promise.all([
      desk.ruleVerdict(editor, { kind: "confirm", verdictId: PROPOSED }),
      desk.ruleVerdict(other, {
        kind: "rule",
        verdictId: PROPOSED,
        outcome: "miss",
        reason: "No.",
        lang: "en",
      }),
    ]);
    expect([a.kind, b.kind].sort()).toEqual(["ok", "stale"]);
    expect(verdicts().filter((v) => v.status === "confirmed")).toHaveLength(1);
    expect(audit()).toHaveLength(1);
    expect(events()).toHaveLength(1);
  });

  test("a verdict that is not there is unknown", async () => {
    const { desk, verdicts } = setup();
    expect(await desk.ruleVerdict(editor, { kind: "confirm", verdictId: "vnope" })).toEqual({
      kind: "unknown",
    });
    expect(verdicts()).toHaveLength(1);
  });
});
