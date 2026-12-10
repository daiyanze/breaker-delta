// Check 1. bd-pipeline's wrangler.jsonc binds bd-private (with the private
// migrations), its previews do not bind that production database, and the
// built Worker, with mail on, runs the mail step against it: after a cron
// run, bd-private holds the day's morning edition (queued, sent or held as
// empty), the record only the mail step writes. Harness: cf.ts.

import { resolve } from "node:path";
import { fail, MAIL_ON, main, privateEntry, ROOT, readConfig, start } from "./cf.ts";

await main(async () => {
  const config = readConfig("pipeline");
  const entry = privateEntry(config);
  const want = resolve(ROOT, "packages", "private-db", "migrations");
  if (!entry.migrations_dir || resolve(ROOT, "apps", "pipeline", entry.migrations_dir) !== want)
    fail(
      `the ${entry.binding} entry's migrations_dir is ${JSON.stringify(entry.migrations_dir ?? null)}, not packages/private-db/migrations`,
    );
  const leaked = (config.previews?.d1_databases ?? []).find(
    (d) => d.database_id === entry.database_id || d.database_name === entry.database_name,
  );
  if (leaked)
    fail(`the previews block binds the production ${entry.database_name} (${leaked.binding})`);

  const stack = await start({ settings: MAIL_ON });
  try {
    const { outcome, run } = await stack.cron();
    if (outcome !== "ok" || run?.status !== "done")
      fail(`the cron run did not finish: outcome ${outcome}, run ${JSON.stringify(run)}`);
    const step = await stack.content
      .prepare("SELECT status, output FROM run_steps WHERE slot = ? AND step = 'mail'")
      .bind(run.slot)
      .first<{ status: string; output: string | null }>();
    const db = stack.private;
    if (!db) fail("no private database");
    const sends = await db
      .prepare("SELECT kind, edition_key, status FROM sends WHERE kind = 'morning'")
      .all<{ kind: string; edition_key: string; status: string }>();
    if (sends.results.length !== 1)
      fail(
        `after a cron run with mail on, bd-private holds ${sends.results.length} morning edition rows (want 1); mail step: ${JSON.stringify(step)}`,
      );
    const s = sends.results[0] as { edition_key: string; status: string };
    return `apps/pipeline/wrangler.jsonc binds ${entry.database_name} as ${entry.binding} with packages/private-db/migrations, previews do not; the built Worker's cron run (done) recorded the day's morning edition (${s.edition_key}, ${s.status}) in bd-private through its mail step (${step?.status ?? "?"})`;
  } finally {
    await stack.stop();
  }
});
