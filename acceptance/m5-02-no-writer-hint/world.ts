/**
 * Helper for the checks (not a check), run with Bun. Builds a few local-mode
 * installations, each in its own temporary data folder, and starts the real
 * local site (`startSite` from `apps/web/src/local`, the site core the
 * Cloudflare adapter runs too) over each one's content database. Prints one
 * JSON line, then serves until its stdin closes and removes every folder.
 *
 * Each installation with a run had one real pipeline run (`createPipeline`
 * with the full `buildSteps`, the launch groups and their adapters, the
 * recorded fixtures, no network). Assign has a model (the deterministic fake
 * from `@bd/judge`), so topics and waves form. What differs is the summary
 * writer:
 *
 * - `none`: settings name no summarize chain; the summarize step had no
 *   model and was skipped (`run_steps.output` has `"skipped": true`).
 * - `named`: settings name a summarize chain (what the shipped defaults do
 *   once #393 lands), but the last finished run's summarize step had no
 *   model and was skipped all the same.
 * - `down`: settings name the same chain, and the summarize step had a model
 *   whose every call failed: not skipped, no summary written yet.
 *
 * And two before the first run (a settings row, no run):
 *
 * - `emptyNone`: settings name no summarize chain.
 * - `emptyNamed`: settings name a summarize chain.
 *
 * The site runs with `MODEL_DRIVER` unset, so it reads the writer from the
 * database alone. Every installation is built at the same instant, so the
 * runs share their slot and their fixtures.
 */
import { Database as SQLite } from "bun:sqlite";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPipeline, NO_SITE, pipelineConfig } from "../../apps/pipeline/src/core/app.ts";
import { fixtureFetch } from "../../apps/pipeline/src/core/fixture-sources.ts";
import { noModelDriver, type RunModel } from "../../apps/pipeline/src/core/model.ts";
import { changeSettings } from "../../apps/pipeline/src/core/settings.ts";
import { buildSteps } from "../../apps/pipeline/src/core/steps.ts";
import { directoryBlobs } from "../../apps/pipeline/src/local/blobs.ts";
import { migrate } from "../../apps/pipeline/src/local/migrate.ts";
import { readFixture } from "../../apps/pipeline/src/local/server.ts";
import { ADAPTERS } from "../../apps/pipeline/src/sources/adapters/index.ts";
import { LAUNCH_GROUPS } from "../../apps/pipeline/src/sources/launch-groups.ts";
import { startSite } from "../../apps/web/src/local/index.ts";
import { CONTENT_FILE, sqliteDatabase } from "../../packages/db/src/bun/index.ts";
import { drizzleOver } from "../../packages/db/src/index.ts";
import { fakeDriver } from "../../packages/judge/src/index.ts";

const WRITER = [
  {
    name: "acceptance-writer",
    baseUrl: "http://127.0.0.1:9/v1",
    apiKeyRef: "BD_ACCEPTANCE_UNSET_KEY",
    model: "m",
  },
];

interface Plan {
  summarizeProviders: typeof WRITER | [];
  /** undefined: no run. */
  summarize?: "skipped" | "down";
}

const PLANS: Record<string, Plan> = {
  none: { summarizeProviders: [], summarize: "skipped" },
  named: { summarizeProviders: WRITER, summarize: "skipped" },
  down: { summarizeProviders: WRITER, summarize: "down" },
  emptyNone: { summarizeProviders: [] },
  emptyNamed: { summarizeProviders: WRITER },
};

const root = mkdtempSync(join(tmpdir(), "bd-m5-02-"));
const now = Date.now();
const sites: { stop(): Promise<void> }[] = [];
const out: Record<string, unknown> = {};

try {
  for (const [name, plan] of Object.entries(PLANS)) {
    const dataDir = join(root, name);
    mkdirSync(dataDir, { recursive: true });
    const sqlite = new SQLite(join(dataDir, CONTENT_FILE), { create: true });
    sqlite.exec("PRAGMA journal_mode = WAL");
    migrate(sqlite);
    const database = sqliteDatabase(sqlite);
    await changeSettings(drizzleOver(database), now, {
      summarizeProviders: plan.summarizeProviders,
    });
    let tick: unknown = null;
    if (plan.summarize !== undefined) {
      const clock = { now: () => now };
      const fetch = fixtureFetch(readFixture, clock.now);
      const model: RunModel = {
        assign: fakeDriver(),
        summarize: plan.summarize === "down" ? noModelDriver() : null,
        review: null,
      };
      const steps = buildSteps({
        blobs: directoryBlobs(join(dataDir, "blobs")),
        fetch,
        model,
        site: NO_SITE,
        groups: LAUNCH_GROUPS,
        adapters: ADAPTERS,
      });
      const pipeline = createPipeline(
        {
          db: database,
          clock,
          blobs: directoryBlobs(join(dataDir, "blobs")),
          fetch,
          modelFetch: async () => new Response("no network", { status: 503 }),
        },
        pipelineConfig({}),
        steps,
      );
      tick = await pipeline.tick();
    }
    const q = (sql: string) => sqlite.query(sql).all();
    const slot = (
      q("SELECT slot FROM runs WHERE status = 'done' ORDER BY slot DESC LIMIT 1")[0] as
        | { slot: string }
        | undefined
    )?.slot;
    const facts = {
      tick,
      slot: slot ?? null,
      summarizeOutput:
        slot === undefined
          ? null
          : ((
              q(`SELECT output FROM run_steps WHERE step = 'summarize' AND slot = '${slot}'`)[0] as
                | { output: string | null }
                | undefined
            )?.output ?? null),
      summaries: (q("SELECT COUNT(*) AS n FROM summaries")[0] as { n: number }).n,
      waves:
        slot === undefined
          ? []
          : (
              q(
                `SELECT t.slug AS slug FROM wave_points w JOIN topics t ON t.id = w.topic_id
                 WHERE w.slot = '${slot}' AND w.state <> 'echo' ORDER BY t.slug`,
              ) as { slug: string }[]
            ).map((r) => r.slug),
      languages: JSON.parse(
        (q("SELECT json FROM settings WHERE id = 1")[0] as { json: string }).json,
      ).languages as string[],
    };
    sqlite.close();
    const site = startSite({ port: 0, vars: {}, dataDir, log: () => {} });
    sites.push(site);
    out[name] = { url: site.url, ...facts };
  }

  process.stdout.write(`${JSON.stringify(out)}\n`);
  for await (const _ of Bun.stdin.stream()) {
    // keep serving until stdin closes
  }
} finally {
  for (const site of sites) await site.stop().catch(() => {});
  rmSync(root, { recursive: true, force: true });
}
process.exit(0);
