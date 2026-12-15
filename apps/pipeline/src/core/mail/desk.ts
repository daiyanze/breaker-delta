/**
 * The desk's Mail tab in the pipeline (#156, ADR 0010): the `DeskMail` port.
 * The site asks over the service binding (in process locally); only this
 * side opens the private database (ADR 0012).
 *
 * Every action names its editor and writes one `desk_audit` row in the
 * content database, with counts and ids and never an address: a test, a
 * hold and its release, a send, an add, a delivery save (even one that
 * changes nothing), a domain check, a find, each export and a delete. Reads
 * and previews change nothing and write no row.
 *
 * A send queues one delivery per reader in the queue the editions use
 * (`queue.ts`) and drains it at once, after the answer; what cannot be sent
 * now is retried by the next run's mail step, from the words the send keeps
 * (`sends.content`). Holding the next edition writes its `sends` row as
 * `held`, so the run's `queueEdition` skips that day; releasing removes the
 * row before the edition is queued.
 */
import { type Language, LanguageSchema, type Settings } from "@bd/contracts";
import { type Db, deskAudit, drizzleOver } from "@bd/db";
import { TEMPLATE_FIELDS, TEMPLATE_NAMES } from "@bd/mail";
import type {
  Clock,
  Database,
  DeskDomainCheck,
  DeskDomainLine,
  DeskEditor,
  DeskMail,
  DeskMailAdd,
  DeskMailAddResult,
  DeskMailDraft,
  DeskMailPerson,
  DeskMailResult,
  DeskMailSendLine,
  DeskMailView,
  SiteCache,
} from "@bd/ports";
import { deliveries, readerLanguage, sends, storedLanguage, subscribers } from "@bd/private-db";
import { createDatabaseReadQueries } from "@bd/queries";
import { and, desc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { makeConfirmToken } from "../confirm-link.ts";
import { changeDeskSettings } from "../desk-settings.ts";
import {
  confirmEmail,
  morningEmail,
  type WrittenContent,
  writtenEmail,
  writtenMissing,
} from "../mail.ts";
import { MAIL_STRINGS } from "../mail-strings.ts";
import { peekSettings, settingsVersion } from "../settings.ts";
import { isAddress, newTokenKey, normalise } from "../subscribe/subscriptions.ts";
import { smtpConfig } from "./smtp.ts";
import { drainQueue, localClock, type MailDeps, mailHeaders, readerLink } from "./step.ts";

/** What the Mail tab needs besides the mail step's dependencies. */
export interface DeskMailDeps {
  /** The mail step's: the private database, transports, the links' secret and origin. Null: no private database here. */
  mail: MailDeps | null;
  /** The content database: settings and the audit log. */
  contentDb: Database;
  clock: Clock;
  /** The site's page cache: a delivery change shows or hides the subscribe form. */
  site?: SiteCache;
  /** Environment values (SMTP's, shown without the password; `MAIL_DNS_URL`). */
  secret: (name: string) => string | undefined;
  /** For the domain check's DNS over HTTPS. */
  fetch: typeof fetch;
  /** Keeps work going after the answer (a Worker's `waitUntil`; locally, nothing to do). */
  background: (work: Promise<unknown>) => void;
}

/** The delivery settings the tab saves; any other key in a patch is dropped. */
export const DELIVERY_KEYS = [
  "mailDelivery",
  "mailFromName",
  "mailFromAddress",
  "mailSendTime",
  "mailWeeklyDay",
  "timeZone",
  "mailReplyTo",
] as const;

/** Where the domain check asks when `MAIL_DNS_URL` is not set. */
export const DNS_URL = "https://cloudflare-dns.com/dns-query";
/** Cloudflare Email Sending's bounce subdomain and DKIM selector (its docs, "Domains"). */
const CF_BOUNCE = "cf-bounce";
/** The SPF record Cloudflare Email Sending adds at cf-bounce.<domain>. */
const CF_SPF = "v=spf1 include:_spf.mx.cloudflare.net ~all";

/** Recent sends: the newest this many. */
const RECENT = 20;

const language = (lang: string): Language => LanguageSchema.catch("en").parse(lang);

const NO_SITE: SiteCache = { purge: async () => ({ purged: 0 }) };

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

/** The calendar day after `day` (YYYY-MM-DD) and its weekday, counted by date so a change of clocks cannot skip one. */
function dayAfter(day: string): { day: string; weekday: number } {
  const [y = 1970, m = 1, d = 1] = day.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return { day: next.toISOString().slice(0, 10), weekday: next.getUTCDay() };
}

/**
 * The morning edition the next run will send, seen from `now`: today's
 * while the run has not queued it (before the send time, or after it with
 * no send decided for today, or one only the desk holds), else tomorrow's.
 * Hold, release and the view all go by it (#156 review).
 */
export function nextEditionDay(
  now: number,
  settings: Pick<Settings, "timeZone" | "mailSendTime">,
  todayQueued: boolean,
): { day: string; when: "today" | "tomorrow"; weekday: number } {
  const today = localClock(now, settings.timeZone);
  if (today.hhmm < settings.mailSendTime || !todayQueued) {
    return { day: today.day, when: "today", weekday: today.weekday };
  }
  return { ...dayAfter(today.day), when: "tomorrow" };
}

/** A draft as a send keeps it: only the template's fields, each version trimmed of empties. */
function contentOf(draft: DeskMailDraft): WrittenContent {
  const template = draft.template;
  const fields: readonly string[] = Object.hasOwn(TEMPLATE_FIELDS, template)
    ? TEMPLATE_FIELDS[template as keyof typeof TEMPLATE_FIELDS].fields
    : [];
  const versions: Record<string, Record<string, string>> = {};
  for (const [lang, values] of Object.entries(draft.versions)) {
    if (!LanguageSchema.safeParse(lang).success) continue;
    const kept: Record<string, string> = {};
    for (const f of fields) {
      const v = values[f];
      if (typeof v === "string" && v.trim() !== "") kept[f] = v.slice(0, 20_000);
    }
    versions[lang] = kept;
  }
  return { template, subject: draft.subject.trim().slice(0, 200), versions };
}

/** The TXT strings of `name`, from a DNS-over-HTTPS JSON answer; null when it could not ask. */
async function txt(fetcher: typeof fetch, base: string, name: string): Promise<string[] | null> {
  const url = new URL(base);
  url.searchParams.set("name", name);
  url.searchParams.set("type", "TXT");
  try {
    const res = await fetcher(url.href, { headers: { accept: "application/dns-json" } });
    if (!res.ok) return null;
    const body = (await res.json()) as { Answer?: { type?: number; data?: string }[] };
    return (body.Answer ?? [])
      .filter((a) => a.type === undefined || a.type === 16)
      .map((a) =>
        (a.data ?? "")
          .split(/"\s+"/)
          .map((part) => part.replace(/^"|"$/g, ""))
          .join(""),
      );
  } catch {
    return null;
  }
}

export function createDeskMail(deps: DeskMailDeps): DeskMail {
  const db = drizzleOver(deps.contentDb);
  const site = deps.site ?? NO_SITE;
  const now = () => deps.clock.now();
  const settingsNow = () => peekSettings(db);
  const priv = () => (deps.mail === null ? null : drizzleOver(deps.mail.privateDb));

  /** A held send the desk wrote, as opposed to one the run held for an empty edition (#83). */
  const deskHeld = and(eq(sends.status, "held"), ne(sends.createdBy, "pipeline"));

  /** The edition the next run will send (see `nextEditionDay`), from what the private database holds. */
  async function targetEdition(at: number, settings: Settings) {
    const p = priv();
    if (p === null) return nextEditionDay(at, settings, true);
    const today = localClock(at, settings.timeZone).day;
    const row = await p
      .select({ status: sends.status, createdBy: sends.createdBy })
      .from(sends)
      .where(and(eq(sends.kind, "morning"), eq(sends.editionKey, today)))
      .get();
    const queued = row !== undefined && !(row.status === "held" && row.createdBy !== "pipeline");
    return nextEditionDay(at, settings, queued);
  }

  /** A refused action is audited too, with why and never the address (#156 review). */
  async function refuse<R extends { kind: string; missing?: string[] }>(
    editor: DeskEditor,
    action: string,
    result: R,
  ): Promise<R> {
    await audit(db, editor, action, now(), {
      refused: result.kind,
      ...(result.missing ? { missing: result.missing } : {}),
    });
    return result;
  }

  /** Confirmed readers who get mail: not stopped; one edition, or both. */
  const audienceWhere = (to: "all" | "morning" | "weekly") =>
    and(
      eq(subscribers.status, "confirmed"),
      isNull(subscribers.stoppedAt),
      ...(to === "all" ? [] : [eq(subscribers.edition, to)]),
    );

  const transportFor = (settings: Settings) =>
    deps.mail === null || settings.mailDelivery === "off" || settings.mailFromAddress === ""
      ? null
      : deps.mail.transport(settings);

  /** Sends one message now, outside the queue: a test, a confirmation. */
  async function sendNow(
    settings: Settings,
    to: string,
    mail: { subject: string; html: string; text: string },
    headers: Record<string, string>,
  ): Promise<boolean> {
    const transport = transportFor(settings);
    if (transport === null) return false;
    try {
      const outcome = await transport.send({
        from: { email: settings.mailFromAddress, name: settings.mailFromName || settings.siteName },
        to,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        headers,
      });
      return outcome.kind === "sent";
    } finally {
      await transport.close();
    }
  }

  /** The links of a mail nobody on the list gets: a preview, a test. */
  const sampleBase = (settings: Settings, lang: Language) => {
    const origin = deps.mail?.origin ?? "http://localhost:8788";
    return {
      lang,
      siteName: settings.siteName,
      origin,
      unsubscribeHref: `${origin}/unsubscribe`,
    };
  };

  async function editionHtml(settings: Settings, lang: Language) {
    if (deps.mail === null) return null;
    const queries = createDatabaseReadQueries({
      db: deps.mail.contentDb,
      clock: { now },
      writerOutsideSettings: deps.mail.writerOutsideSettings,
    });
    const base = sampleBase(settings, lang);
    return morningEmail({
      ...base,
      queries,
      now: now(),
      weeklyHref: `${base.origin}/subscription/weekly`,
      risingPercent24h: settings.risingPercent24h,
    });
  }

  /** Drains the queue after the answer; what fails waits for the next run. */
  function drainSoon(settings: Settings) {
    const mail = deps.mail;
    if (mail === null || transportFor(settings) === null) return;
    deps.background(drainQueue(mail, settings, now).catch(() => undefined));
  }

  async function sendLines(): Promise<DeskMailSendLine[]> {
    const p = priv();
    if (p === null) return [];
    const max = (await settingsNow()).mailMaxAttempts;
    const rows = await p
      .select({
        id: sends.id,
        kind: sends.kind,
        subject: sends.subject,
        editionKey: sends.editionKey,
        status: sends.status,
        at: sends.createdAt,
      })
      .from(sends)
      .orderBy(desc(sends.createdAt))
      .limit(RECENT)
      .all();
    if (rows.length === 0) return [];
    const counts = await p
      .select({
        sendId: deliveries.sendId,
        to: sql<number>`count(*)`,
        delivered: sql<number>`sum(CASE WHEN ${deliveries.status} IN ('sent', 'delivered') THEN 1 ELSE 0 END)`,
        // A claim in flight is stored as failed with error 'sending' (queue.ts): not a failure.
        failed: sql<number>`sum(CASE WHEN ${deliveries.status} = 'failed' AND coalesce(${deliveries.error}, '') <> 'sending' THEN 1 ELSE 0 END)`,
        bounced: sql<number>`sum(CASE WHEN ${deliveries.status} = 'bounced' THEN 1 ELSE 0 END)`,
        retrying: sql<number>`sum(CASE WHEN ${deliveries.status} IN ('failed', 'queued') AND ${deliveries.attempts} < ${max} THEN 1 ELSE 0 END)`,
      })
      .from(deliveries)
      .where(
        inArray(
          deliveries.sendId,
          rows.map((r) => r.id),
        ),
      )
      .groupBy(deliveries.sendId)
      .all();
    const by = new Map(counts.map((c) => [c.sendId, c]));
    return rows.map((r) => {
      const c = by.get(r.id);
      return {
        ...r,
        to: Number(c?.to ?? 0),
        delivered: Number(c?.delivered ?? 0),
        failed: Number(c?.failed ?? 0),
        bounced: Number(c?.bounced ?? 0),
        retrying: r.status === "sending" ? Number(c?.retrying ?? 0) : 0,
      };
    });
  }

  async function personById(id: string): Promise<DeskMailPerson | null> {
    const p = priv();
    if (p === null) return null;
    const row = await p.select().from(subscribers).where(eq(subscribers.id, id)).get();
    if (!row) return null;
    const last = await p
      .select({ at: sql<number | null>`max(${deliveries.updatedAt})` })
      .from(deliveries)
      .where(
        and(eq(deliveries.subscriberId, id), inArray(deliveries.status, ["sent", "delivered"])),
      )
      .get();
    return {
      id: row.id,
      email: row.email,
      lang: readerLanguage(row),
      edition: row.edition,
      status: row.status,
      addedVia: row.addedVia,
      addedBy: row.addedBy,
      addedAt: row.addedAt,
      confirmedAt: row.confirmedAt,
      lastDelivered: last?.at ?? null,
      bouncesInARow: row.bouncesInARow,
      stopped: row.stoppedAt !== null,
    };
  }

  return {
    async mailView(): Promise<DeskMailView> {
      const settings = await settingsNow();
      const at = now();
      const next = await targetEdition(at, settings);
      const smtp = smtpConfig(deps.secret);
      const delivery = {
        method: settings.mailDelivery,
        fromName: settings.mailFromName,
        fromAddress: settings.mailFromAddress,
        sendTime: settings.mailSendTime,
        weeklyDay: settings.mailWeeklyDay,
        timeZone: settings.timeZone,
        replyTo: settings.mailReplyTo,
        version: await settingsVersion(settings),
        smtp: {
          host: smtp?.host ?? "",
          port: smtp ? String(smtp.port) : "",
          user: smtp?.user ?? "",
          passwordSet: (smtp?.password ?? "") !== "",
        },
      };
      const templates = TEMPLATE_NAMES.map((name) => ({
        name,
        fields: [...TEMPLATE_FIELDS[name].fields],
        required: [...TEMPLATE_FIELDS[name].required],
      }));
      const p = priv();
      const empty = { morning: {}, weekly: {} };
      if (p === null) {
        return {
          available: false,
          next: {
            kind: "morning",
            ...next,
            time: settings.mailSendTime,
            timeZone: settings.timeZone,
            recipients: 0,
            held: false,
          },
          templates,
          audience: empty,
          delivery,
          sends: [],
          counts: { morning: 0, weekly: 0, pending: 0, paused: 0 },
          bouncesToStop: settings.mailBouncesToStop,
          addLimit: settings.mailAddLimit,
        };
      }
      const groups = await p
        .select({
          edition: subscribers.edition,
          lang: subscribers.lang,
          script: subscribers.script,
          n: sql<number>`count(*)`,
        })
        .from(subscribers)
        .where(audienceWhere("all"))
        .groupBy(subscribers.edition, subscribers.lang, subscribers.script)
        .all();
      const audience: DeskMailView["audience"] = { morning: {}, weekly: {} };
      for (const g of groups) audience[g.edition][readerLanguage(g)] = Number(g.n);
      const total = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
      const pending = await p
        .select({ n: sql<number>`count(*)` })
        .from(subscribers)
        .where(eq(subscribers.status, "pending"))
        .get();
      const paused = await p
        .select({ n: sql<number>`count(*)` })
        .from(subscribers)
        .where(and(eq(subscribers.status, "confirmed"), isNotNull(subscribers.stoppedAt)))
        .get();
      const held = await p
        .select({ id: sends.id })
        .from(sends)
        .where(and(eq(sends.kind, "morning"), eq(sends.editionKey, next.day), deskHeld))
        .get();
      return {
        available: true,
        next: {
          kind: "morning",
          ...next,
          time: settings.mailSendTime,
          timeZone: settings.timeZone,
          recipients: total(audience.morning),
          held: held !== undefined,
        },
        templates,
        audience,
        delivery,
        sends: await sendLines(),
        counts: {
          morning: total(audience.morning),
          weekly: total(audience.weekly),
          pending: Number(pending?.n ?? 0),
          paused: Number(paused?.n ?? 0),
        },
        bouncesToStop: settings.mailBouncesToStop,
        addLimit: settings.mailAddLimit,
      };
    },

    async mailPreviewEdition(lang) {
      const mail = await editionHtml(await settingsNow(), language(lang));
      return mail?.html ?? null;
    },

    async mailPreviewDraft(draft, lang) {
      const settings = await settingsNow();
      const mail = await writtenEmail({
        ...sampleBase(settings, language(lang)),
        content: contentOf(draft),
      });
      return mail.html;
    },

    async mailTestEdition(editor, to, lang) {
      const address = normalise(to);
      if (!isAddress(address))
        return refuse(editor, "mail_test_edition", { kind: "invalid", missing: ["to"] });
      const settings = await settingsNow();
      const mail = await editionHtml(settings, language(lang));
      if (mail === null) return refuse(editor, "mail_test_edition", { kind: "unavailable" });
      const sent = await sendNow(settings, address, mail, {});
      await audit(db, editor, "mail_test_edition", now(), { sent });
      return sent ? { kind: "ok" } : { kind: "unavailable" };
    },

    async mailTestDraft(editor, draft, to) {
      const address = normalise(to);
      if (!isAddress(address))
        return refuse(editor, "mail_test", { kind: "invalid", missing: ["to"] });
      const content = contentOf(draft);
      const missing = writtenMissing(content);
      if (missing.length > 0) return refuse(editor, "mail_test", { kind: "invalid", missing });
      const settings = await settingsNow();
      const mail = await writtenEmail({ ...sampleBase(settings, "en"), content });
      const sent = await sendNow(settings, address, mail, {});
      await audit(db, editor, "mail_test", now(), { template: content.template, sent });
      return sent ? { kind: "ok" } : { kind: "unavailable" };
    },

    async mailHold(editor): Promise<DeskMailResult> {
      const p = priv();
      if (p === null) return refuse(editor, "mail_hold", { kind: "unavailable" });
      const settings = await settingsNow();
      const at = now();
      const next = await targetEdition(at, settings);
      const kinds: ("morning" | "weekly")[] =
        next.weekday === settings.mailWeeklyDay ? ["morning", "weekly"] : ["morning"];
      for (const kind of kinds) {
        await p
          .insert(sends)
          .values({
            id: crypto.randomUUID(),
            kind,
            editionKey: next.day,
            status: "held",
            createdBy: editor.id,
            createdAt: at,
          })
          .onConflictDoNothing();
        // A row the run wrote before any reader was queued is held too.
        await deps.mail?.privateDb.run(
          `UPDATE sends SET status = 'held', created_by = ? WHERE kind = ? AND edition_key = ?
           AND status = 'sending' AND NOT EXISTS (SELECT 1 FROM deliveries WHERE send_id = sends.id)`,
          editor.id,
          kind,
          next.day,
        );
      }
      await audit(db, editor, "mail_hold", at, { day: next.day, kinds });
      return { kind: "ok" };
    },

    async mailRelease(editor): Promise<DeskMailResult> {
      const p = priv();
      if (p === null) return refuse(editor, "mail_release", { kind: "unavailable" });
      const settings = await settingsNow();
      const at = now();
      const next = await targetEdition(at, settings);
      // The held row goes, so the run queues the edition as usual; the audit log keeps both.
      await p
        .delete(sends)
        .where(
          and(inArray(sends.kind, ["morning", "weekly"]), eq(sends.editionKey, next.day), deskHeld),
        );
      await audit(db, editor, "mail_release", at, { day: next.day });
      return { kind: "ok" };
    },

    async mailSend(editor, draft): Promise<DeskMailResult> {
      const p = priv();
      if (p === null || deps.mail === null)
        return refuse(editor, "mail_send", { kind: "unavailable" });
      const content = contentOf(draft);
      const missing = writtenMissing(content);
      if (missing.length > 0) return refuse(editor, "mail_send", { kind: "invalid", missing });
      const settings = await settingsNow();
      if (transportFor(settings) === null)
        return refuse(editor, "mail_send", { kind: "unavailable" });
      const to = draft.to === "morning" || draft.to === "weekly" ? draft.to : "all";
      const id = crypto.randomUUID();
      const at = now();
      await p.insert(sends).values({
        id,
        kind: content.template as (typeof TEMPLATE_NAMES)[number],
        subject: content.subject,
        status: "sending",
        createdBy: editor.id,
        createdAt: at,
        content: JSON.stringify(content),
      });
      const edition = to === "all" ? sql`` : sql` AND edition = ${to}`;
      await p.run(sql`INSERT INTO deliveries (send_id, subscriber_id, status, attempts, updated_at)
        SELECT ${id}, id, 'queued', 0, ${at} FROM subscribers
        WHERE status = 'confirmed' AND stopped_at IS NULL${edition}`);
      const queued = await p
        .select({ n: sql<number>`count(*)` })
        .from(deliveries)
        .where(eq(deliveries.sendId, id))
        .get();
      await audit(db, editor, "mail_send", at, {
        send: id,
        template: content.template,
        to,
        recipients: Number(queued?.n ?? 0),
      });
      drainSoon(settings);
      return { kind: "ok" };
    },

    async mailAdd(editor, add: DeskMailAdd): Promise<DeskMailAddResult> {
      const p = priv();
      if (p === null || deps.mail === null)
        return refuse(editor, "mail_add", { kind: "unavailable" });
      if (add.how === "confirmed" && !add.asked)
        return refuse(editor, "mail_add", { kind: "not_asked" });
      const settings = await settingsNow();
      const lines = add.emails.map((e) => e.trim()).filter((e) => e !== "");
      // Every line is answered: not an address, given twice, already on the list,
      // added, or over the limit. The limit counts the addresses that would be added.
      const invalid: string[] = [];
      const wanted: string[] = [];
      const repeated: string[] = [];
      for (const line of lines) {
        const email = normalise(line);
        if (!isAddress(email)) invalid.push(line);
        else if (wanted.includes(email)) repeated.push(line);
        else wanted.push(email);
      }
      const onList = new Set<string>();
      for (let i = 0; i < wanted.length; i += 50) {
        const chunk = wanted.slice(i, i + 50);
        const found = await p
          .select({ email: subscribers.email })
          .from(subscribers)
          .where(inArray(subscribers.email, chunk))
          .all();
        for (const f of found) onList.add(f.email);
      }
      // A line given twice is skipped like one already on the list: its first copy answers for it.
      const skipped = [...wanted.filter((e) => onList.has(e)), ...repeated];
      const candidates = wanted.filter((e) => !onList.has(e));
      const fresh = candidates.slice(0, settings.mailAddLimit);
      const overLimit = candidates.length - fresh.length;
      const at = now();
      const edition = add.edition === "weekly" ? "weekly" : "morning";
      const lang = language(add.lang);
      const status = add.how === "confirmed" ? ("confirmed" as const) : ("pending" as const);
      const rows = fresh.map((email) => ({
        id: crypto.randomUUID(),
        email,
        ...storedLanguage(lang),
        edition: edition as "morning" | "weekly",
        status,
        addedVia: "desk" as const,
        addedBy: editor.id,
        addedAt: at,
        confirmedAt: status === "confirmed" ? at : null,
        tokenKey: newTokenKey(),
      }));
      // D1 binds at most 100 values a statement: eight rows of twelve values.
      for (let i = 0; i < rows.length; i += 8) {
        await p
          .insert(subscribers)
          .values(rows.slice(i, i + 8))
          .onConflictDoNothing();
      }
      await audit(db, editor, "mail_add", at, {
        added: rows.length,
        skipped: skipped.length,
        invalid: invalid.length,
        overLimit,
        how: add.how,
        edition,
        lang,
      });
      // "Send each a confirmation email": after the answer, one by one.
      const mail = deps.mail;
      if (status === "pending" && rows.length > 0 && transportFor(settings) !== null) {
        deps.background(
          (async () => {
            for (const r of rows) {
              const unsubscribeHref = await readerLink(mail, "/unsubscribe", r);
              const token = await makeConfirmToken(mail.secret, r.id, now());
              const rendered = await confirmEmail({
                lang,
                siteName: settings.siteName,
                origin: mail.origin,
                unsubscribeHref,
                href: `${mail.origin}/confirm?token=${encodeURIComponent(token)}`,
                hours: settings.pendingDeleteHours,
                addedBy: { operator: editor.id, at, timeZone: settings.timeZone },
              });
              await sendNow(
                settings,
                r.email,
                { subject: MAIL_STRINGS[lang].subject, html: rendered.html, text: rendered.text },
                mailHeaders(unsubscribeHref, settings),
              ).catch(() => false);
            }
          })().catch(() => undefined),
        );
      }
      return { kind: "added", added: rows.length, skipped, invalid, overLimit };
    },

    async mailSaveDelivery(editor, patch, version) {
      const picked: Record<string, unknown> = {};
      for (const key of DELIVERY_KEYS) if (key in patch) picked[key] = patch[key];
      const at = now();
      const result = await changeDeskSettings(db, at, editor, picked, version);
      if (result.kind !== "saved") {
        await audit(db, editor, "mail_delivery", at, { result: result.kind });
      }
      if (result.kind === "saved") {
        // The subscribe form follows the method: drop the pages that show it.
        await site.purge({ slot: "mail", topicIds: [] }).catch(() => undefined);
      }
      return result;
    },

    async mailCheckDomain(editor): Promise<DeskDomainCheck> {
      const settings = await settingsNow();
      const at = now();
      const domain = settings.mailFromAddress.split("@")[1]?.toLowerCase() ?? "";
      if (domain === "") {
        await audit(db, editor, "mail_domain_check", at, { result: "no_domain" });
        return { kind: "no_domain" };
      }
      const base = deps.secret("MAIL_DNS_URL")?.trim() || DNS_URL;
      // Cloudflare Email Sending puts SPF and DKIM on its bounce subdomain, not
      // on the domain itself: SPF on cf-bounce.<domain>, DKIM under the selector
      // cf-bounce. DMARC's relaxed alignment accepts the subdomain.
      const onCloudflare = settings.mailDelivery === "cloudflare";
      const spfName = onCloudflare ? `${CF_BOUNCE}.${domain}` : domain;
      const [root, dmarc] = await Promise.all([
        txt(deps.fetch, base, spfName),
        txt(deps.fetch, base, `_dmarc.${domain}`),
      ]);
      if (root === null || dmarc === null) {
        await audit(db, editor, "mail_domain_check", at, { domain, result: "failed" });
        return { kind: "failed", at };
      }
      const selector = deps.secret("MAIL_DKIM_SELECTOR")?.trim() || (onCloudflare ? CF_BOUNCE : "");
      const dkim =
        selector === "" ? null : await txt(deps.fetch, base, `${selector}._domainkey.${domain}`);
      const lines: DeskDomainLine[] = [
        {
          record: "spf",
          ok: root.some((t) => /^v=spf1(\s|$)/i.test(t)),
          name: spfName,
          add: onCloudflare ? CF_SPF : "v=spf1 include:{service} ~all",
        },
        {
          record: "dkim",
          ok: dkim === null ? null : dkim.some((t) => /(^|;\s*)v=DKIM1/i.test(t)),
          name: `${selector || "{selector}"}._domainkey.${domain}`,
          add: "v=DKIM1; k=rsa; p={key}",
        },
        {
          record: "dmarc",
          ok: dmarc.some((t) => /^v=DMARC1(;|\s|$)/i.test(t)),
          name: `_dmarc.${domain}`,
          add: `v=DMARC1; p=none; rua=mailto:dmarc@${domain}`,
        },
      ];
      await audit(db, editor, "mail_domain_check", at, {
        domain,
        spf: lines[0]?.ok,
        dkim: lines[1]?.ok,
        dmarc: lines[2]?.ok,
      });
      return { kind: "checked", domain, at, lines };
    },

    async mailFind(editor, email) {
      const p = priv();
      const address = normalise(email);
      const row =
        p === null || address === ""
          ? undefined
          : await p
              .select({ id: subscribers.id })
              .from(subscribers)
              .where(eq(subscribers.email, address))
              .get();
      const person = row ? await personById(row.id) : null;
      await audit(db, editor, "mail_find", now(), { found: person !== null });
      return person;
    },

    async mailExportPerson(editor, id) {
      const p = priv();
      const person = await personById(id);
      await audit(db, editor, "mail_export_person", now(), { found: person !== null });
      if (p === null || person === null) return null;
      const history = await p
        .select({
          kind: sends.kind,
          edition: sends.editionKey,
          subject: sends.subject,
          status: deliveries.status,
          at: deliveries.updatedAt,
        })
        .from(deliveries)
        .innerJoin(sends, eq(sends.id, deliveries.sendId))
        .where(eq(deliveries.subscriberId, id))
        .orderBy(desc(deliveries.updatedAt))
        .all();
      const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());
      const body = JSON.stringify(
        {
          email: person.email,
          language: person.lang,
          edition: person.edition,
          status: person.status,
          addedVia: person.addedVia,
          addedBy: person.addedBy,
          addedAt: iso(person.addedAt),
          confirmedAt: iso(person.confirmedAt),
          bouncesInARow: person.bouncesInARow,
          stopped: person.stopped,
          emails: history.map((h) => ({ ...h, at: iso(h.at) })),
        },
        null,
        2,
      );
      return { filename: "subscriber.json", type: "application/json", body };
    },

    async mailDelete(editor, id) {
      const p = priv();
      const at = now();
      if (p === null) return refuse(editor, "mail_delete", { kind: "missing" });
      const row = await p
        .select({ id: subscribers.id })
        .from(subscribers)
        .where(eq(subscribers.id, id))
        .get();
      // The deliveries keep their counts for Recent sends; their id no longer leads to an address.
      if (row) await p.delete(subscribers).where(eq(subscribers.id, id));
      await audit(db, editor, "mail_delete", at, { deleted: row !== undefined });
      return { kind: row ? "deleted" : "missing" };
    },

    async mailResume(editor, id) {
      const p = priv();
      if (p === null) return refuse(editor, "mail_resume", { kind: "missing" });
      const at = now();
      const row = await p
        .select({ stoppedAt: subscribers.stoppedAt, status: subscribers.status })
        .from(subscribers)
        .where(eq(subscribers.id, id))
        .get();
      if (row === undefined) return refuse(editor, "mail_resume", { kind: "missing" });
      // Only a confirmed reader gets mail: resuming anyone else would promise an email that never comes.
      if (row.stoppedAt === null || row.status !== "confirmed") {
        return refuse(editor, "mail_resume", { kind: "not_paused" });
      }
      await p
        .update(subscribers)
        .set({ stoppedAt: null, bouncesInARow: 0 })
        .where(and(eq(subscribers.id, id), isNotNull(subscribers.stoppedAt)));
      await audit(db, editor, "mail_resume", at, { resumed: true });
      return { kind: "resumed" };
    },

    async mailExportList(editor) {
      const p = priv();
      const rows =
        p === null ? [] : await p.select().from(subscribers).orderBy(subscribers.addedAt).all();
      await audit(db, editor, "mail_export_list", now(), { rows: rows.length });
      const cell = (v: string | number | null) => {
        const raw = v === null ? "" : String(v);
        // A spreadsheet runs a cell that starts like a formula: a leading quote keeps it text.
        const t = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
        return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
      };
      const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());
      const lines = [
        "email,language,edition,status,added_via,added_by,added_at,confirmed_at,unsubscribed_at,stopped_at",
        ...rows.map((r) =>
          [
            r.email,
            readerLanguage(r),
            r.edition,
            r.status,
            r.addedVia,
            r.addedBy,
            iso(r.addedAt),
            iso(r.confirmedAt),
            iso(r.unsubscribedAt),
            iso(r.stoppedAt),
          ]
            .map(cell)
            .join(","),
        ),
      ];
      return { filename: "subscribers.csv", type: "text/csv", body: `${lines.join("\n")}\n` };
    },
  };
}
