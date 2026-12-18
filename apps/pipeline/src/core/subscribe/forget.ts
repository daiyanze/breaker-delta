/**
 * The forget step (#150): deletes from the private database what the
 * privacy page says is deleted. An address unsubscribed `unsubscribedDeleteDays`
 * or more days ago, and an address still unconfirmed `pendingDeleteHours` or
 * more hours after it was added (invariant 9; defaults 30 days and 48 hours).
 * An address that subscribes again after unsubscribing is added again then:
 * `subscribe` resets its `added_at` (`subscriptions.ts`).
 * A confirmed address is never deleted here.
 *
 * Every run, mail on or off: the page's promise does not depend on mail
 * being sent. Without a private database (`privateDb` null) it does nothing,
 * and with one whose migrations were never applied (no `subscribers` table:
 * bd-private's are applied by `deploy.yml` or by hand, `wrangler.jsonc`) it says so and does
 * nothing, rather than failing the run and the retention step after it.
 * As the desk's delete, the deliveries keep their counts for Recent sends;
 * their subscriber id no longer leads to an address.
 *
 * Its output, stored in `run_steps.output`, holds counts only, never an
 * address. Safe to repeat: a resumed attempt deletes what is still due.
 */
import { drizzleOver } from "@bd/db";
import type { Database } from "@bd/ports";
import { subscribers } from "@bd/private-db";
import { and, eq, lte } from "drizzle-orm";
import type { Step } from "../runner.ts";
import { readSettings } from "../settings.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** What the step returns. Counts only. */
export interface ForgetOutput {
  unsubscribedDeleted: number;
  unconfirmedDeleted: number;
  /** Set when the private database has no `subscribers` table yet. */
  skipped?: "not migrated";
}

export function forgetStep(privateDb: Database | null): Step {
  return {
    name: "forget",
    async run(ctx): Promise<ForgetOutput> {
      if (privateDb === null) return { unsubscribedDeleted: 0, unconfirmedDeleted: 0 };
      const table = await privateDb.first(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'subscribers'",
      );
      if (table === null) {
        return { unsubscribedDeleted: 0, unconfirmedDeleted: 0, skipped: "not migrated" };
      }
      const now = ctx.now();
      const { settings } = await readSettings(ctx.db, now);
      const p = drizzleOver(privateDb);
      const unsubscribed = await p
        .delete(subscribers)
        .where(
          and(
            eq(subscribers.status, "unsubscribed"),
            lte(subscribers.unsubscribedAt, now - settings.unsubscribedDeleteDays * DAY),
          ),
        )
        .returning({ id: subscribers.id });
      const unconfirmed = await p
        .delete(subscribers)
        .where(
          and(
            eq(subscribers.status, "pending"),
            lte(subscribers.addedAt, now - settings.pendingDeleteHours * HOUR),
          ),
        )
        .returning({ id: subscribers.id });
      return {
        unsubscribedDeleted: unsubscribed.length,
        unconfirmedDeleted: unconfirmed.length,
      };
    },
  };
}
