#!/bin/sh
# Condition: a verdict waiting more than three days triggers one alert.
# Self-contained: the TypeScript below goes to Bun on stdin; imports are relative to the repository root.
exec bun run - <<'TS'
/**
 * Where an alert is read back: the run report the owner's tools already read,
 * `GET /__report` behind REPORT_TOKEN (apps/pipeline/src/core/app.ts). Its
 * JSON must carry `alerts`, an array with one object per open alert. How an
 * alert then reaches the owner (mail, an issue) is not seen here.
 *
 * The real pipeline (`createPipeline`) over an in-memory database with every
 * migration applied and a clock the check moves. The run's steps are one step
 * that does nothing, so no network is used; a run is made at each reading so
 * no "no run" alert can be what is counted.
 *
 * A waiting verdict is one the review step proposed (`verdicts.status =
 * 'proposed'`) that the desk has not ruled on, as the desk's Verdicts tab
 * lists it (apps/pipeline/test/desk-verdicts.test.ts seeds the same rows).
 *
 * - Topic "chip-ban": its verdict is proposed at 05:07 UTC on Nov 19.
 * - Topic "old-news": its verdict was proposed 6 days earlier and confirmed
 *   on the desk a day after that, so it is not waiting.
 *
 * 1. Two days after the proposal: the report has no alert.
 * 2. Four days after the proposal, still not ruled on: exactly one alert,
 *   naming the waiting verdict (its id, its prediction's id or its topic's
 *   slug). Reading it again still shows one.
 */
import { createPipeline, pipelineConfig } from "./apps/pipeline/src/core/app.ts";
import { memoryBlobs, migratedDatabase, NOW } from "./apps/pipeline/test/helpers.ts";

function fail(msg: string): never {
  console.log(`FAIL: ${msg}`);
  process.exit(1);
}

const DAY = 86_400_000;
const TOKEN = "acceptance-report-token";
const { sqlite, db } = migratedDatabase();
const { blobs } = memoryBlobs();

sqlite.run(
  `INSERT INTO topics (id, slug, name, state, created_at, formed_at) VALUES
     ('t1', 'chip-ban', 'Chip ban', 'flat', ?1, ?1),
     ('t2', 'old-news', 'Old news', 'flat', ?1, ?1)`,
  [NOW - 30 * DAY],
);
sqlite.run(
  `INSERT INTO predictions (id, topic_id, summary_id, lang, criterion, hash, registered_at, due_at) VALUES
     ('p1', 't1', 's1', 'en', 'It keeps rising for a week.', 'h1', ?1, ?2),
     ('p2', 't2', 's2', 'en', 'It fades within a week.', 'h2', ?1, ?3)`,
  [NOW - 30 * DAY, NOW - DAY, NOW - 7 * DAY],
);
sqlite.run(
  `INSERT INTO verdicts (id, prediction_id, outcome, status, lang, reason, evidence_ids, writer, editor, revises, decided_at) VALUES
     ('vwaiting', 'p1', 'hit', 'proposed', 'en', 'Three reports agree.', '["ev1"]', 'fake', NULL, NULL, ?1),
     ('vold', 'p2', 'miss', 'proposed', 'en', 'It did not fade.', '["ev2"]', 'fake', NULL, NULL, ?2),
     ('vold-ok', 'p2', 'miss', 'confirmed', 'en', 'It did not fade.', '["ev2"]', 'fake', 'a@example.org', NULL, ?3)`,
  [NOW, NOW - 6 * DAY, NOW - 5 * DAY],
);

let now = NOW;
const pipeline = createPipeline(
  { db, blobs, clock: { now: () => now } },
  pipelineConfig({ REPORT_TOKEN: TOKEN }),
  [{ name: "noop", run: async () => ({ ok: true }) }],
);

async function alertsAt(at: number, when: string): Promise<unknown[]> {
  now = at;
  const run = await pipeline.tick();
  if (run.status !== "done") fail(`setup: the run ${when} did not finish: ${JSON.stringify(run)}`);
  const res = await pipeline.fetch(
    new Request("http://pipeline.test/__report", {
      headers: { authorization: `Bearer ${TOKEN}` },
    }),
  );
  if (res.status !== 200) fail(`setup: /__report answered ${res.status} ${when}`);
  const body = (await res.json()) as Record<string, unknown>;
  if (!("alerts" in body)) fail(`the run report has no alerts list ${when}`);
  if (!Array.isArray(body.alerts)) fail(`the report's alerts is not a list ${when}`);
  return body.alerts;
}

const early = await alertsAt(NOW + 2 * DAY, "two days after the proposal");
if (early.length !== 0) {
  fail(`a verdict waiting two days (and one confirmed) should give no alert, got ${JSON.stringify(early)}`);
}

const late = await alertsAt(NOW + 4 * DAY, "four days after the proposal");
if (late.length !== 1) {
  fail(`a verdict waiting four days should give exactly one alert, got ${late.length}: ${JSON.stringify(late)}`);
}
const alert = late[0];
if (typeof alert !== "object" || alert === null) fail(`the alert is not an object: ${JSON.stringify(alert)}`);
const text = JSON.stringify(alert);
if (!["vwaiting", "p1", "chip-ban"].some((id) => text.includes(id))) {
  fail(`the alert does not name the waiting verdict (vwaiting, p1 or chip-ban): ${text}`);
}
if (["vold", "p2", "old-news"].some((id) => text.includes(`"${id}"`))) {
  fail(`the alert names the verdict the desk already confirmed: ${text}`);
}
const res = await pipeline.fetch(
  new Request("http://pipeline.test/__report", { headers: { authorization: `Bearer ${TOKEN}` } }),
);
const again = ((await res.json()) as { alerts: unknown[] }).alerts;
if (!Array.isArray(again) || again.length !== 1) {
  fail(`a second read of the report should still show one alert, got ${JSON.stringify(again)}`);
}

console.log(
  "PASS: a verdict waiting four days gives exactly one alert naming it in /__report; none at two days, none for a confirmed verdict",
);
TS
