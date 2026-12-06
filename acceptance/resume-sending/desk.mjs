// Helper (not a check) for the resume-sending checks, copied from
// acceptance/desk-mail/desk.mjs (the desk-mail sprint) with the parts this
// sprint needs added at the end. It runs under node.
//
// `launch()` starts local mode the way a self-hoster does
// (`bun apps/local/start.ts`): fixture sources, the fake model, no first-run
// wait (BD_SETUP=skip), free ports, a temporary data folder that `stop()`
// removes. A fake SMTP server listens on 127.0.0.1 and records every message
// it accepts; its address and a password made here are in the environment.
// Optionally the clock of local mode starts on a chosen day and the check
// moves it (`clock-preload.ts`, given as BUN_OPTIONS=--preload=<path>), and
// the check starts a run with the pipeline's `/__tick` (PROBE_TOKEN).
// Every address is under example.org. No network, no real secret.
//
// What the checks rely on, beyond the code as it is on this branch:
// - Mail settings keep the names they have now (`SettingsSchema`):
//   `mailDelivery` ("off" | "smtp" | "cloudflare"), `mailFromAddress`,
//   `mailFromName`, `mailSendTime` ("HH:MM"), `timeZone`. `launch()` turns
//   SMTP on by writing these into the settings row, as an editor would have.
// - SMTP's secrets are read from the environment (`SMTP_HOST`, `SMTP_PORT`,
//   `SMTP_USER`, `SMTP_PASSWORD`, or `SMTP_URL`), as #157 left them.
// - The private database is `private.sqlite` in the data folder, with the
//   `subscribers`, `sends` and `deliveries` tables of
//   packages/private-db/src/schema.ts; the desk's audit log is `desk_audit`
//   in `content.db`. Checks seed subscribers straight into the private
//   database and read rows back; they count audit rows, never their names.
// - The Mail tab is the desk's sixth tab, named by `t6` of
//   design/strings/desk-mail.json. Its six blocks have headings with the
//   approved strings (`nx`, `wr`, `ad`, `dl`, `rs`, `sb`); its fields,
//   choices and buttons carry the approved labels (a field is found by its
//   label, a button by its name). Where the strings file has no label, the
//   checks use the reviewed table's (design/strings/reviewed-tables.zh.md):
//   "We wrote", "It should say", "Greeting", "Sign-off", "Each of these
//   people asked to be added", "Release". A choice can be radio buttons or
//   a select; "asks once more" can be the browser's confirm dialog or a
//   second step on the page with a new button.
// - The domain check (criterion 10) asks DNS over HTTPS in the JSON form
//   Cloudflare and Google serve (`?name=<name>&type=TXT`, answers as
//   `application/dns-json`) at the URL in the environment variable
//   `MAIL_DNS_URL` when it is set. The checks run a fake one here.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer as createHttp } from "node:http";
import { createRequire } from "node:module";
import { createServer as createTcp } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, "../..");
process.chdir(ROOT);

const require = createRequire(join(ROOT, "apps/web/package.json"));
const { chromium } = require("playwright-core");

/** design/strings/desk-mail.json: the approved strings, { en, zh, ja }. */
export const STRINGS = JSON.parse(readFileSync("design/strings/desk-mail.json", "utf8"));
export const S = STRINGS.en;
/** Labels the strings file lacks, from design/strings/reviewed-tables.zh.md. */
export const R = {
  en: {
    wrote: "We wrote",
    should: "It should say",
    greeting: "Greeting",
    signoff: "Sign-off",
    asked: "Each of these people asked to be added",
    release: "Release",
    noticeTag: "A notice from the desk",
    correctionTag: "Correction",
    announceTag: "New at Breaker Delta",
  },
};
export const DESKTOP = { width: 1440, height: 1000 };
export const PHONE = { width: 390, height: 844 };
export const BLOCKS = ["nx", "wr", "ad", "dl", "rs", "sb"];
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

// ---------------------------------------------------------------- failure
export class CheckFailure extends Error {}
export function fail(message) {
  throw new CheckFailure(message);
}

const cleanups = [];
/** Runs `body`, prints its line on success, `FAIL: ...` otherwise; always cleans up. */
export async function main(body) {
  let line = null;
  let code = 1;
  try {
    line = await body();
    code = 0;
  } catch (err) {
    console.error(
      `FAIL: ${err instanceof CheckFailure ? err.message : (err?.stack ?? String(err))}`,
    );
  }
  for (const c of cleanups.reverse()) await Promise.resolve(c()).catch(() => {});
  if (code === 0) console.log(line);
  process.exit(code);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export { sleep };

let counter = 0;
/** A fresh address under example.org. */
export function address(tag) {
  counter += 1;
  return `reader-${tag}-${counter}-${randomBytes(3).toString("hex")}@example.org`;
}

export async function freePort() {
  const s = createTcp();
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const { port } = s.address();
  await new Promise((r) => s.close(r));
  return port;
}

// ------------------------------------------------------------- time zones
/** Epoch ms of a wall-clock time in `tz`. */
export function zoned(tz, y, m, d, hh, mm = 0) {
  let guess = Date.UTC(y, m - 1, d, hh, mm);
  for (let i = 0; i < 3; i++) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        hourCycle: "h23",
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
      })
        .formatToParts(guess)
        .map((p) => [p.type, p.value]),
    );
    const shown = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
    );
    guess += Date.UTC(y, m - 1, d, hh, mm) - shown;
  }
  return guess;
}
/** [y, m, d] of a day in `tz` at least `ahead` days from now whose weekday is `weekday` (0 Sunday). */
export function aDay(tz, weekday, ahead = 10) {
  for (let i = ahead; i < ahead + 8; i++) {
    const t = Date.now() + i * DAY;
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        year: "numeric",
        month: "numeric",
        day: "numeric",
        weekday: "short",
      })
        .formatToParts(t)
        .map((x) => [x.type, x.value]),
    );
    if (["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) === weekday) {
      return [Number(p.year), Number(p.month), Number(p.day)];
    }
  }
  throw new Error("no day found");
}

// -------------------------------------------------------------- fake SMTP
/** A fake SMTP server on 127.0.0.1: accepts everyone, records each message. */
export async function fakeSmtp() {
  const messages = [];
  const auth = [];
  const sockets = new Set();
  const b64 = (s) => Buffer.from(s, "base64").toString("utf8");
  const clean = (s) =>
    s
      .replace(/^[^:]*:\s*/, "")
      .trim()
      .replace(/^<|>.*$/g, "")
      .replace(/>$/, "")
      .toLowerCase();
  const server = createTcp((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => {});
    let buffer = "";
    let mode = "cmd";
    let from = "";
    let to = [];
    let data = [];
    let user = "";
    const say = (line) => socket.write(`${line}\r\n`);
    say("220 fake.example.org ESMTP check");
    const handle = (line) => {
      if (mode === "data") {
        if (line === ".") {
          messages.push({ from, to, raw: data.join("\n"), at: Date.now() });
          mode = "cmd";
          from = "";
          to = [];
          data = [];
          say("250 2.0.0 Queued");
        } else data.push(line.startsWith("..") ? line.slice(1) : line);
        return;
      }
      if (mode === "auth-plain") {
        const [, u = "", p = ""] = b64(line).split("\0");
        auth.push({ user: u, password: p });
        mode = "cmd";
        say("235 2.7.0 Authenticated");
        return;
      }
      if (mode === "auth-user") {
        user = b64(line);
        mode = "auth-pass";
        say("334 UGFzc3dvcmQ6");
        return;
      }
      if (mode === "auth-pass") {
        auth.push({ user, password: b64(line) });
        mode = "cmd";
        say("235 2.7.0 Authenticated");
        return;
      }
      const verb = (line.split(" ")[0] ?? "").toUpperCase();
      if (verb === "EHLO") {
        socket.write(
          "250-fake.example.org\r\n250-AUTH PLAIN LOGIN\r\n250-8BITMIME\r\n250-SIZE 10485760\r\n250 SMTPUTF8\r\n",
        );
      } else if (verb === "HELO") say("250 fake.example.org");
      else if (verb === "AUTH") {
        const [, kind = "", initial] = line.split(" ");
        if (kind.toUpperCase() === "PLAIN") {
          if (initial) {
            const [, u = "", p = ""] = b64(initial).split("\0");
            auth.push({ user: u, password: p });
            say("235 2.7.0 Authenticated");
          } else {
            mode = "auth-plain";
            say("334 ");
          }
        } else if (kind.toUpperCase() === "LOGIN") {
          if (initial) {
            user = b64(initial);
            mode = "auth-pass";
            say("334 UGFzc3dvcmQ6");
          } else {
            mode = "auth-user";
            say("334 VXNlcm5hbWU6");
          }
        } else say("504 5.5.4 Unrecognized authentication type");
      } else if (verb === "MAIL") {
        from = clean(line);
        to = [];
        say("250 2.1.0 OK");
      } else if (verb === "RCPT") {
        to.push(clean(line));
        say("250 2.1.5 OK");
      } else if (verb === "DATA") {
        if (to.length === 0) say("554 5.5.1 No valid recipients");
        else {
          mode = "data";
          data = [];
          say("354 End data with <CR><LF>.<CR><LF>");
        }
      } else if (verb === "RSET") {
        from = "";
        to = [];
        say("250 2.0.0 OK");
      } else if (verb === "NOOP") say("250 2.0.0 OK");
      else if (verb === "QUIT") {
        say("221 2.0.0 Bye");
        socket.end();
      } else say("502 5.5.2 Command not recognized");
    };
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      for (;;) {
        const at = buffer.indexOf("\n");
        if (at < 0) break;
        const line = buffer.slice(0, at).replace(/\r$/, "");
        buffer = buffer.slice(at + 1);
        handle(line);
      }
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return {
    port: server.address().port,
    messages,
    auth,
    /** Parsed messages one address got. */
    to: (rcpt) => messages.filter((m) => m.to.includes(rcpt.toLowerCase())).map(parseMail),
    async stop() {
      for (const s of sockets) s.destroy();
      await new Promise((r) => server.close(() => r()));
    },
  };
}

function decodeWords(value) {
  return value.replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=\s*/g, (_, _cs, enc, text) =>
    enc.toUpperCase() === "B"
      ? Buffer.from(text, "base64").toString("utf8")
      : Buffer.from(
          text
            .replace(/_/g, " ")
            .replace(/=([0-9A-Fa-f]{2})/g, (_m, h) => String.fromCharCode(Number.parseInt(h, 16))),
          "latin1",
        ).toString("utf8"),
  );
}
function splitPart(raw) {
  const at = raw.search(/\r?\n\r?\n/);
  const head = at < 0 ? raw : raw.slice(0, at);
  const body = at < 0 ? "" : raw.slice(at).replace(/^\r?\n\r?\n/, "");
  const headers = {};
  for (const line of head.replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return { headers, body };
}
function decodeBody(headers, body) {
  const enc = (headers["content-transfer-encoding"] ?? "").toLowerCase();
  if (enc === "base64") return Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
  if (enc === "quoted-printable") {
    const bytes = body
      .replace(/=\r?\n/g, "")
      .replace(/=([0-9A-Fa-f]{2})/g, (_m, h) => String.fromCharCode(Number.parseInt(h, 16)));
    return Buffer.from(bytes, "latin1").toString("utf8");
  }
  return body;
}
/** A raw message as { subject, from, headers, html, text }. */
export function parseMail(m) {
  const top = splitPart(m.raw);
  const out = {
    subject: decodeWords(top.headers.subject ?? ""),
    from: decodeWords(top.headers.from ?? ""),
    headers: top.headers,
    html: "",
    text: "",
    raw: m.raw,
    at: m.at,
  };
  const walk = (part) => {
    const type = (part.headers["content-type"] ?? "text/plain").toLowerCase();
    const boundary = /boundary="?([^";]+)"?/i.exec(part.headers["content-type"] ?? "")?.[1];
    if (type.startsWith("multipart/") && boundary) {
      for (const piece of part.body.split(`--${boundary}`).slice(1)) {
        if (piece.startsWith("--")) break;
        walk(splitPart(piece.replace(/^\r?\n/, "")));
      }
    } else if (type.startsWith("text/html")) out.html += decodeBody(part.headers, part.body);
    else if (type.startsWith("text/")) out.text += decodeBody(part.headers, part.body);
  };
  walk(top);
  return out;
}

// --------------------------------------------------------------- fake DoH
/**
 * A fake DNS-over-HTTPS JSON resolver. `records` maps a name (lower case, no
 * trailing dot) to its TXT strings; it can be changed while it runs.
 */
export async function fakeDoh(records = {}) {
  const asked = [];
  const server = createHttp((req, res) => {
    const u = new URL(req.url ?? "/", "http://x");
    const name = (u.searchParams.get("name") ?? "").toLowerCase().replace(/\.$/, "");
    const type = (u.searchParams.get("type") ?? "TXT").toUpperCase();
    asked.push({ name, type });
    const txt = type === "TXT" || type === "16" ? (state.records[name] ?? []) : [];
    res.setHeader("content-type", "application/dns-json");
    res.end(
      JSON.stringify({
        Status: txt.length > 0 ? 0 : 3,
        TC: false,
        RD: true,
        RA: true,
        AD: false,
        CD: false,
        Question: [{ name: `${name}.`, type: 16 }],
        ...(txt.length > 0
          ? { Answer: txt.map((t) => ({ name: `${name}.`, type: 16, TTL: 300, data: `"${t}"` })) }
          : {}),
      }),
    );
  });
  const state = { records };
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return {
    url: `http://127.0.0.1:${server.address().port}/dns-query`,
    asked,
    set(next) {
      state.records = next;
    },
    stop: () => new Promise((r) => server.close(() => r())),
  };
}

// -------------------------------------------------------------- databases
export function openDb(file, readonly = true) {
  const db = new DatabaseSync(file, { readOnly: readonly });
  db.exec("PRAGMA busy_timeout = 5000");
  return {
    all: (q, ...p) => db.prepare(q).all(...p),
    get: (q, ...p) => db.prepare(q).get(...p),
    run: (q, ...p) => db.prepare(q).run(...p),
    close: () => db.close(),
  };
}
function once(file, fn, readonly = true) {
  const db = openDb(file, readonly);
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

/** Every text value in every table of a SQLite file, as one string. */
export function allText(file) {
  if (!existsSync(file)) return "";
  return once(file, (db) => {
    const out = [];
    for (const { name } of db.all("SELECT name FROM sqlite_master WHERE type = 'table'")) {
      for (const row of db.all(`SELECT * FROM "${name}"`)) {
        for (const v of Object.values(row)) if (typeof v === "string") out.push(v);
      }
    }
    return out.join("\n");
  });
}

// ------------------------------------------------------------- local mode
/**
 * Starts local mode. Options:
 * - `method`: the desk's sign-in, "local" (default) or "password".
 * - `start`: epoch ms the clock of local mode starts at (default: real time).
 * - `mail`: turn SMTP on through the settings row (default true).
 * - `env`: more environment.
 */
export async function launch(options = {}) {
  const method = options.method ?? "local";
  const dataDir = mkdtempSync(join(tmpdir(), "bd-resume-sending-"));
  const smtp = await fakeSmtp();
  const smtpPassword = `pw-${randomBytes(12).toString("hex")}`;
  const probe = randomBytes(16).toString("hex");
  const password = method === "password" ? `desk-${randomBytes(10).toString("hex")}` : null;
  const [pipePort, webPort] = [await freePort(), await freePort()];
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(BD_|DESK_|SMTP_|MAIL_|BUN_OPTIONS)/.test(key)) delete env[key];
  }
  for (const key of ["PROBE_TOKEN", "REPORT_TOKEN", "READ_SOURCE", "FIXTURE_SET"]) delete env[key];
  Object.assign(env, {
    BD_DATA_DIR: dataDir,
    BD_SOURCES: "fixtures",
    BD_SETUP: "skip",
    BD_PORT: String(pipePort),
    BD_WEB_PORT: String(webPort),
    BD_TICK_SECONDS: "86400",
    MODEL_DRIVER: "fake",
    PROBE_TOKEN: probe,
    DESK_SIGN_IN: method,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(smtp.port),
    SMTP_USER: "bd-check",
    SMTP_PASSWORD: smtpPassword,
    SMTP_URL: `smtp://bd-check:${smtpPassword}@127.0.0.1:${smtp.port}`,
    MAIL_FROM: "desk@example.org",
    ...(password === null ? {} : { DESK_PASSWORD: password }),
    ...(options.start
      ? {
          BD_CHECK_CLOCK_START: String(options.start),
          BUN_OPTIONS: `--preload=${join(HERE, "clock-preload.ts")}`,
        }
      : {}),
    ...(options.env ?? {}),
  });
  const child = spawn("bun", ["apps/local/start.ts"], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  child.stdout.on("data", (c) => {
    output += c;
  });
  child.stderr.on("data", (c) => {
    output += c;
  });
  const stop = async () => {
    child.removeAllListeners("exit");
    if (child.exitCode === null && child.signalCode === null) {
      await new Promise((done) => {
        child.once("exit", done);
        child.kill("SIGKILL");
      });
    }
    await smtp.stop().catch(() => {});
    rmSync(dataDir, { recursive: true, force: true });
  };
  cleanups.push(stop);
  await new Promise((ok, no) => {
    const timer = setTimeout(
      () => no(new Error(`setup: local mode did not finish its first run:\n${output}`)),
      180000,
    );
    const poll = setInterval(() => {
      const ready = /\[local\] pipeline (\S+), site (\S+),/.test(output);
      const clock = !options.start || /\[check-clock\] \d+/.test(output);
      if (ready && clock && /\[pipeline\] tick (\{|failed)/.test(output)) {
        clearTimeout(timer);
        clearInterval(poll);
        ok();
      }
    }, 100);
    child.on("exit", (code) => {
      clearTimeout(timer);
      clearInterval(poll);
      no(new Error(`setup: local mode exited with ${code}:\n${output}`));
    });
  });
  const m = /\[local\] pipeline (\S+), site (\S+),/.exec(output);
  const clockPort = /\[check-clock\] (\d+)/.exec(output)?.[1] ?? null;
  const file = join(dataDir, "content.db");
  const privFile = join(dataDir, "private.sqlite");
  const local = {
    method,
    password,
    dataDir,
    file,
    privFile,
    smtp,
    smtpPassword,
    site: `http://127.0.0.1:${webPort}`,
    pipeline: m[1].replace("localhost", "127.0.0.1"),
    output: () => output,
    stop,
    sql: (q, ...p) => once(file, (db) => db.all(q, ...p)),
    psql: (q, ...p) => once(privFile, (db) => db.all(q, ...p)),
    /** Writes to the private database (seeding only). */
    prun: (q, ...p) => once(privFile, (db) => db.run(q, ...p), false),
    auditCount: () => Number(once(file, (db) => db.get("SELECT COUNT(*) AS n FROM desk_audit")).n),
    audit: (sinceCount = 0) =>
      once(file, (db) =>
        db.all("SELECT * FROM desk_audit ORDER BY id LIMIT -1 OFFSET ?", sinceCount),
      ),
    settings() {
      const row = once(file, (db) => db.get("SELECT json FROM settings ORDER BY id LIMIT 1"));
      return row ? JSON.parse(row.json) : {};
    },
    /** Writes keys into the settings row while local mode runs, as a saved edit would. */
    setSettings(patch) {
      once(
        file,
        (db) => {
          const row = db.get("SELECT id, json FROM settings ORDER BY id LIMIT 1");
          const json = JSON.stringify({ ...(row ? JSON.parse(row.json) : {}), ...patch });
          if (row) {
            db.run(
              "UPDATE settings SET json = ?, updated_at = ? WHERE id = ?",
              json,
              Date.now(),
              row.id,
            );
          } else {
            db.run(
              "INSERT INTO settings (id, json, updated_at) VALUES (1, ?, ?)",
              json,
              Date.now(),
            );
          }
        },
        false,
      );
    },
    /** Adds one subscriber straight into the private database; returns its id. */
    addSubscriber(email, o = {}) {
      const id = `sub-${randomBytes(6).toString("hex")}`;
      const status = o.status ?? "confirmed";
      const at = o.at ?? local.nowSync() - 20 * DAY;
      once(
        privFile,
        (db) =>
          db.run(
            `INSERT INTO subscribers (id, email, lang, edition, status, added_via, added_by, added_at,
               confirmed_at, unsubscribed_at, token_key)
             VALUES (?, ?, ?, ?, ?, 'form', NULL, ?, ?, ?, ?)`,
            id,
            email,
            o.lang ?? "en",
            o.edition ?? "morning",
            status,
            at,
            status === "pending" ? null : at,
            status === "unsubscribed" ? at + DAY : null,
            randomBytes(16).toString("hex"),
          ),
        false,
      );
      return id;
    },
    /** The clock of local mode, as last set (real time when not moved). */
    clockAt: options.start ?? null,
    clockSetAt: Date.now(),
    nowSync() {
      return local.clockAt === null ? Date.now() : local.clockAt + (Date.now() - local.clockSetAt);
    },
    async setClock(ms) {
      if (clockPort === null) throw new Error("setup: launched without a moved clock");
      await fetch(`http://127.0.0.1:${clockPort}/?at=${ms}`).then((r) => r.text());
      local.clockAt = ms;
      local.clockSetAt = Date.now();
    },
    /** Starts a run for the current slot and waits for it to end. */
    async tick() {
      for (let i = 0; i < 60; i++) {
        const res = await fetch(`${local.pipeline}/__tick`, {
          headers: { authorization: `Bearer ${probe}` },
        });
        const body = await res.json().catch(() => ({}));
        if (body.reason !== "slot is running") return body;
        await sleep(1000);
      }
      throw new Error("setup: a run would not end");
    },
    /**
     * Waits until `ready()` holds: up to 10 s; then, if the clock moves,
     * one hour later and a run (mail that waits for the next run), up to 40 s.
     */
    async flush(ready) {
      for (let i = 0; i < 20; i++) {
        if (await ready()) return true;
        await sleep(500);
      }
      if (clockPort !== null) {
        await local.setClock(local.nowSync() + HOUR);
        await local.tick();
        for (let i = 0; i < 80; i++) {
          if (await ready()) return true;
          await sleep(500);
        }
      }
      return false;
    },
  };
  for (let i = 0; i < 100 && !existsSync(privFile); i++) await sleep(200);
  if (options.mail !== false) {
    local.setSettings({
      mailDelivery: "smtp",
      mailFromAddress: "desk@example.org",
      mailFromName: "Breaker Delta",
    });
  }
  return local;
}

// ---------------------------------------------------------------- browser
export async function browser() {
  const b = await chromium.launch();
  cleanups.push(() => b.close());
  return b;
}

/** Settles a page after an action. */
export async function settle(page, ms = 300) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(ms);
}

/** A signed-in desk page at /admin, in `lang` (picked with the desk's own language form). */
export async function openDesk(b, local, o = {}) {
  const context = await b.newContext({
    viewport: o.viewport ?? DESKTOP,
    colorScheme: o.colorScheme ?? "light",
    locale: "en-US",
    extraHTTPHeaders: { "accept-language": "en" },
    reducedMotion: "reduce",
    acceptDownloads: true,
  });
  const page = await context.newPage();
  await page.goto(`${local.site}/admin`, { waitUntil: "networkidle" });
  if (local.password !== null && (await page.locator('input[type="password"]').count()) > 0) {
    await page.locator('input[type="password"]').first().fill(local.password);
    await Promise.all([
      page.waitForURL((u) => !u.pathname.endsWith("/sign-in"), { timeout: 10000 }),
      page.locator('input[type="password"]').first().press("Enter"),
    ]);
    await settle(page);
  }
  if ((await page.getByRole("tab").count()) === 0) {
    throw new Error(`setup: the desk did not open at ${page.url()}`);
  }
  if (o.lang && o.lang !== "en") await setLang(page, o.lang);
  return { context, page };
}

/** Switches the desk's language with its own form (POST /admin/language). */
export async function setLang(page, lang) {
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle" }),
    page.evaluate((l) => {
      const f = document.createElement("form");
      f.method = "post";
      f.action = "/admin/language";
      const i = document.createElement("input");
      i.name = "lang";
      i.value = l;
      f.append(i);
      document.body.append(f);
      f.submit();
    }, lang),
  ]);
  if ((await page.locator("html").getAttribute("lang")) !== lang) {
    throw new Error(`setup: the desk did not switch to ${lang}`);
  }
}

/** Opens the Mail tab by clicking it; fails the check when there is none. */
export async function openMail(page, s = S) {
  const all = page.getByRole("tab");
  const n = await all.count();
  const names = [];
  for (let i = 0; i < n; i++) {
    const tab = all.nth(i);
    if (!(await tab.isVisible())) continue;
    const name = ((await tab.innerText()) || "").trim();
    names.push(name);
    if (name.startsWith(s.t6)) {
      await Promise.all([page.waitForLoadState("networkidle"), tab.click()]);
      await settle(page, 200);
      return;
    }
  }
  fail(`the desk has no "${s.t6}" tab (tabs: ${names.join(", ")})`);
}

/**
 * Marks every element of the Mail tab with the block it is in
 * (`data-bd-in`): the last of the six block headings before it in the page
 * (a heading, or a bold title as board 49 gives "Add people by hand"),
 * for elements that hold no block heading themselves. Returns the keys of
 * the headings found, in page order.
 */
export async function markBlocks(page, s = S) {
  return page.evaluate(
    ({ titles }) => {
      const norm = (t) => (t || "").replace(/\s+/g, " ").trim();
      const heads = [];
      const sel = "h1, h2, h3, h4, h5, h6, [role=heading], strong, b, legend, caption";
      for (const h of document.querySelectorAll(sel)) {
        if (h.getClientRects().length === 0) continue;
        const key = Object.keys(titles).find((k) => norm(h.innerText) === titles[k]);
        if (key && !heads.some((x) => x.key === key)) heads.push({ key, h });
      }
      for (const el of document.querySelectorAll("[data-bd-in]")) el.removeAttribute("data-bd-in");
      // Only inside the tab: the smallest element that holds every heading found.
      let box = heads[0]?.h.parentElement ?? null;
      while (box && !heads.every((x) => box.contains(x.h))) box = box.parentElement;
      if (heads.length === 1 && box) box = box.parentElement ?? box;
      if (!box) return [];
      for (const el of box.querySelectorAll("*")) {
        if (heads.some((x) => el === x.h || el.contains(x.h))) continue;
        let key = null;
        for (const x of heads) {
          if (x.h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) key = x.key;
        }
        if (key) el.setAttribute("data-bd-in", key);
      }
      return heads.map((x) => x.key);
    },
    { titles: Object.fromEntries(["nx", "wr", "ad", "dl", "rs", "sb"].map((k) => [k, s[k]])) },
  );
}

/** Elements in block `key` (call `markBlocks` first). */
export const inb = (page, key) => page.locator(`[data-bd-in="${key}"]`);

/** The visible field labelled `label` in block `key`. */
export async function field(page, key, label, s = S) {
  await markBlocks(page, s);
  return page.getByLabel(label).and(inb(page, key)).filter({ visible: true }).first();
}

/** The visible button in block `key` whose name matches. */
export async function button(page, key, name, s = S) {
  await markBlocks(page, s);
  return page.getByRole("button", { name }).and(inb(page, key)).filter({ visible: true }).first();
}

/** What a person reads in block `key`. */
export async function blockText(page, key, s = S) {
  await markBlocks(page, s);
  return page.evaluate((k) => {
    const out = [];
    for (const el of document.querySelectorAll(`[data-bd-in="${k}"]`)) {
      if (el.parentElement?.getAttribute("data-bd-in") === k) continue;
      out.push(el.innerText || "");
      for (const o of el.querySelectorAll("option")) out.push(o.textContent || "");
      if (el.tagName === "SELECT") for (const o of el.options) out.push(o.textContent || "");
    }
    return out.join("\n").replace(/[ \t]+/g, " ");
  }, key);
}

/**
 * Chooses `option` of the choice `group` in block `key`: a radio button or
 * checkbox labelled with it, else an option of a select labelled `group`
 * whose text starts with it. Fails the check when there is neither.
 */
export async function choose(page, key, group, option, s = S) {
  await markBlocks(page, s);
  const radio = page
    .getByLabel(option)
    .and(inb(page, key))
    .and(page.locator("input[type=radio], input[type=checkbox], [role=radio]"));
  if ((await radio.count()) > 0) {
    await radio.first().check({ force: true });
    await settle(page, 150);
    return;
  }
  const select = page.getByLabel(group).and(inb(page, key)).and(page.locator("select"));
  if ((await select.count()) > 0) {
    const options = await select
      .first()
      .evaluate((el) => [...el.options].map((o) => ({ v: o.value, t: o.textContent.trim() })));
    const hit = options.find((o) => o.t.startsWith(option) || o.v === option);
    if (!hit)
      fail(`"${group}" has no choice "${option}" (has: ${options.map((o) => o.t).join(" / ")})`);
    await select.first().selectOption(hit.v);
    await settle(page, 150);
    return;
  }
  fail(`no choice "${option}" of "${group}" in "${s[key]}"`);
}

/** The text of every frame of a page. */
export async function allFramesText(page) {
  const out = [];
  for (const f of page.frames()) {
    out.push(
      await f
        .locator("body")
        .innerText({ timeout: 2000 })
        .catch(() => ""),
    );
  }
  return out.join("\n");
}

/**
 * The live preview of the email being written: the region after the label
 * `pvl`, or the frame inside it. Returns its text and a function to run in
 * the frame or element that holds it.
 */
export async function preview(page, s = S) {
  await markBlocks(page, s);
  const label = page.getByText(s.pvl, { exact: true }).and(inb(page, "wr")).first();
  if ((await label.count()) === 0) fail(`no "${s.pvl}" in "${s.wr}"`);
  const box = label.locator("xpath=..");
  const frameEl = box.locator("iframe").first();
  if ((await frameEl.count()) > 0) {
    const frame = await (await frameEl.elementHandle()).contentFrame();
    const body = frame.locator("body");
    return {
      text: ((await body.innerText().catch(() => "")) || "").replace(/\s+/g, " "),
      root: body,
    };
  }
  return { text: ((await box.innerText()) || "").replace(/\s+/g, " "), root: box };
}

/** The visible, enabled buttons of the page: names, and marks to click them by. */
async function buttonsOf(page) {
  return page.evaluate(() => {
    const out = [];
    let i = 0;
    for (const b of document.querySelectorAll(
      "button, input[type=submit], input[type=button], [role=button], a[role=button]",
    )) {
      b.removeAttribute("data-bd-b");
      if (b.getClientRects().length === 0 || b.disabled) continue;
      const st = getComputedStyle(b);
      if (st.visibility !== "visible") continue;
      b.setAttribute("data-bd-b", String(i));
      out.push({ i, name: (b.innerText || b.value || b.getAttribute("aria-label") || "").trim() });
      i += 1;
    }
    return out;
  });
}
const mainText = (page) =>
  page.evaluate(() => (document.body.innerText || "").replace(/[ \t]+/g, " "));
const CANCEL = /cancel|back|keep|^no\b|don.t|not now|close|取消|返回|不|キャンセル|戻る|やめ|閉じ/i;

/**
 * Does something that should ask once more: clicks `target`, and if
 * `done()` is not true yet, confirms: the browser's dialog (accepted, its
 * message read), or else the button that appeared with the question
 * (not one that cancels). Returns { asked, ask, done }: `asked` when the
 * first click did not do it and a question came; `ask` is the question's
 * text (the dialog's, or the text that appeared); `done` after confirming.
 * A prompt is answered with `prompt`.
 */
export async function twoStep(page, target, done, o = {}) {
  const dialogs = [];
  let doneAtDialog = null;
  const onDialog = async (d) => {
    doneAtDialog = await done();
    dialogs.push(d.message());
    if (d.type() === "prompt") await d.accept(o.prompt ?? "");
    else await d.accept();
  };
  page.on("dialog", onDialog);
  try {
    if (await target.isDisabled().catch(() => false)) {
      return { asked: false, ask: "", done: await done(), disabled: true };
    }
    const targetName = (
      (await target.innerText().catch(() => "")) ||
      (await target.getAttribute("value").catch(() => "")) ||
      ""
    ).trim();
    const before = await buttonsOf(page);
    const textBefore = await mainText(page);
    await target.click();
    await settle(page, 400);
    if (dialogs.length > 0) {
      await settle(page, 400);
      return { asked: doneAtDialog === false, ask: dialogs.join("\n"), done: await done() };
    }
    if (await done()) return { asked: false, ask: "", done: true };
    const textAfter = await mainText(page);
    const seen = new Set(textBefore.split("\n").map((l) => l.trim()));
    const ask = textAfter
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l !== "" && !seen.has(l))
      .join("\n");
    const after = await buttonsOf(page);
    const count = (list, name) => list.filter((b) => b.name === name).length;
    const fresh = after.filter(
      (b) => b.name !== "" && count(after, b.name) > count(before, b.name) && !CANCEL.test(b.name),
    );
    // A new button, else (a page that redrew the form as its question) one
    // named like the button first clicked.
    const pick =
      fresh.at(-1) ?? (ask !== "" ? after.filter((b) => b.name === targetName).at(-1) : undefined);
    if (!pick) return { asked: false, ask, done: false };
    if (o.prompt) {
      // A field the question asks for (an address for a test), when one appeared empty.
      const input = page.locator("input[type=email]:visible");
      for (let i = 0; i < (await input.count()); i++) {
        if ((await input.nth(i).inputValue()) === "") await input.nth(i).fill(o.prompt);
      }
    }
    await page.locator(`[data-bd-b="${pick.i}"]`).click();
    await settle(page, 400);
    if (dialogs.length > 0) await settle(page, 400);
    return { asked: true, ask: `${ask}\n${dialogs.join("\n")}`, done: await done() };
  } finally {
    page.off("dialog", onDialog);
  }
}

/** True when `text` holds `n` as a number of its own (1,234 or 1234). */
export function hasNumber(text, n) {
  const forms = [String(n), n.toLocaleString("en-US")];
  return forms.some((f) =>
    new RegExp(`(^|[^\\d.,])${f.replace(",", "\\,")}([^\\d,]|$)`).test(text),
  );
}

/** Saves a full-page picture when $ONUS_PICTURES is set; returns its path or null. */
export async function picture(page, name) {
  const dir = process.env.ONUS_PICTURES;
  if (!dir) return null;
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `resume-sending-${name}.png`);
  await page.screenshot({ path, fullPage: true });
  return path;
}

/** Opens an email's HTML in a page of its own, to read it as a reader sees it. */
export async function openMailHtml(b, html) {
  const context = await b.newContext({
    viewport: { width: 700, height: 900 },
    javaScriptEnabled: false,
  });
  const page = await context.newPage();
  await page.setContent(html, { waitUntil: "load" });
  return { context, page };
}

/**
 * Runs in the page: colour helpers. `rgb(a)` text to [r, g, b, a]; the
 * relative luminance and contrast ratio of WCAG 2; the colour behind an
 * element (the first ancestor with a background that is not transparent).
 */
export const COLOUR_HELPERS = `
  const rgba = (s) => {
    const m = /rgba?\\(([^)]+)\\)/.exec(s || "");
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const behind = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const c = rgba(getComputedStyle(e).backgroundColor);
      if (c && c[3] > 0.5) return c;
    }
    return rgba(getComputedStyle(document.documentElement).backgroundColor) || [255, 255, 255, 1];
  };
`;

/**
 * Writes an email in "Write an email": picks `template` (its name), `to`
 * (the start of a "To" choice), fills the shared Subject, then for each
 * language in `versions` clicks its language tab (the one whose name starts
 * with the language's name, `l1`..`l3`) and fills the visible fields named
 * in it (labels to values; a Subject there too when it is per language).
 */
export async function writeEmail(page, { template, to, subject, versions }) {
  await choose(page, "wr", S.tpl, template);
  if (to) await choose(page, "wr", S.to, to);
  const sub = await field(page, "wr", S.sub);
  if ((await sub.count()) === 0) fail(`no "${S.sub}" field in "${S.wr}"`);
  await sub.fill(subject);
  const tabNames = { en: S.l1.split(",")[0], zh: S.l2.split(",")[0], ja: S.l3.split(",")[0] };
  for (const [lang, fields] of Object.entries(versions)) {
    await markBlocks(page);
    const tab = page
      .getByRole("tab")
      .or(page.getByRole("button"))
      .or(page.getByRole("radio"))
      .and(inb(page, "wr"))
      .filter({ hasText: new RegExp(`^\\s*${tabNames[lang]}`) })
      .filter({ visible: true })
      .first();
    if ((await tab.count()) === 0) fail(`no language tab "${tabNames[lang]}" in "${S.wr}"`);
    await tab.click();
    await settle(page, 200);
    for (const [label, value] of Object.entries(fields)) {
      const f = await field(page, "wr", label);
      if ((await f.count()) === 0) fail(`no "${label}" field in "${S.wr}" (${lang})`);
      await f.fill(value);
    }
    if (lang !== "en") {
      const s2 = await field(page, "wr", S.sub);
      if ((await s2.count()) > 0 && (await s2.inputValue()) === "")
        await s2.fill(`${subject} ${lang}`);
    }
  }
  await settle(page, 300);
}

/** The "Send to N people" button of "Write an email". */
export async function sendButton(page) {
  const pattern = new RegExp(`^\\s*${S.snd.replace(/[\d,]+/, "[\\d,]+").replace(/\s+/g, "\\s+")}`);
  const b = await button(page, "wr", pattern);
  if ((await b.count()) === 0) fail(`no "${S.snd.replace(/[\d,]+/, "N")}" button in "${S.wr}"`);
  return b;
}

/**
 * The luminance of the paper the preview's masthead sits on ("Breaker
 * Delta"), or null when the preview shows no masthead.
 */
export async function previewLuminance(pv) {
  return pv.root.evaluate(
    new Function(
      "root",
      `${COLOUR_HELPERS}
      const hits = [...root.querySelectorAll("*")].filter((e) => (e.innerText || "").includes("Breaker Delta"));
      const leaf = hits.find((e) => !hits.some((o) => o !== e && e.contains(o)));
      return leaf ? lum(behind(leaf)) : null;`,
    ),
  );
}

// ------------------------------------------------------- resume sending
// What this sprint's checks rely on, beyond the code as it is:
// - The action's name is the reviewed table's (row 订阅者：操作 of
//   design/strings/reviewed-tables.zh.md): "Resume sending" / "恢复发送" /
//   "送信を再開". It is a button in "Subscribers", next to the person's line
//   that "Find" shows.
// - "No bounces" is the person's line as the desk shows it now
//   (apps/web/src/core/strings: `mail.personNoBounces`).
// - A paused address is a confirmed subscriber with `stopped_at` set (and
//   `bounces_in_a_row` at `mailBouncesToStop`, 3 by default); resumed, its
//   `stopped_at` is empty again.

/** "Resume sending", in each language. */
export const RESUME = { en: "Resume sending", zh: "恢复发送", ja: "送信を再開" };
/** "No bounces", in each language. */
export const NO_BOUNCES = { en: "No bounces", zh: "没有退信", ja: "バウンスなし" };

/** Pauses a subscriber as the queue does after `n` bounces in a row. */
export function pause(local, id, n = 3) {
  local.prun(
    "UPDATE subscribers SET bounces_in_a_row = ?, stopped_at = ? WHERE id = ?",
    n,
    local.nowSync() - DAY,
    id,
  );
}

/** The stored `stopped_at` of the subscriber with `email` (undefined when gone). */
export function stoppedAt(local, email) {
  return local.psql("SELECT stopped_at FROM subscribers WHERE email = ?", email)[0]?.stopped_at;
}

/** Finds one person with "Find" in "Subscribers"; fails the check when it cannot. */
export async function findPerson(page, email, s = S) {
  const find = await field(page, "sb", s.fd, s);
  if ((await find.count()) === 0) fail(`no field "${s.fd}" in "${s.sb}"`);
  await find.fill(email);
  const go = await button(page, "sb", s.fdb, s);
  if ((await go.count()) === 0) fail(`no "${s.fdb}" button in "${s.sb}"`);
  await go.click();
  await settle(page, 400);
}

/** The "Resume sending" button in "Subscribers" (count 0 when there is none). */
export async function resumeButton(page, lang = "en") {
  return button(page, "sb", new RegExp(`^\\s*${RESUME[lang]}\\s*$`), STRINGS[lang]);
}
