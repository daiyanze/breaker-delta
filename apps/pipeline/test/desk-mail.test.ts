/**
 * The desk's Mail tab actions (#156): every action audited without the
 * address, the add limit and duplicates, add as confirmed only when asked,
 * hold and release, a send kept with its words, delete forgetting the
 * address and keeping the counts, and the domain check. In-memory
 * databases; every address under example.org; no network.
 */
import { Database as SQLite } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { sqliteDatabase } from "@bd/db/bun";
import type { Database, DeskEditor, DeskMail, MailOutcome, OutgoingMail } from "@bd/ports";
import { createDeskMail, nextEditionDay } from "../src/core/mail/desk.ts";
import { queueEdition } from "../src/core/mail/queue.ts";
import type { MailDeps } from "../src/core/mail/step.ts";
import { migrate } from "../src/local/migrate.ts";
import { PRIVATE_MIGRATIONS } from "../src/local/migrations.ts";
import { migratedDatabase, NOW } from "./helpers.ts";

const editor: DeskEditor = { id: "this-machine", method: "local" };

let priv: SQLite;
let content: SQLite;
let desk: DeskMail;
let sent: OutgoingMail[];
let work: Promise<unknown>[];
let dns: Record<string, string[]>;
let clock: number;
/** The most values one statement bound on the private database: D1 takes at most 100. */
let mostParams: number;

/** The private database, counting the values each statement binds. */
function counted(database: Database): Database {
  return new Proxy(database, {
    get(target, key) {
      const value = Reflect.get(target, key);
      if (typeof value !== "function") return value;
      return (sqlText: unknown, ...params: unknown[]) => {
        if (key !== "batch") mostParams = Math.max(mostParams, params.length);
        return value.call(target, sqlText, ...params);
      };
    },
  });
}

function make(withPrivate = true): DeskMail {
  const mail: MailDeps = {
    privateDb: counted(sqliteDatabase(priv)),
    contentDb: sqliteDatabase(content),
    transport: () => ({
      name: "smtp",
      async send(m: OutgoingMail): Promise<MailOutcome> {
        sent.push(m);
        return { kind: "sent" };
      },
      async close() {},
    }),
    secret: "s".repeat(32),
    origin: "http://localhost:8788",
    writerOutsideSettings: false,
  };
  return createDeskMail({
    mail: withPrivate ? mail : null,
    contentDb: sqliteDatabase(content),
    clock: { now: () => clock },
    secret: () => undefined,
    fetch: (async (input: string | URL | Request) => {
      const name = new URL(String(input)).searchParams.get("name") ?? "";
      const answers = (dns[name] ?? []).map((data) => ({ name, type: 16, data: `"${data}"` }));
      return Response.json({ Status: 0, Answer: answers });
    }) as typeof fetch,
    background: (p) => {
      work.push(p);
    },
  });
}

const audit = () =>
  content
    .query<{ editor: string; action: string; detail: string }, []>(
      "SELECT editor, action, detail FROM desk_audit ORDER BY id",
    )
    .all();

const add = (email: string, status = "confirmed", edition = "morning") =>
  priv
    .query(
      `INSERT INTO subscribers (id, email, lang, edition, status, added_via, added_at, confirmed_at, token_key)
       VALUES (?, ?, 'en', ?, ?, 'form', 0, 0, 'k')`,
    )
    .run(`sub-${email}`, email, edition, status);

const rows = () =>
  priv
    .query<{ email: string; status: string; added_via: string; added_by: string | null }, []>(
      "SELECT email, status, added_via, added_by FROM subscribers ORDER BY email",
    )
    .all();

beforeEach(() => {
  priv = new SQLite(":memory:");
  migrate(priv, PRIVATE_MIGRATIONS);
  content = migratedDatabase().sqlite;
  content
    .query("INSERT INTO settings (id, json, updated_at) VALUES (1, ?, 0)")
    .run(JSON.stringify({ mailDelivery: "smtp", mailFromAddress: "desk@example.org" }));
  sent = [];
  work = [];
  dns = {};
  clock = NOW;
  mostParams = 0;
  desk = make();
});
afterEach(async () => {
  // A test's confirmation emails finish before the next test's databases.
  await Promise.all(work);
  priv.close();
  content.close();
});

describe("adding by hand (#156)", () => {
  test("at most the limit, addresses already on the list skipped and listed, marked as the desk's", async () => {
    add("old@example.org");
    const emails = [
      "old@example.org",
      "not an address",
      "New0@example.org",
      ...Array.from({ length: 205 }, (_, i) => `new${i}@example.org`),
    ];
    const result = await desk.mailAdd(editor, {
      emails,
      edition: "morning",
      lang: "en",
      how: "confirm",
      asked: false,
    });
    expect(result.kind).toBe("added");
    if (result.kind !== "added") return;
    // The limit counts the addresses added: a repeat and a line that is not an address do not use it up.
    expect(result.skipped).toEqual(["old@example.org", "new0@example.org"]);
    expect(result.invalid).toEqual(["not an address"]);
    expect(result.added).toBe(200);
    expect(result.overLimit).toBe(5);
    expect(rows().filter((r) => r.email.startsWith("new"))).toHaveLength(200);
    expect(mostParams).toBeGreaterThan(0);
    expect(mostParams).toBeLessThanOrEqual(100);
    const fresh = rows().filter((r) => r.email.startsWith("new"));
    expect(fresh.every((r) => r.status === "pending" && r.added_via === "desk")).toBe(true);
    expect(fresh.every((r) => r.added_by === "this-machine")).toBe(true);
  });

  test("as confirmed only with the box ticked, and then without an email", async () => {
    const people = ["asked@example.org"];
    const refused = await desk.mailAdd(editor, {
      emails: people,
      edition: "weekly",
      lang: "ja",
      how: "confirmed",
      asked: false,
    });
    expect(refused.kind).toBe("not_asked");
    expect(rows()).toEqual([]);
    await desk.mailAdd(editor, {
      emails: people,
      edition: "weekly",
      lang: "ja",
      how: "confirmed",
      asked: true,
    });
    await Promise.all(work);
    expect(rows()).toEqual([
      {
        email: "asked@example.org",
        status: "confirmed",
        added_via: "desk",
        added_by: "this-machine",
      },
    ]);
    expect(sent).toEqual([]);
  });
});

describe("audit (#156)", () => {
  test("each action writes a row that names the editor and never the address", async () => {
    add("reader@example.org");
    await desk.mailHold(editor);
    await desk.mailRelease(editor);
    await desk.mailTestEdition(editor, "editor@example.org", "en");
    const draft = {
      template: "notice",
      to: "all" as const,
      subject: "Down tonight",
      versions: { en: { headline: "Down", message: "Back by nine." } },
    };
    await desk.mailTestDraft(editor, draft, "editor@example.org");
    await desk.mailSend(editor, draft);
    await desk.mailAdd(editor, {
      emails: ["hand-added@example.org"],
      edition: "morning",
      lang: "en",
      how: "confirm",
      asked: false,
    });
    const view = await desk.mailView();
    await desk.mailSaveDelivery(editor, {}, view.delivery.version);
    await desk.mailCheckDomain(editor);
    const person = await desk.mailFind(editor, "reader@example.org");
    expect(person?.email).toBe("reader@example.org");
    await desk.mailExportPerson(editor, person?.id ?? "");
    await desk.mailExportList(editor);
    await desk.mailDelete(editor, person?.id ?? "");
    // Refused actions are recorded too, with why and without the address.
    await desk.mailTestEdition(editor, "refused-to@example", "en");
    await desk.mailAdd(editor, {
      emails: ["refused-add@example.org"],
      edition: "morning",
      lang: "en",
      how: "confirmed",
      asked: false,
    });
    await desk.mailSend(editor, { ...draft, versions: { en: { headline: "", message: "" } } });
    await Promise.all(work);
    const actions = audit().map((r) => r.action);
    expect(actions).toEqual([
      "mail_hold",
      "mail_release",
      "mail_test_edition",
      "mail_test",
      "mail_send",
      "mail_add",
      "mail_delivery",
      "mail_domain_check",
      "mail_find",
      "mail_export_person",
      "mail_export_list",
      "mail_delete",
      "mail_test_edition",
      "mail_add",
      "mail_send",
    ]);
    expect(
      audit()
        .slice(-3)
        .map((r) => JSON.parse(r.detail).refused),
    ).toEqual(["invalid", "not_asked", "invalid"]);
    // No part of any address: no "@", and no local part, in any row.
    for (const row of audit()) {
      expect(row.detail).not.toContain("@");
      for (const local of ["reader", "hand-added", "refused-to", "refused-add"]) {
        expect(row.detail).not.toContain(local);
      }
      expect(row.editor).toBe("this-machine");
    }
  });
});

describe("export (#156 review)", () => {
  test("a cell that starts like a formula is kept as text in the CSV", async () => {
    for (const [i, email] of [
      "=1+2@example.org",
      "+a@example.org",
      "-b@example.org",
      "@c@example.org",
      "\td@example.org",
      "\re@example.org",
    ].entries()) {
      priv
        .query(
          `INSERT INTO subscribers (id, email, lang, edition, status, added_via, added_by, added_at, token_key)
           VALUES (?, ?, 'en', 'morning', 'confirmed', 'desk', ?, ?, 'k')`,
        )
        .run(`f${i}`, email, i === 0 ? "=HYPERLINK(1)" : "plain", i);
    }
    const csv = (await desk.mailExportList(editor)).body;
    const lines = csv.trim().split("\n").slice(1);
    expect(lines.map((l) => l.split(",")[0])).toEqual([
      "'=1+2@example.org",
      "'+a@example.org",
      "'-b@example.org",
      "'@c@example.org",
      "'\td@example.org",
      '"\'\re@example.org"',
    ]);
    expect(lines[0]?.split(",")[5]).toBe("'=HYPERLINK(1)");
    expect(lines[1]?.split(",")[5]).toBe("plain");
  });
});

describe("hold, send and delete (#156)", () => {
  test("a hold is a held send for the next edition, and release takes it away", async () => {
    await desk.mailHold(editor);
    expect((await desk.mailView()).next.held).toBe(true);
    expect((await desk.mailView()).sends.map((s) => s.status)).toContain("held");
    await desk.mailRelease(editor);
    expect((await desk.mailView()).next.held).toBe(false);
  });

  // Tokyo is the default time zone and 08:00 the default send time; NOW is 2026-11-19, a Thursday.
  const tokyo = (h: number, m: number) => Date.UTC(2026, 10, 19, h - 9, m);
  const sendRows = () =>
    priv
      .query<{ kind: string; edition_key: string; status: string; created_by: string | null }, []>(
        "SELECT kind, edition_key, status, created_by FROM sends ORDER BY edition_key, kind",
      )
      .all();

  test("release after the send time, before the run queued today, frees today's edition (#156 review)", async () => {
    add("reader@example.org");
    clock = tokyo(7, 50);
    await desk.mailHold(editor);
    expect(sendRows()).toEqual([
      { kind: "morning", edition_key: "2026-11-19", status: "held", created_by: "this-machine" },
    ]);
    clock = tokyo(8, 5);
    const before = (await desk.mailView()).next;
    expect([before.day, before.when, before.held]).toEqual(["2026-11-19", "today", true]);
    await desk.mailRelease(editor);
    expect(sendRows()).toEqual([]);
    const after = (await desk.mailView()).next;
    expect([after.day, after.held]).toEqual(["2026-11-19", false]);
    const run = await queueEdition(sqliteDatabase(priv), "morning", "2026-11-19", clock);
    expect(run.queued).toBe(1);
  });

  test("a hold after the send time, before the run queued today, holds today's edition (#156 review)", async () => {
    add("reader@example.org");
    clock = tokyo(8, 30);
    await desk.mailHold(editor);
    expect(sendRows().map((r) => [r.edition_key, r.status])).toEqual([["2026-11-19", "held"]]);
    const run = await queueEdition(sqliteDatabase(priv), "morning", "2026-11-19", clock);
    expect(run.queued).toBe(0);
    expect((await desk.mailView()).next.held).toBe(true);
  });

  test("once the run queued today, hold and release go to tomorrow's, and leave the run's own hold (#156 review)", async () => {
    add("reader@example.org");
    clock = tokyo(8, 30);
    await queueEdition(sqliteDatabase(priv), "morning", "2026-11-19", clock);
    const next = (await desk.mailView()).next;
    expect([next.day, next.when, next.held]).toEqual(["2026-11-20", "tomorrow", false]);
    await desk.mailHold(editor);
    expect(sendRows().map((r) => [r.edition_key, r.status])).toEqual([
      ["2026-11-19", "sending"],
      ["2026-11-20", "held"],
    ]);
    expect((await desk.mailView()).next.held).toBe(true);
    await desk.mailRelease(editor);
    expect(sendRows().map((r) => r.edition_key)).toEqual(["2026-11-19"]);

    // An empty edition the run held (#83) is decided: the desk's next is tomorrow, and release keeps it.
    priv.query("DELETE FROM deliveries").run();
    priv.query("DELETE FROM sends").run();
    priv
      .query(
        "INSERT INTO sends (id, kind, edition_key, status, created_by, created_at) VALUES ('e', 'morning', '2026-11-19', 'held', 'pipeline', 0)",
      )
      .run();
    expect((await desk.mailView()).next.day).toBe("2026-11-20");
    await desk.mailRelease(editor);
    expect(sendRows().map((r) => r.created_by)).toEqual(["pipeline"]);
  });

  test("the next edition is the next calendar day across a change of clocks", () => {
    // 2027-03-13 23:30 in New York; the clocks go forward that night.
    const at = Date.UTC(2027, 2, 14, 4, 30);
    const settings = { timeZone: "America/New_York", mailSendTime: "08:00" };
    expect(nextEditionDay(at, settings, true)).toEqual({
      day: "2027-03-14",
      when: "tomorrow",
      weekday: 0,
    });
    expect(nextEditionDay(at, settings, false).day).toBe("2027-03-13");
  });

  test("a send keeps its words, goes to the readers, and refuses a template's empty fields", async () => {
    add("one@example.org");
    add("two@example.org", "pending");
    const refused = await desk.mailSend(editor, {
      template: "correction",
      to: "all",
      subject: "Fix",
      versions: { en: { headline: "Fix", wrote: "", should: "Six." } },
    });
    expect(refused.kind).toBe("invalid");
    const ok = await desk.mailSend(editor, {
      template: "correction",
      to: "all",
      subject: "Fix",
      versions: { en: { headline: "Fix", wrote: "Nine.", should: "Six." } },
    });
    expect(ok.kind).toBe("ok");
    await Promise.all(work);
    const kept = priv.query<{ content: string }, []>("SELECT content FROM sends").get();
    expect(JSON.parse(kept?.content ?? "{}").versions.en.wrote).toBe("Nine.");
    expect(sent.map((m) => m.to)).toEqual(["one@example.org"]);
  });

  test("a field a reader's version leaves empty takes the English words (#156 review)", async () => {
    priv
      .query(
        `INSERT INTO subscribers (id, email, lang, edition, status, added_via, added_at, confirmed_at, token_key)
         VALUES ('zh1', 'zh@example.org', 'zh', 'morning', 'confirmed', 'form', 0, 0, 'k')`,
      )
      .run();
    const ok = await desk.mailSend(editor, {
      template: "notice",
      to: "all",
      subject: "Down tonight",
      versions: {
        en: { headline: "Down", message: "Back by nine." },
        zh: { headline: "今晚维护", message: "  " },
      },
    });
    expect(ok.kind).toBe("ok");
    await Promise.all(work);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.text).toContain("今晚维护");
    expect(sent[0]?.text).toContain("Back by nine.");
  });

  test("resume sending refuses an address that unsubscribed after it was paused (review of #442)", async () => {
    add("gone@example.org");
    priv
      .query("UPDATE subscribers SET bounces_in_a_row = 3, stopped_at = 1, status = 'unsubscribed'")
      .run();
    expect(await desk.mailResume(editor, "sub-gone@example.org")).toEqual({ kind: "not_paused" });
    const row = priv
      .query<{ stopped_at: number | null }, []>("SELECT stopped_at FROM subscribers")
      .get();
    expect(row?.stopped_at).toBe(1);
  });

  test("resume sending clears a pause and its bounces, for that address only, audited without it", async () => {
    add("paused@example.org");
    add("other@example.org");
    priv.query("UPDATE subscribers SET bounces_in_a_row = 3, stopped_at = 1").run();
    const state = () =>
      priv
        .query<{ email: string; stopped_at: number | null; bounces_in_a_row: number }, []>(
          "SELECT email, stopped_at, bounces_in_a_row FROM subscribers ORDER BY email",
        )
        .all();
    expect((await desk.mailView()).counts.paused).toBe(2);
    expect((await desk.mailFind(editor, "paused@example.org"))?.stopped).toBe(true);

    expect(await desk.mailResume(editor, "sub-paused@example.org")).toEqual({ kind: "resumed" });
    expect(state()).toEqual([
      { email: "other@example.org", stopped_at: 1, bounces_in_a_row: 3 },
      { email: "paused@example.org", stopped_at: null, bounces_in_a_row: 0 },
    ]);
    expect((await desk.mailFind(editor, "paused@example.org"))?.stopped).toBe(false);
    expect((await desk.mailView()).counts.paused).toBe(1);

    // Not paused, or no such id: nothing changes, and the refusal is recorded too.
    expect(await desk.mailResume(editor, "sub-paused@example.org")).toEqual({ kind: "not_paused" });
    expect(await desk.mailResume(editor, "nobody")).toEqual({ kind: "missing" });
    const rows = audit().filter((r) => r.action === "mail_resume");
    expect(rows.map((r) => JSON.parse(r.detail))).toEqual([
      { resumed: true },
      { refused: "not_paused" },
      { refused: "missing" },
    ]);
    for (const r of rows) {
      expect(r.detail).not.toContain("@");
      expect(r.detail).not.toContain("paused@");
      expect(r.editor).toBe("this-machine");
    }

    // Resumed, the address gets the next email; the one still paused does not.
    const ok = await desk.mailSend(editor, {
      template: "notice",
      to: "all",
      subject: "Back",
      versions: { en: { headline: "Back", message: "Words." } },
    });
    expect(ok.kind).toBe("ok");
    await Promise.all(work);
    expect(sent.map((m) => m.to)).toEqual(["paused@example.org"]);
  });

  test("resume sending without the private database is refused and recorded", async () => {
    const off = make(false);
    expect(await off.mailResume(editor, "sub-x")).toEqual({ kind: "missing" });
    expect(audit().map((r) => r.action)).toEqual(["mail_resume"]);
  });

  test("delete forgets the address and keeps the deliveries' counts", async () => {
    add("gone@example.org");
    priv
      .query(
        "INSERT INTO sends (id, kind, edition_key, subject, status, created_by, created_at) VALUES ('s1', 'morning', '2026-01-05', NULL, 'sent', NULL, 0)",
      )
      .run();
    priv
      .query(
        "INSERT INTO deliveries (send_id, subscriber_id, status, attempts, error, updated_at) VALUES ('s1', 'sub-gone@example.org', 'delivered', 1, NULL, 0)",
      )
      .run();
    expect((await desk.mailDelete(editor, "sub-gone@example.org")).kind).toBe("deleted");
    expect(rows()).toEqual([]);
    expect((await desk.mailView()).sends[0]?.delivered).toBe(1);
  });
});

describe("domain check (#156)", () => {
  test("names the TXT records to add, then passes once they exist", async () => {
    const failing = await desk.mailCheckDomain(editor);
    expect(failing.kind).toBe("checked");
    if (failing.kind !== "checked") return;
    const spf = failing.lines.find((l) => l.record === "spf");
    const dmarc = failing.lines.find((l) => l.record === "dmarc");
    expect(spf).toMatchObject({ ok: false, name: "example.org" });
    expect(spf?.add).toStartWith("v=spf1");
    expect(dmarc).toMatchObject({ ok: false, name: "_dmarc.example.org" });
    expect(dmarc?.add).toStartWith("v=DMARC1");
    expect(failing.lines.find((l) => l.record === "dkim")?.ok).toBeNull();
    dns = {
      "example.org": ["v=spf1 include:_spf.example.org ~all"],
      "_dmarc.example.org": ["v=DMARC1; p=none"],
    };
    const passing = await desk.mailCheckDomain(editor);
    if (passing.kind !== "checked") throw new Error(passing.kind);
    expect(passing.lines.filter((l) => l.record !== "dkim").every((l) => l.ok === true)).toBe(true);
  });
});

describe("domain check on Cloudflare Email Sending (#520)", () => {
  test("looks for SPF and DKIM on the cf-bounce subdomain Cloudflare adds", async () => {
    content
      .query("UPDATE settings SET json = ? WHERE id = 1")
      .run(JSON.stringify({ mailDelivery: "cloudflare", mailFromAddress: "news@example.org" }));
    const failing = await desk.mailCheckDomain(editor);
    if (failing.kind !== "checked") throw new Error(failing.kind);
    expect(failing.lines.find((l) => l.record === "spf")).toMatchObject({
      ok: false,
      name: "cf-bounce.example.org",
      add: "v=spf1 include:_spf.mx.cloudflare.net ~all",
    });
    expect(failing.lines.find((l) => l.record === "dkim")).toMatchObject({
      ok: false,
      name: "cf-bounce._domainkey.example.org",
    });
    dns = {
      "cf-bounce.example.org": ["v=spf1 include:_spf.mx.cloudflare.net ~all"],
      "cf-bounce._domainkey.example.org": ["v=DKIM1; h=sha256; k=rsa; p=abc"],
      "_dmarc.example.org": ["v=DMARC1; p=reject;"],
    };
    const passing = await desk.mailCheckDomain(editor);
    if (passing.kind !== "checked") throw new Error(passing.kind);
    expect(passing.lines.every((l) => l.ok === true)).toBe(true);
  });
});

describe("without a private database (#156)", () => {
  test("the view says unavailable and the actions do nothing", async () => {
    const none = make(false);
    expect((await none.mailView()).available).toBe(false);
    expect((await none.mailHold(editor)).kind).toBe("unavailable");
  });
});

describe("recent sends (#156 review)", () => {
  test("a message a drain is sending now is not counted as failed", async () => {
    priv.run(
      "INSERT INTO subscribers (id, email, lang, edition, status, added_via, added_at, confirmed_at, token_key) VALUES ('a', 'a@example.org', 'en', 'morning', 'confirmed', 'form', 0, 0, 'k')",
    );
    priv.run(
      "INSERT INTO sends (id, kind, subject, status, created_at, content) VALUES ('s1', 'notice', 'x', 'sending', 0, '{}')",
    );
    priv.run(
      "INSERT INTO deliveries (send_id, subscriber_id, status, attempts, error, updated_at) VALUES ('s1', 'a', 'failed', 1, 'sending', ?)",
      [clock],
    );
    const row = (await desk.mailView()).sends.find((s) => s.to === 1);
    expect(row?.failed).toBe(0);
  });
});
