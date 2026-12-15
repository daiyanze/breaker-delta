/**
 * The subscription flow (#81): the pipeline's side, on an in-memory private
 * database with its migrations. Every address is under example.org.
 */
import { Database as SQLite } from "bun:sqlite";
import { beforeEach, describe, expect, test } from "bun:test";
import { SettingsSchema } from "@bd/contracts";
import { drizzleOver } from "@bd/db";
import { sqliteDatabase } from "@bd/db/bun";
import type { MailTransport, OutgoingMail, SubscribeRequest } from "@bd/ports";
import { checkConfirmToken, makeConfirmToken } from "../src/core/confirm-link.ts";
import { sendConfirmMail } from "../src/core/mail/confirm.ts";
import { forgetStep } from "../src/core/subscribe/forget.ts";
import {
  createSubscribeLimit,
  createSubscriptions,
  nextEdition,
  type SubscribeSettings,
} from "../src/core/subscribe/subscriptions.ts";
import { migrate } from "../src/local/migrate.ts";
import { PRIVATE_MIGRATIONS } from "../src/local/migrations.ts";
import { migratedDatabase } from "./helpers.ts";

const SECRET = "test-secret-not-a-real-one";
const HOUR = 3_600_000;
/** 05:07 UTC, 14:07 in Tokyo, on Thursday 19 November 2026. */
const START = Date.UTC(2026, 10, 19, 5, 7);

let sqlite: SQLite;
let now: number;
let settings: SubscribeSettings;
let flow: ReturnType<typeof createSubscriptions>;

beforeEach(() => {
  sqlite = new SQLite(":memory:");
  migrate(sqlite, PRIVATE_MIGRATIONS);
  now = START;
  const d = SettingsSchema.parse({});
  settings = {
    subscribeLimitPerHour: d.subscribeLimitPerHour,
    subscribeMinFillSeconds: d.subscribeMinFillSeconds,
    timeZone: d.timeZone,
    mailSendTime: d.mailSendTime,
    mailWeeklyDay: d.mailWeeklyDay,
    mailDelivery: "smtp",
    mailFromAddress: "desk@example.org",
    pendingDeleteHours: d.pendingDeleteHours,
  };
  flow = createSubscriptions({
    db: sqliteDatabase(sqlite),
    settings: async () => settings,
    clock: { now: () => now },
    secret: SECRET,
  });
});

interface Stored {
  id: string;
  email: string;
  status: string;
  edition: string;
  lang: string;
  script: string | null;
  added_via: string;
}

const row = (email: string) =>
  sqlite
    .query(
      "SELECT id, email, status, edition, lang, script, added_via FROM subscribers WHERE email = ?",
    )
    .get(email) as Stored | null;
const count = () =>
  (sqlite.query("SELECT count(*) AS n FROM subscribers").get() as { n: number }).n;

/** A person's post: the page was rendered a few seconds ago, the trap left empty. */
const post = (email: string, extra: Partial<SubscribeRequest> = {}) =>
  flow.subscribe({
    email,
    lang: "en",
    client: "client-1",
    trap: "",
    since: now - 5000,
    ...extra,
  });

async function confirmed(email: string) {
  await post(email);
  const r = row(email);
  if (r === null) throw new Error("not stored");
  const answer = await flow.confirm(await makeConfirmToken(SECRET, r.id, now));
  if (answer.kind !== "confirmed") throw new Error(answer.kind);
  return answer.subscriber.token;
}

describe("subscribe (issue 81)", () => {
  test("a new address is stored pending, daily, in the page's language, from the form", async () => {
    expect(await post("  Reader@Example.org ", { lang: "ja" })).toEqual({ kind: "sent" });
    expect(row("reader@example.org")).toMatchObject({
      status: "pending",
      edition: "morning",
      lang: "ja",
      added_via: "form",
    });
  });

  test("Traditional Chinese is stored as zh with script Hant, and read back as zh-Hant (ADR 0032)", async () => {
    expect(await post("hant@example.org", { lang: "zh-Hant" })).toEqual({ kind: "sent" });
    expect(row("hant@example.org")).toMatchObject({ lang: "zh", script: "Hant" });
    const token = await confirmed("hant2@example.org");
    const saved = await flow.save(token, { edition: "daily", language: "zh-Hant" });
    expect(saved).toMatchObject({ subscriber: { language: "zh-Hant" } });
    expect(row("hant2@example.org")).toMatchObject({ lang: "zh", script: "Hant" });
    await flow.save(token, { edition: "daily", language: "zh" });
    expect(row("hant2@example.org")).toMatchObject({ lang: "zh", script: null });
  });

  test("a valid address always gets the same answer: new, pending or confirmed", async () => {
    expect(await post("a@example.org")).toEqual({ kind: "sent" });
    expect(await post("a@example.org")).toEqual({ kind: "sent" });
    expect(row("a@example.org")?.status).toBe("pending");
    await confirmed("b@example.org");
    expect(await post("b@example.org")).toEqual({ kind: "sent" });
    expect(row("b@example.org")?.status).toBe("confirmed");
    expect(count()).toBe(2);
  });

  test("not an email address: invalid, nothing stored", async () => {
    for (const email of ["reader@example", "reader", "", "a b@example.org", "@example.org"]) {
      expect(await post(email)).toEqual({ kind: "invalid" });
    }
    expect(count()).toBe(0);
  });

  test("an unsubscribed address that subscribes again is pending until it confirms", async () => {
    const token = await confirmed("c@example.org");
    await flow.unsubscribe(token);
    expect(await post("c@example.org")).toEqual({ kind: "sent" });
    expect(row("c@example.org")?.status).toBe("pending");
  });

  test("a reader back from unsubscribed waits a full 48 hours again before the forget step deletes them (review of #445)", async () => {
    const token = await confirmed("back@example.org");
    now += 60 * 24 * HOUR;
    await flow.unsubscribe(token);
    now += 5 * 24 * HOUR;
    await post("back@example.org");
    const id = row("back@example.org")?.id as string;
    const content = migratedDatabase().db;
    const forget = (at: number) =>
      forgetStep(sqliteDatabase(sqlite)).run({
        slot: "20261207T0000",
        db: drizzleOver(content),
        now: () => at,
        outputs: new Map(),
      });
    expect(await forget(now + HOUR)).toEqual({ unsubscribedDeleted: 0, unconfirmedDeleted: 0 });
    const link = await makeConfirmToken(SECRET, id, now);
    now += 2 * HOUR;
    expect((await flow.confirm(link)).kind).toBe("confirmed");
  });
});

describe("bot check (issue 81)", () => {
  test("the trap filled in, or a post too soon after the page: sent, nothing stored", async () => {
    expect(await post("bot1@example.org", { trap: "Example Reader" })).toEqual({ kind: "sent" });
    expect(await post("bot2@example.org", { since: now - 1999 })).toEqual({
      kind: "sent",
    });
    expect(await post("bot3@example.org", { since: null })).toEqual({ kind: "sent" });
    expect(await post("bot4@example.org", { since: now + 60_000 })).toEqual({ kind: "sent" });
    expect(count()).toBe(0);
    expect(await post("person@example.org", { since: now - 2000 })).toEqual({
      kind: "sent",
    });
    expect(count()).toBe(1);
  });

  test("the time is the subscribeMinFillSeconds setting; 0 turns it off", async () => {
    settings = { ...settings, subscribeMinFillSeconds: 10 };
    await post("slow@example.org", { since: now - 9000 });
    expect(row("slow@example.org")).toBeNull();
    await post("slow@example.org", { since: now - 10_000 });
    expect(row("slow@example.org")?.status).toBe("pending");
    settings = { ...settings, subscribeMinFillSeconds: 0 };
    await post("quick@example.org", { since: now });
    expect(row("quick@example.org")?.status).toBe("pending");
  });
});

describe("rate limit (issue 81)", () => {
  test("a client's posts past subscribeLimitPerHour are refused and store nothing", async () => {
    settings = { ...settings, subscribeLimitPerHour: 3 };
    for (let i = 0; i < 3; i++) expect(await post(`r${i}@example.org`)).toEqual({ kind: "sent" });
    expect(await post("r3@example.org")).toEqual({ kind: "refused" });
    expect(row("r3@example.org")).toBeNull();
    // Another client has its own count.
    expect(await post("r4@example.org", { client: "client-2" })).toEqual({ kind: "sent" });
    // The next hour's window starts over.
    now = START - (START % HOUR) + HOUR;
    expect(await post("r5@example.org")).toEqual({ kind: "sent" });
    expect(count()).toBe(5);
  });

  test("a limit passed in holds across flows, as a Worker builds one per call (#82)", async () => {
    settings = { ...settings, subscribeLimitPerHour: 2 };
    const limit = createSubscribeLimit(() => now);
    const fresh = () =>
      createSubscriptions({
        db: sqliteDatabase(sqlite),
        settings: async () => settings,
        clock: { now: () => now },
        secret: SECRET,
        limit,
      });
    const form = (email: string) =>
      fresh().subscribe({ email, lang: "en", client: "client-1", trap: "", since: now - 5000 });
    expect(await form("l1@example.org")).toEqual({ kind: "sent" });
    expect(await form("l2@example.org")).toEqual({ kind: "sent" });
    expect(await form("l3@example.org")).toEqual({ kind: "refused" });
    expect(row("l3@example.org")).toBeNull();
  });

  test("bot posts and invalid addresses count too", async () => {
    settings = { ...settings, subscribeLimitPerHour: 2 };
    await post("x@example", {});
    await post("bot@example.org", { trap: "x" });
    expect(await post("late@example.org")).toEqual({ kind: "refused" });
  });
});

describe("confirm (issue 81, 48 hours)", () => {
  test("a link under 48 hours confirms; again, the same page; past 48 hours, expired", async () => {
    await post("d@example.org");
    const id = row("d@example.org")?.id as string;
    const old = await makeConfirmToken(SECRET, id, now - 49 * HOUR);
    const expired = await flow.confirm(old);
    expect(expired).toEqual({ kind: "expired", token: old, address: "d@example.org" });
    expect(row("d@example.org")?.status).toBe("pending");
    expect(await flow.confirmAgain(old)).toEqual({ kind: "sent", address: "d@example.org" });

    const good = await makeConfirmToken(SECRET, id, now - 47 * HOUR);
    const first = await flow.confirm(good);
    expect(first.kind).toBe("confirmed");
    expect(row("d@example.org")?.status).toBe("confirmed");
    // 14:07 in Tokyo, after 08:00: the first edition is tomorrow's.
    if (first.kind !== "confirmed") throw new Error();
    expect(first.first).toEqual({ day: "tomorrow", time: "08:00" });
    expect(first.subscriber).toMatchObject({ address: "d@example.org", edition: "daily" });
    expect(await flow.confirm(good)).toEqual(first);
    // A new link is for a pending address only.
    expect(await flow.confirmAgain(old)).toEqual({ kind: "invalid" });
    // The old link of a confirmed address says so, with no subscriber token.
    expect(await flow.confirm(old)).toEqual({
      kind: "already",
      address: "d@example.org",
      first: { day: "tomorrow", time: "08:00" },
    });
  });

  test("the link lives as long as pendingDeleteHours, not a fixed 48 hours", async () => {
    settings = { ...settings, pendingDeleteHours: 72 };
    await post("l@example.org");
    const id = row("l@example.org")?.id as string;
    expect(await flow.confirm(await makeConfirmToken(SECRET, id, now - 73 * HOUR))).toMatchObject({
      kind: "expired",
    });
    const late = await makeConfirmToken(SECRET, id, now - 71 * HOUR);
    expect((await flow.confirm(late)).kind).toBe("confirmed");
  });

  test("a link signed with another secret, or a subscriber token, changes nothing", async () => {
    await post("e@example.org");
    const id = row("e@example.org")?.id as string;
    expect(await flow.confirm(await makeConfirmToken("another", id, now))).toEqual({
      kind: "invalid",
    });
    expect(await flow.confirmAgain(await makeConfirmToken("another", id, now))).toEqual({
      kind: "invalid",
    });
    expect(await flow.confirm("made-up")).toEqual({ kind: "invalid" });
    expect(row("e@example.org")?.status).toBe("pending");
  });
});

describe("preferences (issue 81)", () => {
  test("weekly, save daily in another language, undo, then none unsubscribes", async () => {
    const token = await confirmed("f@example.org");
    const weekly = await flow.weekly(token, "link");
    expect(weekly).toMatchObject({ kind: "prefs", subscriber: { edition: "weekly" } });
    expect(row("f@example.org")?.edition).toBe("weekly");

    const daily = await flow.save(token, { edition: "daily", language: "ja" });
    expect(daily).toMatchObject({
      kind: "prefs",
      subscriber: { edition: "daily", language: "ja" },
    });
    expect(row("f@example.org")).toMatchObject({ edition: "morning", lang: "ja" });

    expect(await flow.undo(token)).toMatchObject({ subscriber: { edition: "weekly" } });
    expect(await flow.undo(token)).toMatchObject({ subscriber: { edition: "daily" } });

    const none = await flow.save(token, { edition: "none", language: "ja" });
    expect(none.kind).toBe("unsubscribed");
    expect(row("f@example.org")?.status).toBe("unsubscribed");
    // Undo after unsubscribing: subscribed again to the edition they had.
    expect(await flow.undo(token)).toMatchObject({ kind: "prefs" });
    expect(row("f@example.org")).toMatchObject({ status: "confirmed", edition: "morning" });
  });

  test("a made-up token, a confirm token, a bad edition or language: nothing changes", async () => {
    const token = await confirmed("g@example.org");
    const id = row("g@example.org")?.id as string;
    const confirm = await makeConfirmToken(SECRET, id, now);
    for (const t of ["made-up", confirm]) {
      expect(await flow.weekly(t, "button")).toEqual({ kind: "invalid" });
      expect(await flow.save(t, { edition: "none", language: "en" })).toEqual({ kind: "invalid" });
      expect(await flow.undo(t)).toEqual({ kind: "invalid" });
      expect(await flow.unsubscribe(t)).toEqual({ kind: "invalid" });
    }
    expect(await flow.save(token, { edition: "hourly", language: "en" })).toEqual({
      kind: "invalid",
    });
    expect(await flow.save(token, { edition: "weekly", language: "fr" })).toEqual({
      kind: "invalid",
    });
    expect(row("g@example.org")).toMatchObject({ status: "confirmed", edition: "morning" });
  });

  test("the weekly edition's next one: Monday, tomorrow on a Sunday, today on a Monday morning", () => {
    const tz = { timeZone: "Asia/Tokyo", mailSendTime: "08:00" };
    expect(nextEdition("weekly", START, tz)).toBe("weekday");
    // Sunday 22 November, 12:00 in Tokyo.
    expect(nextEdition("weekly", Date.UTC(2026, 10, 22, 3), tz)).toBe("tomorrow");
    // Monday 23 November, 07:00 and 09:00 in Tokyo.
    expect(nextEdition("weekly", Date.UTC(2026, 10, 22, 22), tz)).toBe("today");
    expect(nextEdition("weekly", Date.UTC(2026, 10, 23, 0), tz)).toBe("weekday");
    expect(nextEdition("daily", Date.UTC(2026, 10, 22, 22), tz)).toBe("today");
  });

  test("the weekly edition's next one follows mailWeeklyDay (#156 review)", () => {
    const wed = { timeZone: "Asia/Tokyo", mailSendTime: "08:00", mailWeeklyDay: 3 };
    // Monday 23 November, 07:00 in Tokyo: not today, not tomorrow.
    expect(nextEdition("weekly", Date.UTC(2026, 10, 22, 22), wed)).toBe("weekday");
    // Tuesday 24 November, 12:00; Wednesday 25 November, 07:00.
    expect(nextEdition("weekly", Date.UTC(2026, 10, 24, 3), wed)).toBe("tomorrow");
    expect(nextEdition("weekly", Date.UTC(2026, 10, 24, 22), wed)).toBe("today");
  });
});

describe("the weekly link after unsubscribing (issue 81, review of #425)", () => {
  test("a GET of the email's weekly link leaves an unsubscribed reader unsubscribed", async () => {
    const token = await confirmed("u@example.org");
    await flow.unsubscribe(token);
    expect(await flow.weekly(token, "link")).toMatchObject({
      kind: "unsubscribed",
      subscriber: { address: "u@example.org" },
    });
    expect(row("u@example.org")).toMatchObject({ status: "unsubscribed", edition: "morning" });
    expect(await flow.recipients("weekly")).toEqual([]);
    expect(await flow.recipients("morning")).toEqual([]);
  });

  test("the unsubscribed page's button (a POST) subscribes again, weekly", async () => {
    const token = await confirmed("v@example.org");
    await flow.unsubscribe(token);
    expect(await flow.weekly(token, "button")).toMatchObject({
      kind: "prefs",
      subscriber: { edition: "weekly" },
    });
    expect(row("v@example.org")).toMatchObject({ status: "confirmed", edition: "weekly" });
    expect(await flow.recipients("weekly")).toEqual(["v@example.org"]);
  });

  test("the link switches a subscription that is on now", async () => {
    const token = await confirmed("w@example.org");
    expect((await flow.weekly(token, "link")).kind).toBe("prefs");
    expect(row("w@example.org")?.edition).toBe("weekly");
  });
});

describe("the confirmation email (issue 81)", () => {
  let mailed: string[];
  /** The sends run in the background: let them start. */
  const settle = () => new Promise((r) => setTimeout(r, 0));
  const withSpy = (send: () => Promise<void> = async () => {}) => {
    mailed = [];
    flow = createSubscriptions({
      db: sqliteDatabase(sqlite),
      settings: async () => settings,
      clock: { now: () => now },
      secret: SECRET,
      sendConfirm: (reader) => {
        mailed.push(reader.email);
        return send();
      },
    });
  };

  test("a new address, a pending one posted again and a returning one are each mailed", async () => {
    withSpy();
    await post("a@example.org");
    await settle();
    expect(mailed).toEqual(["a@example.org"]);
    await post("a@example.org");
    await settle();
    expect(mailed).toEqual(["a@example.org", "a@example.org"]);
    const token = await confirmed("b@example.org");
    await flow.unsubscribe(token);
    mailed = [];
    await post("b@example.org");
    await settle();
    expect(mailed).toEqual(["b@example.org"]);
    expect(row("b@example.org")?.status).toBe("pending");
  });

  test("a confirmed address, a bot post and a post over the limit are not mailed", async () => {
    withSpy();
    await confirmed("c@example.org");
    await settle();
    mailed = [];
    expect(await post("c@example.org")).toEqual({ kind: "sent" });
    await post("bot@example.org", { trap: "x" });
    await post("bot2@example.org", { since: now - 100 });
    await settle();
    expect(mailed).toEqual([]);
  });

  test("the answer never waits for the send: a send that never ends still answers sent", async () => {
    withSpy(() => new Promise<void>(() => {}));
    expect(await post("e@example.org")).toEqual({ kind: "sent" });
    const id = row("e@example.org")?.id as string;
    const old = await makeConfirmToken(SECRET, id, now - 49 * HOUR);
    expect(await flow.confirmAgain(old)).toEqual({ kind: "sent", address: "e@example.org" });
    await settle();
    expect(mailed).toEqual(["e@example.org", "e@example.org"]);
  });

  test("the send is handed to background, so a Worker can keep it alive (#82)", async () => {
    const handed: Promise<void>[] = [];
    flow = createSubscriptions({
      db: sqliteDatabase(sqlite),
      settings: async () => settings,
      clock: { now: () => now },
      secret: SECRET,
      sendConfirm: async () => {},
      background: (work) => handed.push(work),
    });
    await post("f@example.org");
    await confirmed("g@example.org");
    expect(handed).toHaveLength(2);
    await Promise.all(handed);
  });

  test("send a new link mails again; a failed send still answers sent", async () => {
    withSpy(async () => {
      throw new Error("smtp down");
    });
    expect(await post("d@example.org")).toEqual({ kind: "sent" });
    await settle();
    expect(mailed).toEqual(["d@example.org"]);
    const id = row("d@example.org")?.id as string;
    const old = await makeConfirmToken(SECRET, id, now - 49 * HOUR);
    expect(await flow.confirmAgain(old)).toEqual({ kind: "sent", address: "d@example.org" });
    await settle();
    expect(mailed).toEqual(["d@example.org", "d@example.org"]);
  });
});

describe("sendConfirmMail (issue 81)", () => {
  const all = SettingsSchema.parse({ mailDelivery: "smtp", mailFromAddress: "desk@example.org" });
  const reader = { id: "sub-1", email: "r@example.org", lang: "ja" as const, tokenKey: "k1" };
  function transport() {
    const sent: OutgoingMail[] = [];
    let closed = 0;
    const t: MailTransport = {
      name: "smtp",
      send: async (m) => {
        sent.push(m);
        return { kind: "sent" };
      },
      close: async () => {
        closed++;
      },
    };
    return { sent, t, closed: () => closed };
  }

  test("one message in the reader's language with a 48-hour confirm link and an unsubscribe link", async () => {
    const { sent, t, closed } = transport();
    const outcome = await sendConfirmMail(reader, all, now, {
      transport: () => t,
      secret: SECRET,
      origin: "https://example.org",
    });
    expect(outcome).toEqual({ kind: "sent" });
    expect(sent).toHaveLength(1);
    expect(closed()).toBe(1);
    const m = sent[0] as OutgoingMail;
    expect(m.to).toBe("r@example.org");
    expect(m.from.email).toBe("desk@example.org");
    const link = /https:\/\/example\.org\/confirm\?token=([^"\s<]+)/.exec(m.text)?.[1];
    expect(link).toBeDefined();
    const read = await checkConfirmToken(
      SECRET,
      decodeURIComponent(link as string),
      now + 47 * HOUR,
      48,
    );
    expect(read).toEqual({ ok: true, subscriberId: "sub-1" });
    expect(m.headers?.["List-Unsubscribe"]).toStartWith("<https://example.org/unsubscribe?token=");
  });

  test("no sender address or no transport: nothing is sent", async () => {
    const { sent, t } = transport();
    const deps = { transport: () => t, secret: SECRET, origin: "https://example.org" };
    expect(await sendConfirmMail(reader, { ...all, mailFromAddress: "" }, now, deps)).toBeNull();
    expect(await sendConfirmMail(reader, all, now, { ...deps, transport: () => null })).toBeNull();
    expect(sent).toHaveLength(0);
  });
});

describe("mail delivery (issue 157)", () => {
  test("the weekly email's daily link switches a weekly reader back; never an unsubscribed one", async () => {
    const token = await confirmed("d@example.org");
    await flow.weekly(token, "link");
    expect((await flow.daily(token, "link")).kind).toBe("prefs");
    expect(row("d@example.org")?.edition).toBe("morning");
    await flow.unsubscribe(token);
    expect((await flow.daily(token, "link")).kind).toBe("unsubscribed");
    expect(row("d@example.org")?.status).toBe("unsubscribed");
  });

  test("with mail off a post stores nothing; readers already on the list keep their links", async () => {
    const token = await confirmed("e@example.org");
    settings = { ...settings, mailDelivery: "off" };
    expect(await post("f@example.org")).toEqual({ kind: "refused" });
    expect(row("f@example.org")).toBeNull();
    expect((await flow.weekly(token, "link")).kind).toBe("prefs");
  });

  test("a method without its credentials here stores nothing either (review of #429)", async () => {
    flow = createSubscriptions({
      db: sqliteDatabase(sqlite),
      settings: async () => settings,
      clock: { now: () => now },
      secret: SECRET,
      mailOn: () => false,
    });
    expect(await post("g@example.org")).toEqual({ kind: "refused" });
    expect(row("g@example.org")).toBeNull();
  });
});

describe("the subscriber's key (issue 81, ADR 0012)", () => {
  test("a new row has its own random key; the token is signed over it", async () => {
    await confirmed("k1@example.org");
    await confirmed("k2@example.org");
    const keys = sqlite.query("SELECT token_key AS k FROM subscribers").all() as { k: string }[];
    expect(keys.every((r) => r.k.length >= 16)).toBe(true);
    expect(new Set(keys.map((r) => r.k)).size).toBe(2);
  });

  test("a new key for one row revokes that subscriber's links only", async () => {
    const one = await confirmed("r1@example.org");
    const two = await confirmed("r2@example.org");
    sqlite.run("UPDATE subscribers SET token_key = 'replaced' WHERE email = 'r1@example.org'");
    expect(await flow.unsubscribe(one)).toEqual({ kind: "invalid" });
    expect(await flow.weekly(one, "button")).toEqual({ kind: "invalid" });
    expect(row("r1@example.org")?.status).toBe("confirmed");
    expect((await flow.unsubscribe(two)).kind).toBe("unsubscribed");
  });

  test("an older row with no key gets one on first use, and its token works", async () => {
    await post("old@example.org");
    sqlite.run("UPDATE subscribers SET token_key = '' WHERE email = 'old@example.org'");
    const id = row("old@example.org")?.id as string;
    const answer = await flow.confirm(await makeConfirmToken(SECRET, id, now));
    if (answer.kind !== "confirmed") throw new Error(answer.kind);
    const key = (sqlite.query("SELECT token_key AS k FROM subscribers").get() as { k: string }).k;
    expect(key).not.toBe("");
    expect((await flow.unsubscribe(answer.subscriber.token)).kind).toBe("unsubscribed");
  });
});

describe("unsubscribe (issue 81)", () => {
  test("one call unsubscribes; again is harmless", async () => {
    const token = await confirmed("h@example.org");
    expect(await flow.unsubscribe(token)).toMatchObject({
      kind: "unsubscribed",
      subscriber: { address: "h@example.org" },
    });
    expect(row("h@example.org")?.status).toBe("unsubscribed");
    expect((await flow.unsubscribe(token)).kind).toBe("unsubscribed");
    expect(row("h@example.org")?.status).toBe("unsubscribed");
  });
});

describe("recipients (issue 81: unconfirmed addresses receive no digest)", () => {
  test("confirmed only, by edition; never pending, unsubscribed or stopped", async () => {
    await post("pending@example.org");
    await confirmed("daily@example.org");
    const weekly = await confirmed("weekly@example.org");
    await flow.weekly(weekly, "link");
    const gone = await confirmed("gone@example.org");
    await flow.unsubscribe(gone);
    await confirmed("stopped@example.org");
    sqlite.run("UPDATE subscribers SET stopped_at = 1 WHERE email = 'stopped@example.org'");
    expect(await flow.recipients("morning")).toEqual(["daily@example.org"]);
    expect(await flow.recipients("weekly")).toEqual(["weekly@example.org"]);
  });
});
