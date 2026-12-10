// Helper (not a check), loaded by the checks of this folder under Bun.
//
// Runs local mode's two halves in this process, wired as
// `bun apps/local/start.ts` wires them: the pipeline (`startPipeline` of
// apps/pipeline/src/local, fixture sources, fake model, BD_SETUP=skip) and
// the site (`startSite` of apps/web/src/local/server.ts) reading the
// pipeline's data folder, with the pipeline's subscription flow passed in
// process and the pipeline told the site's origin (`siteOrigin`). No
// network, no secret: a fresh temporary data folder, a fake SMTP server on
// 127.0.0.1 (smtp.ts), and a clock this helper moves (`Date.now()` and
// `new Date()` read the check's time), so a check can open a link 47 or 49
// hours after it was mailed, or run the 08:30 edition.
//
// Mail is turned on as an editor does: the delivery method set to SMTP and
// the sender's address set through the desk (`desk.changeSettings`), with
// SMTP's host, port, user and password in the environment, where local
// mode's secret reader looks (SMTP_HOST, SMTP_PORT, SMTP_USER,
// SMTP_PASSWORD, as #157 built it). The checks then act as a browser with no
// script: read the footer's subscribe form from /privacy, wait (the clock
// moves 10 s, past the bot check's minimum fill time), and post it.
//
// What the checks rely on, beyond the code as it is:
// - The confirmation email goes out through the configured delivery method
//   (here SMTP) to the address that was posted, and arrives at the server
//   while the reader waits: within 20 s of the form's answer, with no run
//   of the pipeline in between. (A reader told "check your email" should not
//   wait for the next hourly run.)
// - Its link is the site's confirm link: `<siteOrigin>/confirm?token=<t>` or
//   `<siteOrigin>/confirm/<t>`, in the HTML part's `href` or in the text
//   part. The checks open the link's path and query on the site, as a mail
//   client would open the link.
// - The message is MIME as `apps/pipeline/src/core/mail/mime.ts` writes it
//   or any other valid MIME (base64, quoted-printable or plain parts, nested
//   multiparts): the checks decode it.
// Never a real address: every address is under example.org.
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Accepted, type FakeSmtp, fail, fakeSmtp, report } from "./smtp.ts";

export * from "./smtp.ts";

export const ROOT = process.cwd();

// ---------------------------------------------------------------- clock
const RealDate = Date;
let fakeNow = RealDate.now();
class CheckDate extends RealDate {
  constructor(...args: unknown[]) {
    if (args.length === 0) super(fakeNow);
    else super(...(args as [string | number]));
  }
  static override now(): number {
    return fakeNow;
  }
}
globalThis.Date = CheckDate as DateConstructor;

export function setNow(ms: number): void {
  fakeNow = ms;
}
export function now(): number {
  return fakeNow;
}
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

/** Epoch ms of a wall-clock time in Asia/Tokyo (UTC+9, no daylight saving). */
export function tokyo(y: number, m: number, d: number, hh: number, mm = 0): number {
  return RealDate.UTC(y, m - 1, d, hh - 9, mm);
}
/** A Tuesday in Tokyo some weeks after today, as [y, m, d]: the checks' "day 0". */
export function aTuesday(): [number, number, number] {
  const t = new RealDate(RealDate.now() + 21 * DAY);
  const tk = new RealDate(t.getTime() + 9 * HOUR);
  const back = (tk.getUTCDay() + 5) % 7; // days since Tuesday
  const d = new RealDate(
    RealDate.UTC(tk.getUTCFullYear(), tk.getUTCMonth(), tk.getUTCDate() - back),
  );
  return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
}
export function dayAt(day: [number, number, number], days: number, hh: number, mm = 0): number {
  return tokyo(day[0], day[1], day[2], hh, mm) + days * DAY;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Real elapsed time, for waits (the fake clock does not move by itself). */
const real = () => performance.now();

// ----------------------------------------------------------------- MIME
function decodeBody(body: string, encoding: string): string {
  const enc = encoding.toLowerCase();
  if (enc === "base64") return Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
  if (enc === "quoted-printable") {
    const soft = body.replace(/=\r?\n/g, "");
    const bytes: number[] = [];
    for (let i = 0; i < soft.length; i++) {
      const c = soft[i] as string;
      if (c === "=" && /^[0-9A-Fa-f]{2}$/.test(soft.slice(i + 1, i + 3))) {
        bytes.push(Number.parseInt(soft.slice(i + 1, i + 3), 16));
        i += 2;
      } else bytes.push(...Buffer.from(c, "utf8"));
    }
    return Buffer.from(bytes).toString("utf8");
  }
  return body;
}

function splitHead(raw: string): { headers: Record<string, string>; body: string } {
  const text = raw.replace(/\r\n/g, "\n");
  const at = text.indexOf("\n\n");
  const head = at < 0 ? text : text.slice(0, at);
  const body = at < 0 ? "" : text.slice(at + 2);
  const headers: Record<string, string> = {};
  let last = "";
  for (const line of head.split("\n")) {
    if (/^[ \t]/.test(line) && last) headers[last] += ` ${line.trim()}`;
    else {
      const i = line.indexOf(":");
      if (i < 0) continue;
      last = line.slice(0, i).trim().toLowerCase();
      headers[last] = line.slice(i + 1).trim();
    }
  }
  return { headers, body };
}

/** Every decoded text part (text/plain and text/html) of a raw message. */
export function parts(raw: string): { type: string; text: string }[] {
  const { headers, body } = splitHead(raw);
  const type = (headers["content-type"] ?? "text/plain").toLowerCase();
  if (type.startsWith("multipart/")) {
    const m = /boundary="?([^";]+)"?/i.exec(headers["content-type"] ?? "");
    if (!m) return [];
    const boundary = `--${m[1]}`;
    return body
      .split(boundary)
      .slice(1)
      .filter((p) => !p.startsWith("--"))
      .flatMap((p) => parts(p.replace(/^\n/, "")));
  }
  return [
    {
      type: type.split(";")[0]?.trim() ?? "text/plain",
      text: decodeBody(body, headers["content-transfer-encoding"] ?? "7bit"),
    },
  ];
}

/** The decoded Subject header. */
export function subject(raw: string): string {
  const v = splitHead(raw).headers.subject ?? "";
  return v.replace(
    /=\?([^?]+)\?([BbQq])\?([^?]*)\?=\s*/g,
    (_all, _cs, kind: string, data: string) =>
      kind.toUpperCase() === "B"
        ? Buffer.from(data, "base64").toString("utf8")
        : decodeBody(data.replace(/_/g, " "), "quoted-printable"),
  );
}

const unentity = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&#x3[dD];/g, "=")
    .replace(/&#61;/g, "=")
    .replace(/&quot;/g, '"');

/** Every http(s) URL in a message's parts: hrefs of the HTML, bare URLs of the text. */
export function links(raw: string): URL[] {
  const found = new Set<string>();
  for (const p of parts(raw)) {
    for (const m of p.text.matchAll(/href\s*=\s*["']([^"']+)["']/gi))
      found.add(unentity(m[1] ?? ""));
    for (const m of p.text.matchAll(/https?:\/\/[^\s"'<>()\]]+/g)) found.add(unentity(m[0]));
  }
  const out: URL[] = [];
  for (const s of found) {
    try {
      out.push(new URL(s));
    } catch {}
  }
  return out;
}

/** A confirm link: path `/confirm` with a token, or `/confirm/<t>` (not `/confirm/again`). */
export function isConfirmLink(u: URL): boolean {
  const p = u.pathname.replace(/^\/(en|zh|ja)(?=\/)/, "");
  if (p === "/confirm") return (u.searchParams.get("token") ?? "") !== "";
  const m = /^\/confirm\/([^/]+)$/.exec(p);
  return m !== null && m[1] !== "again";
}

// ----------------------------------------------------------------- pages
export interface Page {
  status: number;
  html: string;
}
export interface Form {
  action: string;
  inputs: { name: string; type: string; value: string }[];
}
export async function forms(html: string): Promise<Form[]> {
  const out: Form[] = [];
  let current: Form | null = null;
  await new HTMLRewriter()
    .on("form", {
      element(el) {
        current = { action: el.getAttribute("action") ?? "", inputs: [] };
        out.push(current);
      },
    })
    .on("form input, form select, form textarea", {
      element(el) {
        const name = el.getAttribute("name");
        if (current === null || name === null) return;
        current.inputs.push({
          name,
          type: (el.getAttribute("type") ?? el.tagName).toLowerCase(),
          value: el.getAttribute("value") ?? "",
        });
      },
    })
    .transform(new Response(html))
    .text();
  return out;
}
export function formTo(all: Form[], path: string): Form | undefined {
  return all.find((f) => {
    try {
      return new URL(f.action, "http://x").pathname.endsWith(path);
    } catch {
      return false;
    }
  });
}
/** Whether a page shows the subscribe form's `sent` answer. */
export function isSent(page: Page): boolean {
  return /class="SubscribeForm"[^>]*data-state="sent"|data-state="sent"[^>]*class="SubscribeForm"/.test(
    page.html,
  );
}

// -------------------------------------------------------------- local mode
const { SettingsSchema } = await import(`${ROOT}/packages/contracts/src/index.ts`);
type Shape = Record<string, { safeParse(v: unknown): { success: boolean } }>;
const shape = SettingsSchema.shape as Shape;

function freePort(): number {
  const s = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("") });
  const port = s.port;
  s.stop(true);
  return port;
}

export interface Row {
  id: string;
  email: string;
  status: string;
}

export interface Local {
  site: string;
  smtp: FakeSmtp;
  // biome-ignore lint/suspicious/noExplicitAny: the local adapter's object, typed by the code under test
  lp: any;
  get(path: string): Promise<Page>;
  post(path: string, fields: Record<string, string>): Promise<Page>;
  /** Reads the footer's form on `page`, fills `email` (and `extra`), waits `fill` ms of the clock, posts. */
  subscribe(
    email: string,
    opts?: { page?: string; fill?: number; extra?: Record<string, string> },
  ): Promise<Page>;
  /** Waits (real time) for the nth message (from 1) to `rcpt`; null after `ms`. */
  mailTo(rcpt: string, n?: number, ms?: number): Promise<Accepted | null>;
  /** Messages accepted for `rcpt` so far. */
  messagesTo(rcpt: string, window?: string): Accepted[];
  /** The one confirm link of a message; fails the check when there is none on the site. */
  confirmLink(message: Accepted): URL;
  /** Opens a link from an email on the site (its path and query). */
  open(link: URL): Promise<Page>;
  row(email: string): Row | null;
  tick(ms: number, label: string): Promise<unknown>;
  stop(): Promise<void>;
}

export async function startLocal(start: number): Promise<Local> {
  setNow(start);
  const smtp = await fakeSmtp();
  const dataDir = mkdtempSync(join(tmpdir(), "bd-confirm-mail-"));
  const password = `pw-${crypto.randomUUID()}`;
  for (const k of Object.keys(process.env)) if (/^(SMTP_|MAIL_FROM)/.test(k)) delete process.env[k];
  delete process.env.BD_BRIDGE_COMMAND;
  delete process.env.READ_SOURCE;
  delete process.env.FIXTURE_SET;
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String(smtp.port);
  process.env.SMTP_USER = "bd-check";
  process.env.SMTP_PASSWORD = password;
  const webPort = freePort();
  const site = `http://127.0.0.1:${webPort}`;
  const { startPipeline } = await import(`${ROOT}/apps/pipeline/src/local/index.ts`);
  const { startSite } = await import(`${ROOT}/apps/web/src/local/server.ts`);
  const lp = startPipeline({
    dataDir,
    port: 0,
    tickSeconds: 86400,
    vars: { BD_SETUP: "skip", MODEL_DRIVER: "fake" },
    sources: "fixtures",
    siteOrigin: site,
    log: () => {},
  });
  await lp.idle();
  let web: { stop(): Promise<void> } | null = null;
  const stop = async () => {
    await web?.stop().catch(() => {});
    await lp.stop().catch(() => {});
    await smtp.stop().catch(() => {});
    rmSync(dataDir, { recursive: true, force: true });
  };
  try {
    // Mail on, as an editor turns it on in the desk.
    const view = await lp.desk.settings();
    const patch: Record<string, unknown> = {
      mailDelivery: "smtp",
      mailFromAddress: "desk@example.org",
    };
    for (const k of Object.keys(shape)) {
      if (/pass|secret/i.test(k)) continue;
      if (/smtp/i.test(k) && /host|server/i.test(k)) patch[k] = "127.0.0.1";
      else if (/smtp/i.test(k) && /port/i.test(k))
        patch[k] = shape[k]?.safeParse(smtp.port).success ? smtp.port : String(smtp.port);
      else if (/smtp/i.test(k) && /user/i.test(k)) patch[k] = "bd-check";
      else if (/from/i.test(k) && /name/i.test(k)) patch[k] = "Breaker Delta";
    }
    for (const k of Object.keys(patch)) if (!shape[k]?.safeParse(patch[k]).success) delete patch[k];
    const changed = await lp.desk.changeSettings(
      { id: "check", method: "local" },
      patch,
      view.version,
    );
    if (changed.kind !== "saved" && changed.kind !== "unchanged")
      fail(`the desk refused to turn mail on: ${JSON.stringify(changed)}`);
    web = startSite({
      port: webPort,
      hostname: "127.0.0.1",
      vars: {},
      dataDir,
      subscriptions: lp.subscriptions,
      log: () => {},
    });
  } catch (err) {
    await stop();
    throw err;
  }

  const read = async (res: Response): Promise<Page> => ({
    status: res.status,
    html: await res.text(),
  });
  const get = async (path: string) => read(await fetch(new URL(path, site)));
  const post = async (path: string, fields: Record<string, string>) =>
    read(
      await fetch(new URL(path, site), {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          origin: site,
          referer: `${site}/privacy`,
        },
        body: new URLSearchParams(fields).toString(),
      }),
    );
  const messagesTo = (rcpt: string, window?: string) =>
    smtp.messages.filter(
      (m) => m.to.includes(rcpt.toLowerCase()) && (window === undefined || m.window === window),
    );

  const local: Local = {
    site,
    smtp,
    lp,
    get,
    post,
    async subscribe(email, opts = {}) {
      const page = await get(opts.page ?? "/privacy");
      const form = formTo(await forms(page.html), "/subscribe");
      if (form === undefined)
        fail(`with mail turned on, ${opts.page ?? "/privacy"} shows no form posting to /subscribe`);
      const fields: Record<string, string> = {};
      for (const input of form.inputs) {
        if (["submit", "button", "reset", "image", "checkbox", "radio"].includes(input.type))
          continue;
        if (input.name === "email") fields.email = email;
        else if (input.type === "hidden") fields[input.name] = input.value;
        else fields[input.name] = "";
      }
      if (!("email" in fields)) fail("the subscribe form has no `email` field");
      Object.assign(fields, opts.extra ?? {});
      setNow(now() + (opts.fill ?? 10_000));
      return post(form.action, fields);
    },
    async mailTo(rcpt, n = 1, ms = 20_000) {
      const until = real() + ms;
      for (;;) {
        const got = messagesTo(rcpt);
        if (got.length >= n) return got[n - 1] as Accepted;
        if (real() > until) return null;
        await sleep(100);
      }
    },
    messagesTo,
    confirmLink(message) {
      const all = links(message.data);
      const confirm = all.filter(isConfirmLink);
      if (confirm.length === 0)
        fail(
          `the confirmation email has no confirm link (/confirm?token= or /confirm/<t>); links found: ` +
            `${all.map((u) => u.pathname).join(", ") || "none"}`,
        );
      const tokens = new Set(confirm.map((u) => u.pathname + u.search));
      if (tokens.size > 1)
        fail("the confirmation email carries more than one different confirm link");
      const link = confirm[0] as URL;
      if (link.origin !== site)
        fail(`the confirm link points at ${link.origin}, not the site (${site})`);
      return link;
    },
    open: (link) => get(link.pathname + link.search),
    row(email) {
      const db = new Database(join(dataDir, "private.sqlite"), { readonly: true });
      try {
        return (
          (db
            .query("SELECT id, email, status FROM subscribers WHERE email = ?")
            .get(email.toLowerCase()) as Row | null) ?? null
        );
      } finally {
        db.close();
      }
    },
    async tick(ms, label) {
      setNow(ms);
      smtp.window = label;
      await lp.idle();
      return lp.pipeline.tick();
    },
    stop,
  };
  return local;
}

/** Runs a check body with local mode, always stopping it and removing its data. */
export async function withLocal(start: number, body: (local: Local) => Promise<string>) {
  let local: Local | null = null;
  try {
    local = await startLocal(start);
    const line = await body(local);
    await local.stop();
    console.log(`PASS: ${line}`);
    process.exit(0);
  } catch (err) {
    if (local) await local.stop().catch(() => {});
    report(err);
    process.exit(1);
  }
}

/** Posts the form for `email` and returns its confirmation email; fails when none arrives. */
export async function subscribeAndMail(local: Local, email: string): Promise<Accepted> {
  const page = await local.subscribe(email);
  if (page.status !== 200 || !isSent(page))
    fail(`posting the subscribe form answered ${page.status}, not the "sent" answer`);
  if (local.row(email)?.status !== "pending")
    fail(`the posted address is stored as ${local.row(email)?.status ?? "nothing"}, not pending`);
  const mail = await local.mailTo(email);
  if (mail === null)
    fail(
      `the form answered "sent" but no email reached ${email} within 20 s ` +
        `(the SMTP server received ${local.smtp.messages.length} messages in all)`,
    );
  return mail;
}
