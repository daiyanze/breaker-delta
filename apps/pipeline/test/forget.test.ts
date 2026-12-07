/**
 * The forget step (#150): what the privacy page says is deleted, is.
 */
import { Database as SQLite } from "bun:sqlite";
import { expect, test } from "bun:test";
import { drizzleOver } from "@bd/db";
import { sqliteDatabase } from "@bd/db/bun";
import type { StepContext } from "../src/core/runner.ts";
import { forgetStep } from "../src/core/subscribe/forget.ts";
import { migrate } from "../src/local/migrate.ts";
import { PRIVATE_MIGRATIONS } from "../src/local/migrations.ts";
import { migratedDatabase, NOW } from "./helpers.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function setup() {
  const priv = new SQLite(":memory:");
  migrate(priv, PRIVATE_MIGRATIONS);
  const { db } = migratedDatabase();
  const ctx: StepContext = {
    slot: "20261207T0000",
    db: drizzleOver(db),
    now: () => NOW,
    outputs: new Map(),
  };
  const add = (id: string, status: string, addedAt: number, unsubscribedAt: number | null = null) =>
    priv.run(
      `INSERT INTO subscribers (id, email, lang, edition, status, added_via, added_at, confirmed_at, unsubscribed_at)
       VALUES (?, ?, 'en', 'morning', ?, 'form', ?, ?, ?)`,
      [
        id,
        `${id}@example.test`,
        status,
        addedAt,
        status === "pending" ? null : addedAt,
        unsubscribedAt,
      ],
    );
  const ids = () =>
    (priv.query("SELECT id FROM subscribers ORDER BY id").all() as { id: string }[]).map(
      (r) => r.id,
    );
  return { priv, ctx, add, ids, privateDb: sqliteDatabase(priv) };
}

test("deletes unsubscribed 30+ days and unconfirmed 48+ hours; keeps the rest and every confirmed address", async () => {
  const { ctx, add, ids, privateDb } = setup();
  add("a-unsub-30d", "unsubscribed", NOW - 90 * DAY, NOW - 30 * DAY);
  add("b-unsub-29d", "unsubscribed", NOW - 90 * DAY, NOW - 30 * DAY + 60_000);
  add("c-pending-48h", "pending", NOW - 48 * HOUR);
  add("d-pending-47h", "pending", NOW - 48 * HOUR + 60_000);
  add("e-confirmed-old", "confirmed", NOW - 400 * DAY);
  const out = await forgetStep(privateDb).run(ctx);
  expect(out).toEqual({ unsubscribedDeleted: 1, unconfirmedDeleted: 1 });
  expect(ids()).toEqual(["b-unsub-29d", "d-pending-47h", "e-confirmed-old"]);
  expect(await forgetStep(privateDb).run(ctx)).toEqual({
    unsubscribedDeleted: 0,
    unconfirmedDeleted: 0,
  });
});

test("does nothing without a private database", async () => {
  const { ctx } = setup();
  expect(await forgetStep(null).run(ctx)).toEqual({
    unsubscribedDeleted: 0,
    unconfirmedDeleted: 0,
  });
});

test("a private database never migrated: skipped, not a failed run", async () => {
  const { ctx } = setup();
  const bare = sqliteDatabase(new SQLite(":memory:"));
  expect(await forgetStep(bare).run(ctx)).toEqual({
    unsubscribedDeleted: 0,
    unconfirmedDeleted: 0,
    skipped: "not migrated",
  });
});
