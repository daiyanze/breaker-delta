/**
 * The subscription flow (#81; ADR 0010, 0012): the only code that writes
 * the mailing list. The site calls it through the `Subscriptions` port (in
 * process locally); it alone opens the private database (`@bd/private-db`,
 * whose tables only this folder may name, `scripts/check-deps.ts`).
 *
 * - Mail off (#157: `mailDelivery` off, no sender, or no credentials for
 *   the method here): subscribe stores nothing and answers `refused`; the
 *   links of readers already on the list keep working.
 * - Subscribe: the address is trimmed and lower-cased. A valid one always
 *   gets the same `sent` answer, whether it is new, pending or confirmed,
 *   so the form never tells who is on the list. A new one is stored
 *   `pending` (daily edition, the page's language); one that unsubscribed
 *   is pending again; pending and confirmed ones are left as they are.
 * - Rate limit: `subscribeLimitPerHour` posts per client in fixed windows
 *   aligned to the clock's hour, counted in memory here and never stored.
 *   Over it, nothing is stored and the answer is `refused`.
 * - Bot check: a post with the hidden trap field filled in, or sent less
 *   than `subscribeMinFillSeconds` after its page was rendered (or handed
 *   out from a cache, #554), is answered
 *   `sent` like any other, so a bot learns nothing, and stores nothing.
 *   `since` is the form's own unsigned field: the time check stops only
 *   naive bots that post the form as served at once, not one that writes
 *   an older time in it.
 * - Double opt-in: the confirm link's token (`confirm-link.ts`, 48 hours)
 *   confirms a pending address. The email that carries it is sent by
 *   `sendConfirm` (`mail/confirm.ts`), in the background: the answer never
 *   waits for it, so how long the form takes reveals nothing.
 * - The subscriber's token (`makeSubscriberToken`) changes the edition,
 *   the language, or unsubscribes, and never expires. It is signed over the
 *   row's random `token_key` (ADR 0012: tokens live in the private
 *   database), set when the row is made, or on first use for an older row;
 *   a new key revokes that subscriber's links only.
 * - An email's weekly link is a GET a link scanner may make, so it only
 *   switches a subscription that is on now; only a POSTed button
 *   (the unsubscribed page's, or undo) subscribes an unsubscribed reader
 *   again.
 * - A confirm link older than 48 hours for an address confirmed already
 *   says so but hands out no subscriber token.
 * - `recipients` is what the digest sends to (#83): confirmed, not
 *   unsubscribed, not stopped after bounces. It is not on the port the site
 *   gets.
 *
 * Nothing here logs an address.
 */
import { type Language, LanguageSchema, type Settings } from "@bd/contracts";
import { drizzleOver } from "@bd/db";
import type {
  Clock,
  ConfirmResult,
  Database,
  SubscribeRequest,
  SubscribeResult,
  SubscriberView,
  SubscriptionChoice,
  SubscriptionResult,
  Subscriptions,
} from "@bd/ports";
import { readerLanguage, storedLanguage, subscribers } from "@bd/private-db";
import { and, eq, isNull } from "drizzle-orm";
import {
  checkConfirmToken,
  checkSubscriberToken,
  makeSubscriberToken,
  subscriberTokenId,
} from "../confirm-link.ts";

/** The window `subscribeLimitPerHour` counts in. */
export const SUBSCRIBE_WINDOW_MS = 60 * 60 * 1000;

/** The settings the flow reads, per call (invariant 9). */
export type SubscribeSettings = Pick<
  Settings,
  | "subscribeLimitPerHour"
  | "subscribeMinFillSeconds"
  | "timeZone"
  | "mailSendTime"
  | "mailWeeklyDay"
  | "mailDelivery"
  | "mailFromAddress"
  | "pendingDeleteHours"
>;

export interface SubscriptionsDeps {
  /** The private database (bd-private), migrated. */
  db: Database;
  /** The settings now: the content database's, read per call. */
  settings: () => Promise<SubscribeSettings>;
  clock: Clock;
  /** Signs confirm links and subscriber tokens. Never logged. */
  secret: string;
  /**
   * Whether mail can go out with these settings: a method, a sender and the
   * method's credentials here (#157). Absent: whenever `mailDelivery` is
   * not off. While it says no, subscribe stores nothing.
   */
  mailOn?: (settings: SubscribeSettings) => boolean;
  /**
   * Sends the confirmation email (#81, `mail/confirm.ts`) to an address
   * waiting for confirmation. Absent: nothing is sent (tests).
   */
  sendConfirm?: (reader: {
    id: string;
    email: string;
    lang: Language;
    tokenKey: string;
  }) => Promise<void>;
  /**
   * Keeps work that outlives the answer alive: the confirm mail's send. A
   * Worker passes `ctx.waitUntil`; absent, the promise just runs (a
   * long-lived process like local mode keeps it alive).
   */
  background?: (work: Promise<void>) => void;
  /**
   * The rate limit's counts. Absent: this flow keeps its own. A Worker,
   * which builds a flow per call, passes one that outlives the call.
   */
  limit?: SubscribeLimit;
}

/** Counts the subscribe form's posts per client: false once over `limit`. */
export interface SubscribeLimit {
  take(client: string, limit: number): boolean | Promise<boolean>;
}

/**
 * `subscribeLimitPerHour` in fixed windows, in memory: this window's
 * clients only. In a Worker that is one isolate's count.
 */
export function createSubscribeLimit(now: () => number): SubscribeLimit {
  let windowStart = Number.NEGATIVE_INFINITY;
  let counts = new Map<string, number>();
  return {
    take(client, limit) {
      const t = now();
      if (t >= windowStart + SUBSCRIBE_WINDOW_MS) {
        windowStart = t - (t % SUBSCRIBE_WINDOW_MS);
        counts = new Map();
      }
      const count = (counts.get(client) ?? 0) + 1;
      counts.set(client, count);
      return count <= limit;
    },
  };
}

/** What the digest sends to: one edition's addresses (#83). */
export interface Recipients {
  recipients(edition: "morning" | "weekly"): Promise<string[]>;
}

type Row = typeof subscribers.$inferSelect;

/**
 * Whether `text` is an email address the list takes: one `@`, a domain of
 * two labels or more, no spaces, 254 characters at most. The same rule as
 * the form's own check (`isEmailAddress` in `@bd/ui`), which a browser
 * without scripts skips.
 */
export function isAddress(text: string): boolean {
  return text.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(text);
}

/** The address as stored: trimmed, lower case. */
export function normalise(email: string): string {
  return email.trim().toLowerCase();
}

/** The local time (`HH:MM`) and weekday (0 Sunday) of `ms` in `timeZone`. */
function localTime(ms: number, timeZone: string): { hhmm: string; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
  }).formatToParts(ms);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { hhmm: `${get("hour")}:${get("minute")}`, weekday };
}

/**
 * When the next edition of a kind arrives, seen from `now` in the site's
 * time zone: the weekly one on `mailWeeklyDay` (#156), Monday when it is
 * not given.
 */
export function nextEdition(
  edition: "daily" | "weekly",
  now: number,
  settings: Pick<Settings, "timeZone" | "mailSendTime"> & Partial<Pick<Settings, "mailWeeklyDay">>,
): "today" | "tomorrow" | "weekday" {
  const { hhmm, weekday } = localTime(now, settings.timeZone);
  const before = hhmm < settings.mailSendTime;
  if (edition === "daily") return before ? "today" : "tomorrow";
  const day = settings.mailWeeklyDay ?? 1;
  if (weekday === day && before) return "today";
  if (weekday === (day + 6) % 7) return "tomorrow";
  return "weekday";
}

function base64url(bytes: Uint8Array): string {
  let text = "";
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** A fresh secret for confirm links and subscriber tokens: 32 random bytes, base64url. */
export function newSubscribeSecret(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

/** A fresh `token_key` for one subscriber: 16 random bytes, base64url. */
export function newTokenKey(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(16)));
}

const toEdition = (stored: Row["edition"]): "daily" | "weekly" =>
  stored === "weekly" ? "weekly" : "daily";
const toStored = (edition: "daily" | "weekly"): Row["edition"] =>
  edition === "weekly" ? "weekly" : "morning";

export function createSubscriptions(deps: SubscriptionsDeps): Subscriptions & Recipients {
  const db = drizzleOver(deps.db);
  const now = () => deps.clock.now();

  const limit = deps.limit ?? createSubscribeLimit(now);

  const byId = async (id: string): Promise<Row | null> =>
    (await db.select().from(subscribers).where(eq(subscribers.id, id)).get()) ?? null;

  /** The row's `token_key`, set first when an older row has none. */
  const keyOf = async (row: Row): Promise<string> => {
    if (row.tokenKey !== "") return row.tokenKey;
    await db
      .update(subscribers)
      .set({ tokenKey: newTokenKey() })
      .where(and(eq(subscribers.id, row.id), eq(subscribers.tokenKey, "")));
    // Read back: a request at the same moment may have set it first.
    const key = (await byId(row.id))?.tokenKey ?? "";
    if (key === "") throw new Error("subscriber key not set");
    return key;
  };

  /**
   * Mails the confirm link in the background: the answer never waits for
   * it, so a pending address and a confirmed one answer in the same time
   * (whether an address is on the list is not told). A failed send never
   * changes the answer; the reader can ask for a new link.
   */
  const confirmMail = (row: Row): void => {
    const send = deps.sendConfirm;
    if (!send) return;
    const work = (async () => {
      try {
        await send({
          id: row.id,
          email: row.email,
          lang: readerLanguage(row),
          tokenKey: await keyOf(row),
        });
      } catch {
        // No address and no error text: the error may quote the server.
        console.warn("confirm mail: not sent; the reader can ask for a new link");
      }
    })();
    if (deps.background) deps.background(work);
  };

  const view = async (row: Row): Promise<SubscriberView> => {
    const s = await deps.settings();
    const edition = toEdition(row.edition);
    return {
      address: row.email,
      edition,
      language: readerLanguage(row),
      next: nextEdition(edition, now(), s),
      time: s.mailSendTime,
      weeklyDay: s.mailWeeklyDay,
      token: await makeSubscriberToken(deps.secret, row.id, await keyOf(row)),
    };
  };

  /** The row a subscriber token names, checked against the row's own key. */
  const tokenRow = async (token: string): Promise<Row | null> => {
    const id = subscriberTokenId(token);
    const row = id === null ? null : await byId(id);
    if (row === null) return null;
    return (await checkSubscriberToken(deps.secret, token, row.tokenKey)) ? row : null;
  };

  /** The row a subscriber token names, when the address was confirmed once. */
  const managed = async (token: string): Promise<Row | null> => {
    const row = await tokenRow(token);
    return row?.confirmedAt == null ? null : row;
  };

  const update = async (id: string, values: Partial<Row>): Promise<Row | null> => {
    await db.update(subscribers).set(values).where(eq(subscribers.id, id));
    return byId(id);
  };

  /** The preferences page after the change, or the unsubscribed page. */
  const answer = async (row: Row | null): Promise<SubscriptionResult> => {
    if (row === null) return { kind: "invalid" };
    const subscriber = await view(row);
    return row.status === "unsubscribed"
      ? { kind: "unsubscribed", subscriber }
      : { kind: "prefs", subscriber };
  };

  const subscribe = async (request: SubscribeRequest): Promise<SubscribeResult> => {
    const s = await deps.settings();
    // Mail off (#157, ADR 0012): the form is hidden, and a post of an old
    // page stores nothing. Answered as refused: "try again later".
    if (!(deps.mailOn ?? ((x: SubscribeSettings) => x.mailDelivery !== "off"))(s)) {
      return { kind: "refused" };
    }
    if (!(await limit.take(request.client, s.subscribeLimitPerHour))) return { kind: "refused" };
    const email = normalise(request.email);
    if (!isAddress(email)) return { kind: "invalid" };
    const t = now();
    const bot =
      request.trap !== "" ||
      request.since === null ||
      request.since > t ||
      t - request.since < s.subscribeMinFillSeconds * 1000;
    if (bot) return { kind: "sent" };
    const lang = LanguageSchema.safeParse(request.lang);
    const existing = await db.select().from(subscribers).where(eq(subscribers.email, email)).get();
    if (existing === undefined) {
      await db
        .insert(subscribers)
        .values({
          id: crypto.randomUUID(),
          email,
          ...storedLanguage(lang.success ? lang.data : "en"),
          edition: "morning",
          status: "pending",
          addedVia: "form",
          addedAt: t,
          tokenKey: newTokenKey(),
        })
        // Two posts of one address at once: the second finds the first's row.
        .onConflictDoNothing({ target: subscribers.email });
    } else if (existing.status === "unsubscribed") {
      // Back on the list only once the new confirm link is opened. Subscribed
      // again now: the forget step (#150) counts the unconfirmed wait from here.
      await update(existing.id, { status: "pending", addedAt: t });
    }
    // The confirm email goes to an address that waits for confirmation:
    // new, back from unsubscribed, or posted again before confirming. A
    // confirmed address gets nothing, so the form cannot be used to mail a
    // subscriber; the answer is "sent" either way (it reveals nothing).
    const row = await db.select().from(subscribers).where(eq(subscribers.email, email)).get();
    if (row?.status === "pending") confirmMail(row);
    return { kind: "sent" };
  };

  return {
    subscribe,

    async confirm(token): Promise<ConfirmResult> {
      const t = now();
      const s = await deps.settings();
      const check = await checkConfirmToken(deps.secret, token, t, s.pendingDeleteHours);
      if (!check.ok && check.reason === "invalid") return { kind: "invalid" };
      const id = check.ok ? check.subscriberId : await expiredId(deps.secret, token, t);
      const row = id === null ? null : await byId(id);
      if (row === null || row.status === "unsubscribed") return { kind: "invalid" };
      const day = nextEdition("daily", t, s) === "today" ? "today" : "tomorrow";
      let confirmed = row;
      if (row.status === "pending") {
        if (!check.ok) return { kind: "expired", token, address: row.email };
        const after = await update(row.id, { status: "confirmed", confirmedAt: t });
        if (after === null) return { kind: "invalid" };
        confirmed = after;
      } else if (!check.ok) {
        // Confirmed already, by an old link: say so, but no subscriber token.
        return { kind: "already", address: row.email, first: { day, time: s.mailSendTime } };
      }
      return {
        kind: "confirmed",
        subscriber: await view(confirmed),
        first: { day, time: s.mailSendTime },
      };
    },

    async confirmAgain(token) {
      const t = now();
      const { pendingDeleteHours } = await deps.settings();
      const check = await checkConfirmToken(deps.secret, token, t, pendingDeleteHours);
      const id = check.ok ? check.subscriberId : await expiredId(deps.secret, token, t);
      const row = id === null ? null : await byId(id);
      if (row === null || row.status !== "pending") return { kind: "invalid" };
      confirmMail(row);
      return { kind: "sent", address: row.email };
    },

    async weekly(token, from) {
      const row = await managed(token);
      if (row === null) return { kind: "invalid" };
      // An email's link (a GET, maybe a link scanner's) never subscribes
      // again: an unsubscribed reader stays so, and sees the unsubscribed page.
      if (from === "link" && row.status !== "confirmed") return answer(row);
      return answer(await update(row.id, { status: "confirmed", edition: "weekly" }));
    },

    async daily(token, from) {
      const row = await managed(token);
      if (row === null) return { kind: "invalid" };
      if (from === "link" && row.status !== "confirmed") return answer(row);
      return answer(await update(row.id, { status: "confirmed", edition: "morning" }));
    },

    async save(token, choice: SubscriptionChoice) {
      const row = await managed(token);
      const lang = LanguageSchema.safeParse(choice.language);
      if (row === null || !lang.success) return { kind: "invalid" };
      if (choice.edition === "none") {
        return answer(
          await update(row.id, {
            status: "unsubscribed",
            ...storedLanguage(lang.data),
            unsubscribedAt: row.status === "unsubscribed" ? row.unsubscribedAt : now(),
          }),
        );
      }
      if (choice.edition !== "daily" && choice.edition !== "weekly") return { kind: "invalid" };
      return answer(
        await update(row.id, {
          status: "confirmed",
          edition: toStored(choice.edition),
          ...storedLanguage(lang.data),
        }),
      );
    },

    async undo(token) {
      const row = await managed(token);
      if (row === null) return { kind: "invalid" };
      // After unsubscribing: subscribed again to the edition they had.
      if (row.status === "unsubscribed")
        return answer(await update(row.id, { status: "confirmed" }));
      const other = toEdition(row.edition) === "weekly" ? "daily" : "weekly";
      return answer(await update(row.id, { edition: toStored(other) }));
    },

    async unsubscribe(token) {
      const row = await tokenRow(token);
      if (row === null) return { kind: "invalid" };
      if (row.status === "unsubscribed") return answer(row);
      return answer(await update(row.id, { status: "unsubscribed", unsubscribedAt: now() }));
    },

    async recipients(edition) {
      const rows = await db
        .select({ email: subscribers.email })
        .from(subscribers)
        .where(
          and(
            eq(subscribers.status, "confirmed"),
            eq(subscribers.edition, edition),
            isNull(subscribers.stoppedAt),
          ),
        )
        .orderBy(subscribers.email);
      return rows.map((r) => r.email);
    },
  };
}

/**
 * The subscriber an expired confirm token names. `checkConfirmToken` has
 * checked its signature already (it said `expired`, not `invalid`); this
 * reads the id back by checking it again an instant after it was made.
 */
async function expiredId(secret: string, token: string, now: number): Promise<string | null> {
  const made = Number.parseInt(token.split(".")[1] ?? "", 36);
  if (!Number.isFinite(made) || made > now) return null;
  // Any life will do: the token is read at the instant it was made.
  const check = await checkConfirmToken(secret, token, made, 1);
  return check.ok ? check.subscriberId : null;
}
