/**
 * The desk's actions (#74, ADR 0010, 0011): the site signs editors in and
 * shows the desk, but every write a desk action makes happens here, over
 * the service binding (`DeskEntrypoint`) or in process locally. Each action
 * writes its row in `desk_audit` in the same call, so none goes unaudited.
 *
 * Password sign-in keeps no state of its own: it reads its failures back
 * from the audit log. Five failures within 15 minutes, counted since the
 * last success or pause, pause sign-in for 15 minutes (ADR 0011 fixes both
 * numbers; they are the record's, not a tunable setting).
 */
import { type Db, deskAudit, drizzleOver } from "@bd/db";
import type {
  Clock,
  Database,
  DeskActions,
  DeskEditor,
  DeskSignInAttempt,
  DeskSignInResult,
} from "@bd/ports";
import { and, desc, eq, gt, inArray } from "drizzle-orm";

/** ADR 0011: "five failures pause sign-in for 15 minutes". */
export const SIGN_IN_TRIES = 5;
export const SIGN_IN_PAUSE_MS = 15 * 60 * 1000;

async function audit(
  db: Db,
  editor: DeskEditor,
  action: string,
  at: number,
  detail: Record<string, unknown> | null = null,
): Promise<void> {
  await db.insert(deskAudit).values({
    editor: editor.id,
    method: editor.method,
    action,
    detail: detail === null ? null : JSON.stringify(detail),
    at,
  });
}

/** The pause in force at `now`, as its end time, or null. */
async function pausedUntil(db: Db, now: number): Promise<number | null> {
  const [last] = await db
    .select({ detail: deskAudit.detail })
    .from(deskAudit)
    .where(and(eq(deskAudit.method, "password"), eq(deskAudit.action, "sign_in_paused")))
    .orderBy(desc(deskAudit.at), desc(deskAudit.id))
    .limit(1);
  if (last?.detail == null) return null;
  const until = (JSON.parse(last.detail) as { until?: unknown }).until;
  return typeof until === "number" && until > now ? until : null;
}

/** Failures since the last success or pause, within the last 15 minutes. */
async function recentFailures(db: Db, now: number): Promise<number> {
  const rows = await db
    .select({ action: deskAudit.action })
    .from(deskAudit)
    .where(
      and(
        eq(deskAudit.method, "password"),
        inArray(deskAudit.action, ["sign_in", "sign_in_failed", "sign_in_paused"]),
        gt(deskAudit.at, now - SIGN_IN_PAUSE_MS),
      ),
    )
    .orderBy(desc(deskAudit.at), desc(deskAudit.id));
  let failures = 0;
  for (const row of rows) {
    if (row.action !== "sign_in_failed") break;
    failures += 1;
  }
  return failures;
}

export function createDeskActions(database: Database, clock: Clock): DeskActions {
  const db = drizzleOver(database);
  return {
    async signIn(attempt: DeskSignInAttempt): Promise<DeskSignInResult> {
      const now = clock.now();
      const paused = await pausedUntil(db, now);
      if (paused !== null) {
        await audit(db, attempt.editor, "sign_in_refused", now, { until: paused });
        return { kind: "paused", until: paused };
      }
      if (attempt.matched) {
        await audit(db, attempt.editor, "sign_in", now);
        return { kind: "ok" };
      }
      await audit(db, attempt.editor, "sign_in_failed", now);
      const failures = await recentFailures(db, now);
      if (failures >= SIGN_IN_TRIES) {
        const until = now + SIGN_IN_PAUSE_MS;
        await audit(db, attempt.editor, "sign_in_paused", now, { until });
        return { kind: "paused", until };
      }
      return { kind: "wrong", triesLeft: SIGN_IN_TRIES - failures };
    },
    async signOut(editor: DeskEditor): Promise<void> {
      await audit(db, editor, "sign_out", clock.now());
    },
  };
}
