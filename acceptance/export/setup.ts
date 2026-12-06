/**
 * Helper for the export checks (not a check). Makes a local-mode data folder
 * like the one the pipeline writes, in the folder given as the first argument:
 *
 * - `content.db`: the content database after three real pipeline runs over
 *   the repository's scrubbed fixture sources with the fake model (the
 *   preview seed's runs, `apps/pipeline/src/local/seed.ts`), ending an hour
 *   ago so its waves are fresh. No fetched text.
 * - `private.sqlite`: the private database (bd-private) with its own
 *   migrations and one subscriber, one send and one delivery whose values are
 *   random markers.
 *
 * Prints one JSON line: the private markers, and a topic slug that is in the
 * content database (so an export of the content holds it).
 */
import { Database as SQLite } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { migrate } from "../../apps/pipeline/src/local/migrate.ts";
import { PRIVATE_MIGRATIONS } from "../../apps/pipeline/src/local/migrations.ts";
import { seedRun } from "../../apps/pipeline/src/local/seed.ts";

const dir = process.argv[2];
if (!dir) throw new Error("usage: bun setup.ts <data-dir>");
mkdirSync(dir, { recursive: true });

const HOUR = 60 * 60_000;
const { sqlite } = await seedRun({ start: Date.now() - 3 * HOUR, runs: 3 });
const slug = (
  sqlite.query("SELECT slug FROM topics ORDER BY slug LIMIT 1").get() as {
    slug: string;
  } | null
)?.slug;
if (!slug) throw new Error("the seeded runs made no topic");
const content = join(dir, "content.db");
sqlite.exec(`VACUUM INTO '${content.replaceAll("'", "''")}'`);
sqlite.close();

const rand = () => crypto.randomUUID().replaceAll("-", "");
const markers = {
  subscriberId: `sub${rand()}`,
  email: `m${rand()}@private.invalid`,
  tokenKey: `tk${rand()}`,
  sendId: `send${rand()}`,
  subject: `subject${rand()}`,
  error: `error${rand()}`,
};
const priv = new SQLite(join(dir, "private.sqlite"), { create: true });
migrate(priv, PRIVATE_MIGRATIONS);
const now = Date.now();
priv
  .query(
    `INSERT INTO subscribers (id, email, lang, edition, status, added_via, added_at, confirmed_at, token_key)
     VALUES (?1, ?2, 'en', 'morning', 'confirmed', 'form', ?3, ?3, ?4)`,
  )
  .run(markers.subscriberId, markers.email, now, markers.tokenKey);
priv
  .query(
    `INSERT INTO sends (id, kind, subject, status, created_by, created_at)
     VALUES (?1, 'letter', ?2, 'sent', 'editor', ?3)`,
  )
  .run(markers.sendId, markers.subject, now);
priv
  .query(
    `INSERT INTO deliveries (send_id, subscriber_id, status, attempts, error, updated_at)
     VALUES (?1, ?2, 'failed', 1, ?3, ?4)`,
  )
  .run(markers.sendId, markers.subscriberId, markers.error, now);
priv.close();

process.stdout.write(`${JSON.stringify({ markers, slug })}\n`);
