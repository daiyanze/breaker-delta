/**
 * Helper for check 3. On a fresh, migrated database with no settings row,
 * the pipeline seeds its settings (`readSettings`), the stored row is read
 * back, the run's model is built from it the way a run builds it
 * (`runModel` with the shipped prompts), and one assign and one summarize
 * call are made through a stub fetch (no network) that records where each
 * request went and with which key. Prints JSON.
 */
import { driverPrompts, PROMPTS } from "../../packages/judge/src/index.ts";
import { drizzleOver } from "../../packages/db/src/index.ts";
import { runModel } from "../../apps/pipeline/src/core/model.ts";
import { readSettings } from "../../apps/pipeline/src/core/settings.ts";
import { migratedDatabase, NOW } from "../../apps/pipeline/test/helpers.ts";

const { sqlite, db: port } = migratedDatabase();
await readSettings(drizzleOver(port), NOW);
const row = sqlite.query<{ json: string }, []>("SELECT json FROM settings").get();
const stored = row ? JSON.parse(row.json) : null;

const calls: { url: string; auth: string | null }[] = [];
const stubFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const req = new Request(input, init);
  calls.push({ url: req.url, auth: req.headers.get("authorization") });
  return new Response("{}", { status: 503 });
}) as typeof fetch;
const secret = (name: string) => `test-key-for-${name}`;

const result: Record<string, unknown> = { stored, assignCalls: [], summarizeCalls: [] };
if (stored) {
  const model = runModel(null, stored, secret, stubFetch, driverPrompts(PROMPTS));
  result.assignDriver = model.assign !== null;
  result.summarizeDriver = model.summarize !== null;
  const echo = { id: "e1", title: "A synthetic headline", summary: "A synthetic excerpt." };
  if (model.assign) {
    calls.length = 0;
    await model.assign.assign({ echoes: [echo], topics: [] }).catch(() => {});
    result.assignCalls = [...calls];
  }
  if (model.summarize) {
    calls.length = 0;
    await model.summarize
      .summarize({ name: "Synthetic", echoes: [echo], languages: ["en", "zh", "ja"], first: true })
      .catch(() => {});
    result.summarizeCalls = [...calls];
  }
}
console.log(JSON.stringify(result));
