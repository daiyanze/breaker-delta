/**
 * Write the preview seed (#41): full local runs over the scrubbed fixture
 * sources with the fake model, exported as SQL. See
 * `apps/pipeline/src/local/seed.ts`.
 *
 *   bun scripts/seed-preview.ts [--replace-older-than-days <n>] [out.sql]    default: stdout
 *
 * The runs end in the hour before the current one (#248), so the preview's edition is
 * recent: the site shows no edition older than `editionDays`. With
 * `--replace-older-than-days <n>` the SQL first empties the content when the
 * database's newest run started more than n days ago, so a stale seed is
 * replaced; only the preview workflow passes it, on the preview database.
 *
 * Load it into the preview database (the preview workflow does this):
 *
 *   wrangler d1 execute bd-content-preview --remote -c wrangler.preview-db.jsonc --file <out.sql>
 */
import { writeFileSync } from "node:fs";
import { buildSeed, SEED_RUNS } from "../apps/pipeline/src/local/seed.ts";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export function seedOptions(argv: readonly string[], now: number) {
  const args = [...argv];
  let replaceStartedBefore: number | undefined;
  const at = args.indexOf("--replace-older-than-days");
  if (at !== -1) {
    const days = args[at + 1] ?? "";
    if (!/^\d+$/.test(days) || Number(days) < 1) {
      throw new Error("--replace-older-than-days takes a whole number of days, 1 or more");
    }
    replaceStartedBefore = now - Number(days) * DAY;
    args.splice(at, 2);
  }
  // The last run's clock lands in the hour before this one, seven minutes in as
  // a cron would: never in the future, whatever the minute now.
  const start = Math.floor(now / HOUR) * HOUR - SEED_RUNS * HOUR + 7 * 60_000;
  return {
    out: args[0],
    start,
    ...(replaceStartedBefore === undefined ? {} : { replaceStartedBefore }),
  };
}

if (import.meta.main) {
  const { out, ...options } = seedOptions(process.argv.slice(2), Date.now());
  const sql = await buildSeed(options);
  if (out) writeFileSync(out, sql);
  else process.stdout.write(sql);
}
