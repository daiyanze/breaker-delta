/**
 * The mail step (#157, #83; ADR 0012, 0018): a step of every run, after
 * publish. It does nothing while mail is off: `mailDelivery` "off" (the
 * default), a method whose credentials are not set, no sender address, or
 * an adapter with no private database (Cloudflare, until bd-private
 * exists).
 *
 * Otherwise, at the first run at or after `mailSendTime` in `timeZone`, it
 * queues the day's morning edition, and on Mondays the weekly one too, for
 * everyone at the same moment; then it drains the queue (`queue.ts`), which
 * also retries what an earlier run could not send. An edition is queued
 * once per day whatever the runs do (`sends_edition`).
 *
 * An edition's content is the read query layer's (`@bd/queries`, ADR 0024):
 * the edition the site shows when the run started. Each message is written
 * in its reader's language and carries their own links.
 */
import type { Language, Settings } from "@bd/contracts";
import { LanguageSchema } from "@bd/contracts";
import type { Database, MailTransport } from "@bd/ports";
import { createDatabaseReadQueries } from "@bd/queries";
import { makeSubscriberToken } from "../confirm-link.ts";
import { morningEmail, weeklyEmail } from "../mail.ts";
import type { Step, StepContext } from "../runner.ts";
import { readSettings } from "../settings.ts";
import { type DrainResult, drain, type EditionKind, queueEdition } from "./queue.ts";

/** What the mail step needs from the adapter. */
export interface MailDeps {
  /** The private database (bd-private), migrated. */
  privateDb: Database;
  /** The content database, for the read queries. */
  contentDb: Database;
  /** The transport for these settings; null when the method's credentials are not set. */
  transport: (settings: Settings) => MailTransport | null;
  /** Signs the readers' links (`SUBSCRIBE_SECRET`). Never logged. */
  secret: string;
  /** The site's origin, `https://breakerdelta.com`: where the emails' links go. */
  origin: string;
  /** As the site's: summaries written by a model settings do not name. */
  writerOutsideSettings: boolean;
}

export type MailStepResult =
  | { skipped: "off" | "not configured" }
  | ({ queued: Record<string, number> } & DrainResult);

/** The local time (`HH:MM`), weekday (0 Sunday) and day (`YYYY-MM-DD`) of `ms` in `timeZone`. */
export function localClock(
  ms: number,
  timeZone: string,
): { hhmm: string; weekday: number; day: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
  }).formatToParts(ms);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    hhmm: `${get("hour")}:${get("minute")}`,
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday")),
    day: `${get("year")}-${get("month")}-${get("day")}`,
  };
}

/** The editions due at `now`, each with its day: none before the send time. */
export function dueEditions(
  now: number,
  settings: Pick<Settings, "timeZone" | "mailSendTime">,
): { kind: EditionKind; key: string }[] {
  const { hhmm, weekday, day } = localClock(now, settings.timeZone);
  if (hhmm < settings.mailSendTime) return [];
  const due: { kind: EditionKind; key: string }[] = [{ kind: "morning", key: day }];
  if (weekday === 1) due.push({ kind: "weekly", key: day });
  return due;
}

const language = (lang: string): Language => LanguageSchema.catch("en").parse(lang);

export function mailStep(deps: MailDeps | null): Step {
  return {
    name: "mail",
    async run(ctx: StepContext): Promise<MailStepResult> {
      const now = ctx.now();
      const { settings } = await readSettings(ctx.db, now);
      if (deps === null || settings.mailDelivery === "off") return { skipped: "off" };
      const probe = settings.mailFromAddress === "" ? null : deps.transport(settings);
      if (probe === null) return { skipped: "not configured" };
      await probe.close();

      const queued: Record<string, number> = {};
      for (const { kind, key } of dueEditions(now, settings)) {
        queued[kind] = (await queueEdition(deps.privateDb, kind, key, now)).queued;
      }

      const queries = createDatabaseReadQueries({
        db: deps.contentDb,
        clock: { now: ctx.now },
        writerOutsideSettings: deps.writerOutsideSettings,
      });
      const link = async (path: string, reader: { id: string; tokenKey: string }) =>
        `${deps.origin}${path}?token=${encodeURIComponent(
          await makeSubscriberToken(deps.secret, reader.id, reader.tokenKey),
        )}`;
      const drained = await drain(deps.privateDb, {
        transport: () => deps.transport(settings) as MailTransport,
        from: {
          email: settings.mailFromAddress,
          name: settings.mailFromName || settings.siteName,
        },
        settings,
        now: ctx.now,
        async render(reader, send) {
          const lang = language(reader.lang);
          const unsubscribeHref = await link("/unsubscribe", reader);
          const base = { lang, siteName: settings.siteName, origin: deps.origin, unsubscribeHref };
          const mail =
            send.kind === "weekly"
              ? await weeklyEmail({
                  ...base,
                  queries,
                  now,
                  dailyHref: await link("/subscription/daily", reader),
                })
              : await morningEmail({
                  ...base,
                  queries,
                  now,
                  weeklyHref: await link("/subscription/weekly", reader),
                  risingPercent24h: settings.risingPercent24h,
                });
          const headers: Record<string, string> = { "List-Unsubscribe": `<${unsubscribeHref}>` };
          if (unsubscribeHref.startsWith("https:")) {
            headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
          }
          return { subject: mail.subject, html: mail.html, text: mail.text, headers };
        },
      });
      return { queued, ...drained };
    },
  };
}
