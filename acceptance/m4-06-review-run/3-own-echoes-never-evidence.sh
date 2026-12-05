#!/bin/sh
# Criterion: the system's own echoes are never used as evidence.
# Self-contained: the TypeScript below goes to Bun on stdin; imports are relative to the repository root.
exec bun run - <<'TS'
/**
 * Shared harness for the replacement M4-06 checks (3 and 4). It starts from
 * the locked `harness.ts` (not imported, not changed), with the source
 * groups in the shape the sources step now requires (`category` and
 * `description`, `ListedGroup` in apps/pipeline/src/sources/launch-groups.ts)
 * and with scenarios given as options. Besides the locked harness's
 * same-URL echoes, the news stub can repeat each echo the way Google News
 * lists it: under a `news.google.com/rss/articles/...` link, its title
 * ending in " - <outlet>", with `<source url>` naming the group's site.
 *
 * It drives the real pipeline: the
 * run's steps from `buildSteps` (apps/pipeline/src/core/steps.ts) on the step
 * runner (`createPipeline(...).tick()`), over an in-memory database with
 * every migration applied and in-memory blobs. Nothing touches the network
 * or the disk.
 *
 * Run 1 (2026-11-19): three test groups list one story, so it becomes a wave
 * and the commit step registers its prediction (due `reviewWindowDays`
 * later). Run 2, 15 days later: the prediction is due, so the review must
 * propose a verdict in that run.
 *
 * Every outbound request goes to one stub:
 * - `<group>.example.com/feed`: the story (the system's own echoes).
 * - `<group>.example.com/...`: a plain page for enrich.
 * - `wikimedia.org`: Wikipedia pageviews JSON (the M1-08 verification
 *   adapter's format), with views or empty, per scenario.
 * - any other host (a news search, whatever the review asks): an RSS 2.0
 *   feed, per scenario. Its items repeat the system's own echoes (same URL,
 *   same title), optionally again under Google News style links, and add
 *   `outside` outside articles.
 *
 * The model: assign and summarize are the deterministic fake from
 * `@bd/judge`. Any other call on any driver of the run's model (whatever the
 * review call is named) is recorded and answered as a model that says
 * "hit" and cites every id it was offered (each `id` of an object in an
 * array of the input), shaped as `VerdictResult` from `@bd/contracts`.
 */

import { createPipeline, pipelineConfig } from "./apps/pipeline/src/core/app.ts";
import { changeSettings } from "./apps/pipeline/src/core/settings.ts";
import { buildSteps } from "./apps/pipeline/src/core/steps.ts";
import { memoryBlobs, migratedDatabase, NOW } from "./apps/pipeline/test/helpers.ts";
import { drizzleOver } from "./packages/db/src/index.ts";
import { fakeDriver } from "./packages/judge/src/index.ts";

export interface Scenario {
  /** How many outside articles the news search lists (0 to 3). */
  outside: number;
  /** Also list each echo as Google News does: another URL, " - <outlet>" title. */
  googleEchoes: boolean;
  /** Whether Wikipedia pageviews has views for the window. */
  pageviews: boolean;
  /** A settings change made through `changeSettings` before the review run. */
  settings?: Record<string, unknown>;
}

const DAY = 86_400_000;
export const REVIEW_AT = NOW + 15 * DAY;

/** The tables before this work; a table the work adds is "new". */
export const BASELINE_TABLES = new Set([
  "correction_texts",
  "corrections",
  "echo_metrics",
  "echoes",
  "events",
  "model_calls",
  "predictions",
  "run_steps",
  "runs",
  "scan_results",
  "settings",
  "settings_history",
  "source_facts",
  "source_groups",
  "source_members",
  "source_texts",
  "sqlite_sequence",
  "summaries",
  "summary_evidence",
  "summary_texts",
  "topic_aliases",
  "topic_edits",
  "topics",
  "verdicts",
  "wave_points",
]);

const GROUP_IDS = ["alpha", "beta", "gamma", "delta"];
const LISTING = new Set(["alpha", "beta", "gamma"]);
export const TITLE = "Acme ships Rocket model for robots";
export const ECHO_URLS = [...LISTING].map((id) => `https://${id}.example.com/acme-rocket`);
/** The Google News style links under which the echoes come back. */
export const GOOGLE_ECHO_URLS = [...LISTING].map(
  (id) => `https://news.google.com/rss/articles/CBMi-echo-${id}?oc=5`,
);
export const OUTSIDE_URLS = [
  "https://news-one.test/2026/12/acme-rocket-robots-shipping",
  "https://news-two.test/tech/acme-rocket-in-factories",
  "https://news-three.test/a/acme-robots-rocket-review",
];

const GROUPS = GROUP_IDS.map((id) => ({
  id,
  name: id,
  tier: "first_hand",
  category: "press",
  description: {
    en: `Test group ${id}`,
    zh: `测试来源 ${id}`,
    ja: `テスト情報源 ${id}`,
  },
  countsAsOne: false,
  minIntervalMinutes: 0,
  probeUrl: `https://${id}.example.com/feed`,
}));
const ADAPTERS = Object.fromEntries(
  GROUP_IDS.map((id) => [
    id,
    {
      groupId: id,
      format: "json",
      urls: () => [`https://${id}.example.com/feed`],
      parse: (body: string) =>
        (JSON.parse(body) as { items: { url: string; title: string }[] }).items.map((i) => ({
          ...i,
          publishedAt: null,
          heat: null,
        })),
    },
  ]),
);

const rfc822 = (ms: number) => new Date(ms).toUTCString();

function rss(scenario: Scenario): string {
  const items = ECHO_URLS.map((url) => ({ url, title: TITLE, publisher: new URL(url).hostname }));
  if (scenario.googleEchoes) {
    for (const [i, url] of GOOGLE_ECHO_URLS.entries()) {
      const site = new URL(ECHO_URLS[i] ?? "").hostname;
      items.push({ url, title: `${TITLE} - ${site}`, publisher: site });
    }
  }
  for (const [i, url] of OUTSIDE_URLS.slice(0, scenario.outside).entries()) {
    items.push({
      url,
      title: `Report ${i + 1}: Acme Rocket robots now shipping to customers`,
      publisher: new URL(url).hostname,
    });
  }
  const body = items
    .map(
      (it, i) => `    <item>
      <title>${it.title}</title>
      <link>${it.url}</link>
      <guid isPermaLink="true">${it.url}</guid>
      <pubDate>${rfc822(REVIEW_AT - (i + 1) * DAY)}</pubDate>
      <description>${it.title}</description>
      <source url="https://${it.publisher}/">${it.publisher}</source>
    </item>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Search results</title>
    <link>https://search.test/</link>
    <description>results</description>
${body}
  </channel>
</rss>`;
}

function pageviews(url: URL, scenario: Scenario): string {
  if (!scenario.pageviews) return JSON.stringify({ items: [] });
  const parts = url.pathname.split("/");
  const article = decodeURIComponent(parts[parts.indexOf("user") + 1] ?? "Acme");
  const items = [];
  for (let d = 20; d >= 1; d--) {
    const day = new Date(REVIEW_AT - d * DAY).toISOString().slice(0, 10).replaceAll("-", "");
    items.push({
      project: "en.wikipedia",
      article,
      granularity: "daily",
      timestamp: `${day}00`,
      access: "all-access",
      agent: "user",
      views: 1000 + d * 37,
    });
  }
  return JSON.stringify({ items });
}

export interface ReviewCall {
  driverKey: string;
  method: string;
  args: unknown[];
}

/** Every `id` of an object inside an array, anywhere in `value`. */
function offeredIds(value: unknown, out: Set<string>, inArray = false): Set<string> {
  if (Array.isArray(value)) for (const v of value) offeredIds(v, out, true);
  else if (value !== null && typeof value === "object") {
    const rec = value as Record<string, unknown>;
    if (inArray && typeof rec.id === "string") out.add(rec.id);
    for (const v of Object.values(rec)) offeredIds(v, out, false);
  }
  return out;
}

function answer(args: unknown[]) {
  const ids = [...offeredIds(args, new Set())];
  return {
    value: { result: "hit", evidenceIds: ids, reason: "The prediction came true." },
    provider: "acceptance-model",
    model: "acceptance-model",
    promptVersion: null,
    repaired: false,
    calls: [],
  };
}

function recordingModel(calls: ReviewCall[]) {
  const fake = fakeDriver() as unknown as Record<string, (...a: unknown[]) => unknown>;
  const driver = (driverKey: string) =>
    new Proxy(function reviewDriver() {}, {
      get(_t, prop) {
        if (typeof prop !== "string" || prop === "then" || prop === "toJSON") return undefined;
        if (prop === "assign" || prop === "summarize") return fake[prop]?.bind(fake);
        return async (...args: unknown[]) => {
          calls.push({ driverKey, method: prop, args });
          return answer(args);
        };
      },
      async apply(_t, _this, args: unknown[]) {
        calls.push({ driverKey, method: "(call)", args });
        return answer(args);
      },
    });
  return new Proxy({} as Record<string, unknown>, {
    get(_t, prop) {
      if (typeof prop !== "string" || prop === "then" || prop === "toJSON") return undefined;
      return driver(prop);
    },
    has: () => true,
  });
}

export function fail(message: string): never {
  console.log(`FAIL: ${message}`);
  process.exit(1);
}

export function setupError(message: string): never {
  console.log(`SETUP ERROR: ${message}`);
  process.exit(2);
}

export async function runReview(scenario: Scenario) {
  const { db, sqlite } = migratedDatabase();
  const { blobs } = memoryBlobs();
  const calls: ReviewCall[] = [];
  const fetchStub = (async (input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const m = /^([a-z]+)\.example\.com$/.exec(url.hostname);
    if (m && GROUP_IDS.includes(m[1] ?? "")) {
      const id = m[1] ?? "";
      if (url.pathname === "/feed") {
        const items = LISTING.has(id)
          ? [{ url: `https://${id}.example.com/acme-rocket`, title: TITLE }]
          : [];
        return Response.json({ items });
      }
      return new Response(`<html><body><h1>${TITLE}</h1><p>Acme shipped it.</p></body></html>`, {
        headers: { "content-type": "text/html" },
      });
    }
    if (url.hostname === "wikimedia.org" || url.hostname.endsWith(".wikimedia.org")) {
      return new Response(pageviews(url, scenario), {
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(rss(scenario), { headers: { "content-type": "application/rss+xml" } });
  }) as unknown as typeof fetch;

  // biome-ignore lint/suspicious/noExplicitAny: the model is a recording proxy
  const model = recordingModel(calls) as any;
  const steps = buildSteps({
    blobs,
    fetch: fetchStub,
    model,
    site: { purge: async () => ({ purged: 0 }) },
    // biome-ignore lint/suspicious/noExplicitAny: test groups
    groups: GROUPS as any,
    // biome-ignore lint/suspicious/noExplicitAny: test adapters
    adapters: ADAPTERS as any,
  });
  let now = NOW;
  const pipeline = createPipeline(
    { db, clock: { now: () => now }, blobs, fetch: fetchStub, modelFetch: fetchStub },
    pipelineConfig({}),
    steps,
  );
  const q = <T,>(sql: string, ...params: (string | number)[]) =>
    sqlite.query(sql).all(...params) as T[];

  const first = await pipeline.tick();
  if (first.status !== "done") setupError(`run 1 did not finish: ${JSON.stringify(first)}`);
  const predictions = q<{ id: string; due_at: number }>("SELECT id, due_at FROM predictions");
  if (predictions.length !== 1) {
    setupError(`run 1 registered ${predictions.length} predictions, expected 1`);
  }
  const prediction = predictions[0] as { id: string; due_at: number };
  if (prediction.due_at > REVIEW_AT) setupError("the prediction is not due at run 2");
  const echoIds = q<{ id: string }>("SELECT id FROM echoes").map((r) => r.id);
  if (echoIds.length < 3) setupError(`run 1 stored ${echoIds.length} echoes, expected 3`);
  // The review call must not come from run 1.
  calls.length = 0;

  now = REVIEW_AT;
  if (scenario.settings) await changeSettings(drizzleOver(db), now, scenario.settings);
  const second = await pipeline.tick();
  const verdicts = q<{
    id: string;
    outcome: string;
    status: string;
    evidence_ids: string;
    decided_at: number;
  }>(
    "SELECT id, outcome, status, evidence_ids, decided_at FROM verdicts WHERE prediction_id = ? ORDER BY decided_at, id",
    prediction.id,
  );

  /** Rows of every table the work added, as JSON text, for scanning. */
  const newTableText = () => {
    const tables = q<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
      .map((r) => r.name)
      .filter((n) => !BASELINE_TABLES.has(n));
    return tables.map((name) => ({
      name,
      text: JSON.stringify(q(`SELECT * FROM "${name.replaceAll('"', '""')}"`)),
    }));
  };

  return { second, prediction, verdicts, echoIds, calls, newTableText, q };
}

// ---- the check ----
/**
 * Criterion: the system's own echoes are never used as evidence (check 3).
 *
 * Run 1 stores three echoes of one story and registers its prediction; the
 * review run comes 15 days later. The news search answers with the story's
 * own echoes twice over (under their own URLs, and again as Google News
 * lists them: another link, the title with " - <outlet>" added, the outlet's
 * site in `<source url>`), mixed with three outside articles, and pageviews
 * has views. The model says "hit" and cites every id it is offered.
 * After the review run:
 * - the run finished and a verdict was stored for the due prediction,
 *   citing at least one evidence id, so outside evidence did get through;
 * - no cited id is an echo id or an echo URL;
 * - no input given to the review model holds an echo id, an echo URL, a
 *   Google News echo link, or an evidence item titled as the echo;
 * - no table the work added holds an echo id, an echo URL or a Google News
 *   echo link.
 */

const comparable = (t: string) =>
  t
    .replace(/\s+[-–—]\s+[^-–—]+$/, "")
    .trim()
    .toLowerCase();

/** Every `title` string of an object inside an array, anywhere in `value`. */
function titles(value: unknown, out: string[] = [], inArray = false): string[] {
  if (Array.isArray(value)) for (const v of value) titles(v, out, true);
  else if (value !== null && typeof value === "object") {
    const rec = value as Record<string, unknown>;
    if (inArray && typeof rec.title === "string") out.push(rec.title);
    for (const v of Object.values(rec)) titles(v, out, false);
  }
  return out;
}

const r = await runReview({ outside: 3, googleEchoes: true, pageviews: true });
if (r.second.status !== "done") fail(`review run did not finish: ${JSON.stringify(r.second)}`);
const verdict = r.verdicts.at(-1);
if (!verdict) fail("no verdict was proposed for the due prediction in the run after it came due");
let cited: unknown;
try {
  cited = JSON.parse(verdict.evidence_ids);
} catch {
  fail(`verdict evidence_ids is not JSON: ${verdict.evidence_ids}`);
}
if (!Array.isArray(cited) || cited.length === 0) {
  fail(
    `the verdict cites no evidence although outside evidence was available (${verdict.evidence_ids})`,
  );
}
const ownStrings = [...r.echoIds, ...ECHO_URLS, ...GOOGLE_ECHO_URLS];
const own = new Set<string>(ownStrings);
const bad = cited.filter((id) => own.has(String(id)));
if (bad.length > 0) {
  fail(`the verdict cites the system's own echoes as evidence: ${bad.join(", ")}`);
}

for (const call of r.calls) {
  const where = `${call.driverKey}.${call.method}`;
  const text = JSON.stringify(call.args);
  for (const url of [...ECHO_URLS, ...GOOGLE_ECHO_URLS]) {
    if (text.includes(url)) fail(`the review model (${where}) was offered own echo ${url}`);
  }
  for (const id of r.echoIds) {
    if (text.includes(`"${id}"`)) fail(`the review model (${where}) was offered own echo id ${id}`);
  }
  for (const t of titles(call.args)) {
    if (comparable(t) === TITLE.toLowerCase()) {
      fail(`the review model (${where}) was offered an evidence item titled as the echo: ${t}`);
    }
  }
}
for (const { name, text } of r.newTableText()) {
  for (const s of ownStrings) {
    if (text.includes(s)) fail(`table ${name} stores the system's own echo ${s}`);
  }
}
console.log(
  `PASS: the review proposed a verdict citing ${cited.length} evidence id(s), none of them the system's own echoes, which came back under their own URLs and as Google News links and were kept out of the model input and the stored evidence`,
);
TS
