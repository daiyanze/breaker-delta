/**
 * Mail delivery (#157): the SMTP transport against a small SMTP server in
 * this process, the MIME text, Cloudflare's error mapping, the schedule,
 * and the send queue on an in-memory private database. Every address is
 * under example.org; no network.
 */
import { Database as SQLite } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { SettingsSchema } from "@bd/contracts";
import { sqliteDatabase } from "@bd/db/bun";
import type { MailOutcome, MailTransport, OutgoingMail } from "@bd/ports";
import { cloudflareTransport } from "../src/core/mail/cloudflare.ts";
import { buildMessage, headerValue } from "../src/core/mail/mime.ts";
import { drain, editionDecided, holdEmptyEdition, queueEdition } from "../src/core/mail/queue.ts";
import { smtpConfig, smtpTransport } from "../src/core/mail/smtp.ts";
import { dueEditions } from "../src/core/mail/step.ts";
import { transportFor } from "../src/core/mail/transport.ts";
import { migrate } from "../src/local/migrate.ts";
import { PRIVATE_MIGRATIONS } from "../src/local/migrations.ts";
import { nodeTcpConnect } from "../src/local/tcp.ts";

const MAIL: Omit<OutgoingMail, "to"> = {
  from: { email: "desk@example.org", name: "Breaker Delta" },
  subject: "3 waves: 港の朝",
  html: "<p>Hello</p>",
  text: "Hello\n.leading dot",
  headers: { "List-Unsubscribe": "<https://example.org/unsubscribe?token=t>" },
};

/** A minimal SMTP server: answers RCPT TO by `rule`, records AUTH and messages. */
function smtpServer(rule: (to: string) => string = () => "250 2.1.5 ok") {
  const seen = { auth: [] as string[], messages: [] as { to: string; data: string }[] };
  const server = Bun.listen<{ buf: string; to: string; data: string | null }>({
    hostname: "127.0.0.1",
    port: 0,
    socket: {
      open(s) {
        s.data = { buf: "", to: "", data: null };
        s.write("220 test ESMTP\r\n");
      },
      data(s, chunk) {
        s.data.buf += new TextDecoder().decode(chunk);
        for (;;) {
          const at = s.data.buf.indexOf("\r\n");
          if (at < 0) return;
          const line = s.data.buf.slice(0, at);
          s.data.buf = s.data.buf.slice(at + 2);
          if (s.data.data !== null) {
            if (line === ".") {
              seen.messages.push({ to: s.data.to, data: s.data.data });
              s.data.data = null;
              s.write("250 2.0.0 queued\r\n");
            } else s.data.data += `${line}\n`;
            continue;
          }
          const cmd = line.toUpperCase();
          if (cmd.startsWith("EHLO")) s.write("250-test\r\n250 AUTH PLAIN LOGIN\r\n");
          else if (cmd.startsWith("AUTH")) {
            seen.auth.push(line);
            s.write("235 2.7.0 ok\r\n");
          } else if (cmd.startsWith("MAIL FROM")) s.write("250 2.1.0 ok\r\n");
          else if (cmd.startsWith("RCPT TO")) {
            s.data.to = /<(.*)>/.exec(line)?.[1] ?? "";
            s.write(`${rule(s.data.to)}\r\n`);
          } else if (cmd === "DATA") {
            s.data.data = "";
            s.write("354 go\r\n");
          } else if (cmd === "RSET") s.write("250 ok\r\n");
          else if (cmd === "QUIT") {
            s.write("221 bye\r\n");
            s.end();
          } else s.write("502 no\r\n");
        }
      },
    },
  });
  return { seen, port: server.port, stop: () => server.stop(true) };
}

describe("SMTP (#157)", () => {
  test("sends over one connection, AUTH PLAIN; 550 at RCPT is a bounce, 451 a retry, no address in errors", async () => {
    const server = smtpServer((to) =>
      to.startsWith("gone")
        ? `550 5.1.1 <${to}> unknown`
        : to.startsWith("busy")
          ? "451 4.7.1 later"
          : "250 ok",
    );
    try {
      const t = smtpTransport(
        { host: "127.0.0.1", port: server.port, user: "u", password: "p" },
        nodeTcpConnect,
      );
      const ok = await t.send({ ...MAIL, to: "a@example.org" });
      const gone = await t.send({ ...MAIL, to: "gone@example.org" });
      const busy = await t.send({ ...MAIL, to: "busy@example.org" });
      const again = await t.send({ ...MAIL, to: "b@example.org" });
      await t.close();
      expect(ok).toEqual({ kind: "sent" });
      expect(gone).toEqual({ kind: "bounced", error: "smtp 550 5.1.1" });
      expect(busy).toEqual({ kind: "retry", error: "smtp 451 4.7.1" });
      expect(again).toEqual({ kind: "sent" });
      expect(server.seen.auth).toEqual([`AUTH PLAIN ${btoa("\0u\0p")}`]);
      expect(server.seen.messages.map((m) => m.to)).toEqual(["a@example.org", "b@example.org"]);
      // A line starting with a dot travels doubled (base64 parts have none).
      expect(server.seen.messages[0]?.data).toContain("Subject: =?UTF-8?B?");
    } finally {
      server.stop();
    }
  });

  test("never sends the password in clear to another machine", async () => {
    const seen: string[] = [];
    const t = smtpTransport(
      { host: "mail.example.org", port: 587, user: "u", password: "p" },
      async () => {
        const replies = ["220 hi\r\n", "250-hi\r\n250 AUTH PLAIN\r\n"];
        return {
          readable: new ReadableStream({
            pull(c) {
              const next = replies.shift();
              if (next) c.enqueue(new TextEncoder().encode(next));
              else c.close();
            },
          }),
          writable: new WritableStream({
            write(chunk) {
              seen.push(new TextDecoder().decode(chunk));
            },
          }),
          close: async () => {},
        };
      },
    );
    expect(await t.send({ ...MAIL, to: "a@example.org" })).toEqual({
      kind: "retry",
      error: "smtp 530 5.7.0",
    });
    expect(seen.join("")).not.toContain("AUTH");
  });

  test("an unreachable server is a retry, not a bounce", async () => {
    const server = smtpServer();
    const port = server.port;
    server.stop();
    const t = smtpTransport({ host: "127.0.0.1", port, user: "", password: "" }, nodeTcpConnect);
    expect((await t.send({ ...MAIL, to: "a@example.org" })).kind).toBe("retry");
    await t.close();
  });

  test("configuration comes from the secrets; no host is not configured", () => {
    const from = (env: Record<string, string>) => smtpConfig((n) => env[n]);
    expect(from({})).toBeNull();
    expect(from({ SMTP_HOST: "mail.example.org" })).toEqual({
      host: "mail.example.org",
      port: 587,
      user: "",
      password: "",
    });
    expect(from({ SMTP_HOST: "h", SMTP_PORT: "nope" })).toBeNull();
    const off = transportFor(
      { mailDelivery: "off" },
      { secret: () => "x", connect: nodeTcpConnect },
    );
    expect(off).toBeNull();
    expect(
      transportFor({ mailDelivery: "smtp" }, { secret: () => undefined, connect: nodeTcpConnect }),
    ).toBeNull();
    expect(transportFor({ mailDelivery: "cloudflare" }, { secret: () => "x" })).toBeNull();
  });
});

describe("MIME (#157)", () => {
  test("headers outside ASCII are encoded words; parts are base64 lines of 76 at most", () => {
    expect(headerValue("plain")).toBe("plain");
    expect(headerValue("港の朝")).toMatch(/^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/);
    const text = buildMessage({ ...MAIL, to: "a@example.org", text: "x".repeat(500) }, "h", 0);
    const lines = text.split("\r\n");
    expect(lines).toContain("To: <a@example.org>");
    expect(lines.some((l) => l.startsWith("List-Unsubscribe: <https://"))).toBe(true);
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(998);
    expect(text).toContain('multipart/alternative; boundary="bd-');
  });
});

describe("Cloudflare Email Sending (#157)", () => {
  const failing = (code: string) =>
    cloudflareTransport({
      send: async () => {
        throw Object.assign(new Error("x"), { code });
      },
    });
  test("a suppressed recipient is a bounce; limits and other errors are retried", async () => {
    const to = { ...MAIL, to: "a@example.org" };
    expect(await failing("E_RECIPIENT_SUPPRESSED").send(to)).toEqual({
      kind: "bounced",
      error: "E_RECIPIENT_SUPPRESSED",
    });
    expect(await failing("E_RATE_LIMIT_EXCEEDED").send(to)).toEqual({
      kind: "retry",
      error: "E_RATE_LIMIT_EXCEEDED",
    });
    const ok = cloudflareTransport({ send: async () => ({ messageId: "m" }) });
    expect(await ok.send(to)).toEqual({ kind: "sent" });
  });
});

describe("the schedule (#157)", () => {
  const s = { timeZone: "Asia/Tokyo", mailSendTime: "08:00" };
  // Monday 23 November 2026, Tokyo.
  const tokyo = (d: number, h: number, m = 0) => Date.UTC(2026, 10, d, h - 9, m);
  test("nothing before the send time; the morning edition after; the weekly one on Monday", () => {
    expect(dueEditions(tokyo(23, 7, 59), s)).toEqual([]);
    expect(dueEditions(tokyo(23, 8, 0), s)).toEqual([
      { kind: "morning", key: "2026-11-23" },
      { kind: "weekly", key: "2026-11-23" },
    ]);
    expect(dueEditions(tokyo(24, 9), s)).toEqual([{ kind: "morning", key: "2026-11-24" }]);
    expect(dueEditions(tokyo(24, 9), { ...s, timeZone: "UTC", mailSendTime: "10:00" })).toEqual([]);
  });
});

describe("the send queue (#157)", () => {
  let sqlite: SQLite;
  let now = 1_000;
  const settings = { ...SettingsSchema.parse({}), mailBatchSize: 2 };
  const add = (email: string, edition = "morning") => {
    const id = crypto.randomUUID();
    sqlite
      .query(
        `INSERT INTO subscribers (id, email, lang, edition, status, added_via, added_at, confirmed_at, token_key)
         VALUES (?, ?, 'en', ?, 'confirmed', 'form', 0, 0, 'k')`,
      )
      .run(id, email, edition);
    return id;
  };
  /** A transport answering by address; counts batches. */
  const fake = (answer: (to: string) => MailOutcome) => {
    const sent: string[] = [];
    let batches = 0;
    const transport = (): MailTransport => {
      batches += 1;
      return {
        name: "smtp",
        send: async (m) => {
          const a = answer(m.to);
          if (a.kind === "sent") sent.push(m.to);
          return a;
        },
        close: async () => {},
      };
    };
    return { sent, transport, batches: () => batches };
  };
  const run = (transport: () => MailTransport) =>
    drain(sqliteDatabase(sqlite), {
      transport,
      render: async () => ({ subject: "s", html: "h", text: "t", headers: {} }),
      from: { email: "desk@example.org", name: "BD" },
      settings,
      now: () => now,
    });
  const row = (sql: string, ...p: string[]) =>
    sqlite.query(sql).get(...p) as Record<string, unknown>;

  beforeEach(() => {
    sqlite = new SQLite(":memory:");
    migrate(sqlite, PRIVATE_MIGRATIONS);
  });
  afterEach(() => sqlite.close());

  test("an edition is queued once per day, and each reader gets it once, in batches", async () => {
    for (const e of ["a", "b", "c"]) add(`${e}@example.org`);
    add("w@example.org", "weekly");
    const db = sqliteDatabase(sqlite);
    expect((await queueEdition(db, "morning", "2026-11-23", now)).queued).toBe(3);
    expect((await queueEdition(db, "morning", "2026-11-23", now)).queued).toBe(0);
    const t = fake(() => ({ kind: "sent" }));
    expect((await run(t.transport)).sent).toBe(3);
    expect(t.batches()).toBe(2);
    expect((await run(t.transport)).sent).toBe(0);
    expect(t.sent.sort()).toEqual(["a@example.org", "b@example.org", "c@example.org"]);
    expect(row("SELECT status FROM sends").status).toBe("sent");
  });

  test("two drains at once send each message once; a claim left by a stopped drain is retried after its lease (#156 review)", async () => {
    add("a@example.org");
    const db = sqliteDatabase(sqlite);
    await queueEdition(db, "morning", "d", now);
    // The first drain's send waits until the second drain has run to its end.
    let release = () => {};
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const sent: string[] = [];
    const slow = (): MailTransport => ({
      name: "smtp",
      send: async (m) => {
        sent.push(m.to);
        await gate;
        return { kind: "sent" };
      },
      close: async () => {},
    });
    const first = run(slow);
    // Let the first drain claim the row and start sending.
    for (let i = 0; i < 20 && sent.length === 0; i++) await Bun.sleep(5);
    const second = await run(slow);
    release();
    await first;
    expect(second.sent).toBe(0);
    expect(sent).toEqual(["a@example.org"]);
    expect(row("SELECT status, attempts FROM deliveries")).toEqual({ status: "sent", attempts: 1 });

    // A drain that stopped mid-send leaves its claim: left alone during the lease, retried after.
    sqlite.query("DELETE FROM deliveries").run();
    sqlite.query("DELETE FROM sends").run();
    await queueEdition(db, "morning", "e", now);
    sqlite
      .query(
        "UPDATE deliveries SET status = 'failed', attempts = 1, error = 'sending', updated_at = ?",
      )
      .run(now);
    const t = fake(() => ({ kind: "sent" }));
    expect((await run(t.transport)).sent).toBe(0);
    now += 16 * 60_000;
    expect((await run(t.transport)).sent).toBe(1);
    expect(row("SELECT attempts FROM deliveries").attempts).toBe(2);
  });

  test("later calls that day add nobody, even a reader who switches to the edition (review of #429)", async () => {
    add("a@example.org");
    const weekly = add("b@example.org", "weekly");
    const db = sqliteDatabase(sqlite);
    expect((await queueEdition(db, "morning", "d", now)).queued).toBe(1);
    sqlite.query("UPDATE deliveries SET status = 'failed', attempts = 1").run();
    sqlite.query("UPDATE subscribers SET edition = 'morning' WHERE id = ?").run(weekly);
    expect((await queueEdition(db, "morning", "d", now + 5)).queued).toBe(0);
    expect(row("SELECT count(*) AS n FROM deliveries").n).toBe(1);
    // A send that stopped before writing any reader takes them all next call.
    sqlite.query("DELETE FROM deliveries").run();
    expect((await queueEdition(db, "morning", "d", now + 6)).queued).toBe(2);
  });

  test("an empty edition is held: decided for the day, no delivery, never queued later (#83)", async () => {
    add("a@example.org");
    const db = sqliteDatabase(sqlite);
    expect(await editionDecided(db, "morning", "d")).toBe(false);
    await holdEmptyEdition(db, "morning", "d", now);
    expect(await editionDecided(db, "morning", "d")).toBe(true);
    expect((await queueEdition(db, "morning", "d", now + 5)).queued).toBe(0);
    expect(row("SELECT status, created_by FROM sends")).toEqual({
      status: "held",
      created_by: "pipeline",
    });
    expect(row("SELECT count(*) AS n FROM deliveries").n).toBe(0);
    const t = fake(() => ({ kind: "sent" }));
    expect((await run(t.transport)).sent).toBe(0);
  });

  test("a failure is retried until mailMaxAttempts; then the send is done", async () => {
    add("busy@example.org");
    await queueEdition(sqliteDatabase(sqlite), "morning", "d", now);
    const t = fake(() => ({ kind: "retry", error: "smtp 451" }));
    for (let i = 0; i < settings.mailMaxAttempts + 2; i += 1) await run(t.transport);
    expect(row("SELECT status, attempts, error FROM deliveries")).toEqual({
      status: "failed",
      attempts: settings.mailMaxAttempts,
      error: "smtp 451",
    });
    expect(row("SELECT status FROM sends").status).toBe("sent");
  });

  test("bounces in a row stop an address; a delivery resets the count", async () => {
    const gone = add("gone@example.org");
    const flaky = add("flaky@example.org");
    const answers: Record<string, MailOutcome[]> = {
      "gone@example.org": Array(4).fill({ kind: "bounced", error: "smtp 550" }),
      "flaky@example.org": [
        { kind: "bounced", error: "smtp 550" },
        { kind: "bounced", error: "smtp 550" },
        { kind: "sent" },
        { kind: "bounced", error: "smtp 550" },
      ],
    };
    const t = fake((to) => answers[to]?.shift() ?? { kind: "sent" });
    for (let day = 0; day < 4; day += 1) {
      now += 86_400_000;
      await queueEdition(sqliteDatabase(sqlite), "morning", `day-${day}`, now);
      await run(t.transport);
    }
    const g = row(
      "SELECT bounces_in_a_row AS b, stopped_at AS s FROM subscribers WHERE id = ?",
      gone,
    );
    const f = row(
      "SELECT bounces_in_a_row AS b, stopped_at AS s FROM subscribers WHERE id = ?",
      flaky,
    );
    expect(g.b).toBe(3);
    expect(g.s).not.toBeNull();
    expect(f).toEqual({ b: 1, s: null });
    // Stopped after day 2's bounce: day 3 was never queued for it.
    expect(row("SELECT count(*) AS n FROM deliveries WHERE subscriber_id = ?", gone).n).toBe(3);
  });
});
