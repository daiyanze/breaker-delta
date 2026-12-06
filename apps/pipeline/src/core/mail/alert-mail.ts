/**
 * Alert mail (#84): each alert (`alerts.ts`) is mailed to the owner once.
 *
 * The pipeline checks at every tick, before the run (a gap with no run
 * shows only then: the run about to start clears it) and after it (a run
 * that just failed). The alerts not mailed yet go out in one message to the
 * address in the `ALERT_EMAIL` secret, over the mail transport the
 * settings choose (#157); each is then recorded in the private database
 * (`alert_mails`), so the next tick does not mail it again. A message the
 * transport could not send is tried again at the next tick.
 *
 * Nothing is mailed while mail is off, with no sender address, or with no
 * `ALERT_EMAIL`; the alerts stay in `/__report`. The address is a secret,
 * not a setting, because the settings are public (#85).
 *
 * The message holds slots, step names, ids and times only (invariant 6).
 */
import type { Settings } from "@bd/contracts";
import { drizzleOver } from "@bd/db";
import type { Database, MailTransport } from "@bd/ports";
import { alertMails } from "@bd/private-db";
import { inArray } from "drizzle-orm";
import type { Alert } from "../alerts.ts";

export function alertKey(alert: Alert): string {
  switch (alert.kind) {
    case "no-run":
      return `no-run:${alert.lastSlot}`;
    case "run-failed":
      return `run-failed:${alert.slot}`;
    case "verdict-waiting":
      return `verdict-waiting:${alert.verdictId}`;
  }
}

function line(alert: Alert): string {
  const at = (ms: number) => new Date(ms).toISOString().replace(".000", "");
  switch (alert.kind) {
    case "no-run":
      return `No run since ${at(alert.lastStartedAt)} (last run ${alert.lastSlot}).`;
    case "run-failed":
      return `Run ${alert.slot} failed${alert.step ? ` at step ${alert.step}` : ""}.`;
    case "verdict-waiting":
      return `Verdict ${alert.verdictId} (prediction ${alert.predictionId}) waits for the desk since ${at(alert.since)}.`;
  }
}

export interface AlertMailDeps {
  privateDb: Database;
  transport: MailTransport;
  to: string;
  from: { email: string; name: string };
  siteName: string;
  now: number;
}

/** Mails the alerts not mailed before; returns how many were mailed. */
export async function mailAlerts(found: readonly Alert[], deps: AlertMailDeps): Promise<number> {
  const db = drizzleOver(deps.privateDb);
  const byKey = new Map(found.map((a) => [alertKey(a), a]));
  if (byKey.size === 0) return 0;
  const done = await db
    .select({ key: alertMails.key })
    .from(alertMails)
    .where(inArray(alertMails.key, [...byKey.keys()]));
  for (const { key } of done) byKey.delete(key);
  if (byKey.size === 0) return 0;

  const fresh = [...byKey.values()];
  const kinds = [...new Set(fresh.map((a) => a.kind))].join(", ");
  const text = `${fresh.map(line).join("\n")}\n\nThe run report (/__report) lists every open alert.\n`;
  const html = `<p>${fresh.map((a) => escapeHtml(line(a))).join("<br>")}</p><p>The run report (/__report) lists every open alert.</p>`;
  let outcome: Awaited<ReturnType<MailTransport["send"]>>;
  try {
    outcome = await deps.transport.send({
      from: deps.from,
      to: deps.to,
      subject: `[${deps.siteName}] Alert: ${kinds}`,
      text,
      html,
      headers: {},
    });
  } finally {
    await deps.transport.close();
  }
  if (outcome.kind !== "sent") return 0;
  await db
    .insert(alertMails)
    .values([...byKey].map(([key, a]) => ({ key, kind: a.kind, sentAt: deps.now })))
    .onConflictDoNothing();
  return fresh.length;
}

function escapeHtml(s: string): string {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
