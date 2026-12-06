#!/bin/sh
# Condition: no run for more than two intervals triggers one alert.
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
 * that does nothing, so no network is used. The interval is the
 * `runIntervalMinutes` default from the settings schema.
 *
 * 1. One run finishes at 05:07 UTC.
 * 2. 1.5 intervals later, no run since: the report has no alert.
 * 3. 3.5 intervals later, still no run: the report has exactly one alert,
 *    and reading it again still shows one.
 */
import { createPipeline, pipelineConfig } from "./apps/pipeline/src/core/app.ts";
import { memoryBlobs, migratedDatabase, NOW } from "./apps/pipeline/test/helpers.ts";
import { SettingsSchema } from "./packages/contracts/src/index.ts";

function fail(msg: string): never {
  console.log(`FAIL: ${msg}`);
  process.exit(1);
}

const TOKEN = "acceptance-report-token";
const interval = SettingsSchema.parse({}).runIntervalMinutes * 60_000;
const { db } = migratedDatabase();
const { blobs } = memoryBlobs();
let now = NOW;
const pipeline = createPipeline(
  { db, blobs, clock: { now: () => now } },
  pipelineConfig({ REPORT_TOKEN: TOKEN }),
  [{ name: "noop", run: async () => ({ ok: true }) }],
);

async function alerts(when: string): Promise<unknown[]> {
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

const run = await pipeline.tick();
if (run.status !== "done") fail(`setup: the first run did not finish: ${JSON.stringify(run)}`);

now = NOW + 1.5 * interval;
const early = await alerts("1.5 intervals after the last run");
if (early.length !== 0) {
  fail(`1.5 intervals after the last run there should be no alert, got ${JSON.stringify(early)}`);
}

now = NOW + 3.5 * interval;
const late = await alerts("3.5 intervals after the last run");
if (late.length !== 1) {
  fail(`3.5 intervals with no run should give exactly one alert, got ${late.length}: ${JSON.stringify(late)}`);
}
if (typeof late[0] !== "object" || late[0] === null) fail(`the alert is not an object: ${JSON.stringify(late[0])}`);
const again = await alerts("on a second read");
if (again.length !== 1) fail(`a second read of the report should still show one alert, got ${again.length}`);

console.log(
  "PASS: no run for 3.5 intervals gives exactly one alert in /__report (none at 1.5 intervals, still one on a second read)",
);
TS
