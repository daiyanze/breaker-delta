/**
 * Alerts (#84): each of the three conditions gives one entry while it holds,
 * and none before its threshold or after it clears.
 */
import { describe, expect, test } from "bun:test";
import { SettingsSchema } from "@bd/contracts";
import { drizzleOver } from "@bd/db";
import { alerts } from "../src/core/alerts.ts";
import { migratedDatabase, NOW } from "./helpers.ts";

const S = SettingsSchema.parse({});
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function setup() {
  const { sqlite, db } = migratedDatabase();
  const run = (slot: string, status: string, startedAt: number) =>
    sqlite.run("INSERT INTO runs (slot, status, started_at, finished_at) VALUES (?1, ?2, ?3, ?4)", [
      slot,
      status,
      startedAt,
      status === "running" ? null : startedAt + 1000,
    ]);
  return { sqlite, d: drizzleOver(db), run };
}

describe("alerts", () => {
  test("a new install with no run has no alert", async () => {
    const { d } = setup();
    expect(await alerts(d, NOW, S)).toEqual([]);
  });

  test("no-run: only after more than alertMissedRuns intervals", async () => {
    const { d, run } = setup();
    run("20261119T0500", "done", NOW);
    expect(await alerts(d, NOW + 2 * HOUR, S)).toEqual([]);
    expect(await alerts(d, NOW + 2 * HOUR + 1, S)).toEqual([
      {
        kind: "no-run",
        lastSlot: "20261119T0500",
        lastStartedAt: NOW,
        since: NOW + 2 * HOUR,
      },
    ]);
    // The setting moves the threshold.
    expect(await alerts(d, NOW + 3 * HOUR, { ...S, alertMissedRuns: 4 })).toEqual([]);
  });

  test("run-failed: one per failed run since the last done run, with the failed step", async () => {
    const { sqlite, d, run } = setup();
    run("20261119T0100", "failed", NOW - 4 * HOUR);
    run("20261119T0200", "done", NOW - 3 * HOUR);
    run("20261119T0300", "failed", NOW - 2 * HOUR);
    run("20261119T0400", "failed", NOW - HOUR);
    sqlite.run(
      "INSERT INTO run_steps (slot, step, status, attempts, error, finished_at) VALUES ('20261119T0400', 'scan', 'failed', 3, 'Error: x', ?1)",
      [NOW - HOUR],
    );
    const got = await alerts(d, NOW, S);
    expect(got.map((a) => (a.kind === "run-failed" ? [a.slot, a.step] : a.kind))).toEqual([
      ["20261119T0300", null],
      ["20261119T0400", "scan"],
    ]);
    // The error text is never in an alert.
    expect(JSON.stringify(got)).not.toContain("Error");
    run("20261119T0500", "done", NOW);
    expect(await alerts(d, NOW, S)).toEqual([]);
  });

  test("run-failed: a run that ends failed after an overlapping run finished done", async () => {
    const { sqlite, d } = setup();
    // Started first, finished last: still a failure the owner must hear about.
    sqlite.run(
      "INSERT INTO runs (slot, status, started_at, finished_at) VALUES ('20261119T0400', 'failed', ?1, ?2), ('20261119T0500', 'done', ?3, ?4)",
      [NOW - HOUR, NOW + 10 * 60_000, NOW, NOW + 60_000],
    );
    const got = await alerts(d, NOW + HOUR, S);
    expect(got.map((a) => a.kind === "run-failed" && a.slot)).toEqual(["20261119T0400"]);
  });

  test("verdict-waiting: proposed with no later verdict, past alertVerdictWaitDays", async () => {
    const { sqlite, d, run } = setup();
    run("20261119T0500", "done", NOW + 4 * DAY);
    const verdict = (id: string, prediction: string, status: string, at: number) =>
      sqlite.run(
        "INSERT INTO verdicts (id, prediction_id, outcome, status, lang, reason, decided_at) VALUES (?1, ?2, 'hit', ?3, 'en', 'r', ?4)",
        [id, prediction, status, at],
      );
    verdict("v1", "p1", "proposed", NOW);
    verdict("v2", "p2", "proposed", NOW - DAY);
    verdict("v2b", "p2", "confirmed", NOW);
    expect(await alerts(d, NOW + 3 * DAY, S)).toEqual([]);
    expect(await alerts(d, NOW + 3 * DAY + 1, S)).toEqual([
      { kind: "verdict-waiting", verdictId: "v1", predictionId: "p1", since: NOW + 3 * DAY },
    ]);
  });
});
