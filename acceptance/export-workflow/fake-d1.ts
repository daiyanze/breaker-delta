/**
 * Helper for the export-workflow checks (not a check). Makes the stand-ins
 * for Cloudflare's two D1 databases, as SQLite files in the folder given as
 * the first argument:
 *
 * - `bd-content.sqlite`: the content database after three real pipeline runs
 *   over the repository's scrubbed fixture sources with the fake model (the
 *   preview seed's runs). Shaped like D1: its migrations are recorded in
 *   `d1_migrations` (as `wrangler d1 migrations apply` does), not local
 *   mode's `_migrations`. One topic's name is a random marker, so an export
 *   that holds it came from this database. No fetched text.
 * - `bd-private.sqlite`: the private database with its own migrations and one
 *   subscriber, one send and one delivery made of random markers.
 *
 * Prints one JSON line: the paths, the topic marker and the private markers.
 */
import { Database as SQLite } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { migrate } from "../../apps/pipeline/src/local/migrate.ts";
import { PRIVATE_MIGRATIONS } from "../../apps/pipeline/src/local/migrations.ts";
import { seedRun } from "../../apps/pipeline/src/local/seed.ts";

const dir = process.argv[2];
if (!dir) throw new Error("usage: bun fake-d1.ts <dir>");
mkdirSync(dir, { recursive: true });

const rand = () => crypto.randomUUID().replaceAll("-", "");

/** Moves `_migrations` to D1's `d1_migrations`. */
function asD1(db: SQLite) {
  db.exec(`CREATE TABLE d1_migrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE,
    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
  )`);
  db.exec("INSERT INTO d1_migrations (name) SELECT name FROM _migrations ORDER BY name");
  db.exec("DROP TABLE _migrations");
}

const HOUR = 60 * 60_000;
const { sqlite } = await seedRun({ start: Date.now() - 3 * HOUR, runs: 3 });
const content = join(dir, "bd-content.sqlite");
sqlite.exec(`VACUUM INTO '${content.replaceAll("'", "''")}'`);
sqlite.close();

const topicMarker = `d1topic${rand()}`;
const c = new SQLite(content);
asD1(c);
const topic = c.query("SELECT id FROM topics ORDER BY slug LIMIT 1").get() as { id: string } | null;
if (!topic) throw new Error("the seeded runs made no topic");
c.query("UPDATE topics SET name = ?1 WHERE id = ?2").run(topicMarker, topic.id);
c.close();

const markers = {
  subscriberId: `sub${rand()}`,
  email: `m${rand()}@private.invalid`,
  tokenKey: `tk${rand()}`,
  sendId: `send${rand()}`,
  subject: `subject${rand()}`,
  error: `error${rand()}`,
};
const privatePath = join(dir, "bd-private.sqlite");
const priv = new SQLite(privatePath, { create: true });
migrate(priv, PRIVATE_MIGRATIONS);
asD1(priv);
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

process.stdout.write(
  `${JSON.stringify({ content, private: privatePath, topicMarker, markers })}\n`,
);
