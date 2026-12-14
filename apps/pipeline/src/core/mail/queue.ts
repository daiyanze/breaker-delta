/**
 * The send queue (#157, ADR 0012), on the private database's `sends` and
 * `deliveries` (#18). Whatever the delivery method, the list and its
 * records stay the same, so changing the method needs no migration.
 *
 * - `queueEdition` writes one `sends` row per edition and day, and one
 *   `deliveries` row per reader on that edition's list then, all in one
 *   statement. Later calls that day add nobody: a reader who joins the
 *   list later gets the next edition, not a late copy. `sends_edition`
 *   (kind, edition key) is unique and `deliveries` is keyed by (send, subscriber), so the same
 *   edition never reaches a person twice, however often a run repeats.
 * - `drain` sends what is due in batches of `mailBatchSize`, one transport
 *   (one SMTP connection) per batch. A message refused for now is left
 *   `failed` with its attempt count and tried again by the next drain, up
 *   to `mailMaxAttempts`; a bounce counts toward `bounces_in_a_row`, and at
 *   `mailBouncesToStop` the address is stopped (`stopped_at`) and gets no
 *   more mail. A delivery resets the count.
 * - A send whose deliveries are all settled is `sent`. Its rows are what
 *   the desk's Recent sends reads (#156): counts, no addresses.
 *
 * Errors are the transport's short codes; no address is stored in them.
 * Nothing here logs an address.
 */
import type { Settings } from "@bd/contracts";
import { drizzleOver } from "@bd/db";
import type { Database, MailOutcome, MailTransport, OutgoingMail } from "@bd/ports";
import { deliveries, readerLanguage, sends, subscribers } from "@bd/private-db";
import { and, eq, inArray, lt, or, sql } from "drizzle-orm";

export type EditionKind = "morning" | "weekly";

export type QueueSettings = Pick<
  Settings,
  "mailBatchSize" | "mailMaxAttempts" | "mailBouncesToStop"
> &
  Partial<Pick<Settings, "mailSendingLeaseMinutes">>;

/**
 * The mark of a message a drain has claimed and is sending (#156). The
 * table's statuses are fixed (`deliveries_status`), so a claim is a failed
 * try in progress: `failed`, its attempt counted, `error` = this mark, and
 * `updated_at` the moment of the claim. Another drain leaves it alone for
 * `mailSendingLeaseMinutes`, then retries it as a failed try.
 */
export const SENDING = "sending";

/** One reader as the renderer needs them: never logged. */
export interface QueuedReader {
  id: string;
  email: string;
  lang: string;
  edition: string;
  tokenKey: string;
  addedVia: string;
  /** The editor who added them by hand (#156); null when they used the form. */
  addedBy: string | null;
  /** True when nothing has reached them yet: their first email (#156). */
  first: boolean;
}

/** The send a message belongs to. `content` is a hand-written email's words (#156). */
export interface QueuedSend {
  kind: string;
  editionKey: string | null;
  content: string | null;
}

/** One message for one reader of one send, written by the edition's renderer. */
export type RenderMail = (
  reader: QueuedReader,
  send: QueuedSend,
) => Promise<Omit<OutgoingMail, "to" | "from">>;

export interface DrainResult {
  sent: number;
  bounced: number;
  failed: number;
  stopped: number;
}

/**
 * Queues one edition for its readers: confirmed, not stopped, on that
 * edition. A second call for the same edition and day adds nobody, unless
 * the first stopped before it wrote any reader.
 */
export async function queueEdition(
  database: Database,
  kind: EditionKind,
  editionKey: string,
  now: number,
): Promise<{ sendId: string; queued: number }> {
  const db = drizzleOver(database);
  await db
    .insert(sends)
    .values({ id: crypto.randomUUID(), kind, editionKey, status: "sending", createdAt: now })
    .onConflictDoNothing();
  const send = await db
    .select({ id: sends.id, status: sends.status, createdAt: sends.createdAt })
    .from(sends)
    .where(and(eq(sends.kind, kind), eq(sends.editionKey, editionKey)))
    .get();
  if (!send) throw new Error("send row missing after insert");
  if (send.status !== "sending") return { sendId: send.id, queued: 0 };
  const written = await db
    .select({ n: sql<number>`count(*)` })
    .from(deliveries)
    .where(eq(deliveries.sendId, send.id))
    .get();
  if ((written?.n ?? 0) > 0) return { sendId: send.id, queued: 0 };
  // Every reader in one statement, so a call never writes half the list: the
  // next one sees rows (and adds nobody) or none (and writes them all).
  await db.run(sql`INSERT INTO deliveries (send_id, subscriber_id, status, attempts, updated_at)
    SELECT ${send.id}, id, 'queued', 0, ${now} FROM subscribers
    WHERE status = 'confirmed' AND edition = ${kind} AND stopped_at IS NULL
    ON CONFLICT DO NOTHING`);
  const after = await db
    .select({ n: sql<number>`count(*)` })
    .from(deliveries)
    .where(eq(deliveries.sendId, send.id))
    .get();
  return { sendId: send.id, queued: after?.n ?? 0 };
}

/** Whether the edition of that day already has its send row (queued, sent or held). */
export async function editionDecided(
  database: Database,
  kind: EditionKind,
  editionKey: string,
): Promise<boolean> {
  const db = drizzleOver(database);
  const row = await db
    .select({ id: sends.id })
    .from(sends)
    .where(and(eq(sends.kind, kind), eq(sends.editionKey, editionKey)))
    .get();
  return row !== undefined;
}

/**
 * Records an edition with nothing in it (#83) as held by the pipeline, with
 * no delivery: later runs that day find it decided and send nothing.
 */
export async function holdEmptyEdition(
  database: Database,
  kind: EditionKind,
  editionKey: string,
  now: number,
): Promise<void> {
  const db = drizzleOver(database);
  await db
    .insert(sends)
    .values({
      id: crypto.randomUUID(),
      kind,
      editionKey,
      status: "held",
      createdBy: "pipeline",
      createdAt: now,
    })
    .onConflictDoNothing();
}

/** Sends what is due: queued, or failed with tries left, of a send still sending. */
export async function drain(
  database: Database,
  deps: {
    transport: () => MailTransport;
    render: RenderMail;
    from: { email: string; name: string };
    settings: QueueSettings;
    now: () => number;
  },
): Promise<DrainResult> {
  const db = drizzleOver(database);
  const { settings } = deps;
  const result: DrainResult = { sent: 0, bounced: 0, failed: 0, stopped: 0 };
  const leaseEnds = deps.now() - (settings.mailSendingLeaseMinutes ?? 15) * 60_000;
  const due = await db
    .select({
      sendId: deliveries.sendId,
      subscriberId: deliveries.subscriberId,
      attempts: deliveries.attempts,
      kind: sends.kind,
      editionKey: sends.editionKey,
      content: sends.content,
    })
    .from(deliveries)
    .innerJoin(sends, eq(sends.id, deliveries.sendId))
    .where(
      and(
        eq(sends.status, "sending"),
        or(
          eq(deliveries.status, "queued"),
          and(
            eq(deliveries.status, "failed"),
            lt(deliveries.attempts, settings.mailMaxAttempts),
            // Not one another drain is sending now.
            sql`NOT (coalesce(${deliveries.error}, '') = ${SENDING} AND ${deliveries.updatedAt} > ${leaseEnds})`,
          ),
        ),
      ),
    )
    .orderBy(sends.createdAt, deliveries.subscriberId)
    .all();

  const settle = async (
    d: (typeof due)[number],
    status: "sent" | "bounced" | "failed",
    attempts: number,
    error: string | null,
  ) => {
    await db
      .update(deliveries)
      .set({ status, attempts, error, updatedAt: deps.now() })
      .where(and(eq(deliveries.sendId, d.sendId), eq(deliveries.subscriberId, d.subscriberId)));
  };

  for (let i = 0; i < due.length; i += settings.mailBatchSize) {
    const batch = due.slice(i, i + settings.mailBatchSize);
    const readers = new Map(
      (
        await db
          .select()
          .from(subscribers)
          .where(
            inArray(
              subscribers.id,
              batch.map((d) => d.subscriberId),
            ),
          )
          .all()
      ).map((r) => [r.id, r]),
    );
    // Readers something already reached: the rest get their first email.
    const reached = new Set(
      (
        await db
          .selectDistinct({ id: deliveries.subscriberId })
          .from(deliveries)
          .where(
            and(
              inArray(
                deliveries.subscriberId,
                batch.map((d) => d.subscriberId),
              ),
              inArray(deliveries.status, ["sent", "delivered"]),
            ),
          )
          .all()
      ).map((r) => r.id),
    );
    const transport = deps.transport();
    try {
      for (const d of batch) {
        const reader = readers.get(d.subscriberId);
        if (!reader || reader.status !== "confirmed" || reader.stoppedAt !== null) {
          // Unsubscribed or stopped since it was queued: never sent, never retried.
          await settle(d, "failed", settings.mailMaxAttempts, "no longer subscribed");
          result.failed += 1;
          continue;
        }
        // Claimed before it is sent, so two drains at once (a run's and the
        // desk's, #156) never send the same message twice: the claim is one
        // compare-and-set on the row as this drain read it (its attempt
        // count), and it marks the row as being sent, so a drain that reads
        // it after the claim does not pick it up while the lease runs.
        const claim = await database.run(
          `UPDATE deliveries SET attempts = attempts + 1, status = 'failed', error = ?, updated_at = ?
           WHERE send_id = ? AND subscriber_id = ? AND attempts = ?
           AND (status = 'queued' OR (status = 'failed' AND attempts < ?
             AND NOT (coalesce(error, '') = ? AND updated_at > ?)))`,
          SENDING,
          deps.now(),
          d.sendId,
          d.subscriberId,
          d.attempts,
          settings.mailMaxAttempts,
          SENDING,
          leaseEnds,
        );
        if (claim.changes === 0) continue;
        let outcome: MailOutcome;
        try {
          const message = await deps.render(
            {
              id: reader.id,
              email: reader.email,
              lang: readerLanguage(reader),
              edition: reader.edition,
              tokenKey: reader.tokenKey,
              addedVia: reader.addedVia,
              addedBy: reader.addedBy,
              first: !reached.has(reader.id),
            },
            { kind: d.kind, editionKey: d.editionKey, content: d.content },
          );
          outcome = await transport.send({ ...message, from: deps.from, to: reader.email });
        } catch {
          outcome = { kind: "retry", error: "render failed" };
        }
        const attempts = d.attempts + 1;
        if (outcome.kind === "sent") {
          await settle(d, "sent", attempts, null);
          reached.add(reader.id);
          if (reader.bouncesInARow !== 0) {
            await db
              .update(subscribers)
              .set({ bouncesInARow: 0 })
              .where(eq(subscribers.id, reader.id));
            reader.bouncesInARow = 0;
          }
          result.sent += 1;
        } else if (outcome.kind === "bounced") {
          await settle(d, "bounced", attempts, outcome.error);
          const bounces = reader.bouncesInARow + 1;
          const stop = bounces >= settings.mailBouncesToStop;
          await db
            .update(subscribers)
            .set({ bouncesInARow: bounces, ...(stop ? { stoppedAt: deps.now() } : {}) })
            .where(eq(subscribers.id, reader.id));
          reader.bouncesInARow = bounces;
          if (stop) reader.stoppedAt = deps.now();
          result.bounced += 1;
          if (stop) result.stopped += 1;
        } else {
          await settle(d, "failed", attempts, outcome.error);
          result.failed += 1;
        }
      }
    } finally {
      await transport.close();
    }
  }

  // A send with nothing left to try is done.
  const open = await db
    .select({ id: sends.id })
    .from(sends)
    .where(eq(sends.status, "sending"))
    .all();
  for (const send of open) {
    const left = await db
      .select({ n: sql<number>`count(*)` })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.sendId, send.id),
          or(
            eq(deliveries.status, "queued"),
            and(eq(deliveries.status, "failed"), lt(deliveries.attempts, settings.mailMaxAttempts)),
          ),
        ),
      )
      .get();
    if ((left?.n ?? 0) === 0) {
      await db.update(sends).set({ status: "sent" }).where(eq(sends.id, send.id));
    }
  }
  return result;
}
