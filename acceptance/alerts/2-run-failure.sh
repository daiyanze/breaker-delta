#!/bin/sh
# Condition: a workflow failure (a run that ends failed) triggers one alert.
# Self-contained: the TypeScript below goes to Bun on stdin; imports are relative to the repository root.
exec bun run - <<'TS'
/**
 * Where an alert is read back: the run report the owner's tools already read,
 * `GET /__report` behind REPORT_TOKEN (apps/pipeline/src/core/app.ts). Its
 * JSON must carry `alerts`, an array with one object per open alert. How an
 * alert then reaches the owner (mail, an issue) is not seen here.
 *
 * The real pipeline (`createPipeline`) and its step runner over an in-memory
 * database with every migration applied and a clock the check moves. The
 * run's steps are the check's own, so no network is used.
 *
 * 1. Run 1: its step fails once, then succeeds on the retry, so the run is
 *    done. The report has no alert: a retried step is not a failure.
 * 2. Run 2, one interval later: its step fails on every attempt, so the run
 *    ends failed. The report has exactly one alert, and it names the failed
 *    run's slot. Reading it again still shows one.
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
let mode: "flaky" | "broken" = "flaky";
let calls = 0;
const pipeline = createPipeline(
  { db, blobs, clock: { now: () => now } },
  pipelineConfig({ REPORT_TOKEN: TOKEN }),
  [
    {
      name: "work",
      run: async () => {
        calls++;
        if (mode === "broken" || calls === 1) throw new Error("deliberate failure");
        return { ok: true };
      },
    },
  ],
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

const first = await pipeline.tick();
if (first.status !== "done") fail(`setup: run 1 should finish after a retry: ${JSON.stringify(first)}`);
const calm = await alerts("after a run whose step succeeded on retry");
if (calm.length !== 0) {
  fail(`a run that finished after a retry should give no alert, got ${JSON.stringify(calm)}`);
}

now = NOW + interval;
mode = "broken";
const second = await pipeline.tick();
if (second.status !== "failed") fail(`setup: run 2 should end failed: ${JSON.stringify(second)}`);
const raised = await alerts("after a failed run");
if (raised.length !== 1) {
  fail(`one failed run should give exactly one alert, got ${raised.length}: ${JSON.stringify(raised)}`);
}
const alert = raised[0];
if (typeof alert !== "object" || alert === null) fail(`the alert is not an object: ${JSON.stringify(alert)}`);
if (!JSON.stringify(alert).includes(second.slot)) {
  fail(`the alert does not name the failed run's slot ${second.slot}: ${JSON.stringify(alert)}`);
}
const again = await alerts("on a second read");
if (again.length !== 1) fail(`a second read of the report should still show one alert, got ${again.length}`);

console.log(
  `PASS: a failed run (slot ${second.slot}) gives exactly one alert naming it in /__report; a run that recovered on retry gives none`,
);
TS
