// Helper (not a check), loaded by the checks of this folder under Bun.
//
// Starts local mode as a user does (`bun apps/local/start.ts`) with a fresh
// temporary BD_DATA_DIR, free ports, BD_SETUP=skip, BD_SOURCES=fixtures and
// MODEL_DRIVER=fake (no network, no secret), and READ_SOURCE=fixtures with
// FIXTURE_SET=busy: that set has `mail.enabled: true`, so every page's footer
// shows the subscribe form. Then it acts as a browser with no script would:
// it reads the subscribe form from a page, fills it in and posts it.
//
// What the checks rely on, besides the pages #145, #148 and #149 already
// define (form field `email`, `/confirm`, `/subscription/weekly`,
// `/subscription`, `/subscription/undo`, the hidden `token` fields):
// - The private database is a SQLite file somewhere under BD_DATA_DIR with
//   the `subscribers` table of `packages/private-db` (email, status,
//   edition, lang). The checks find it by its table, not by its name, and
//   read stored values back from it.
// - The confirm email's link is `/confirm?token=<t>` (or `/confirm/<t>`),
//   with `t` made by `makeConfirmToken` (apps/pipeline/src/core/confirm-link.ts)
//   from the subscriber's id. Local mode keeps the signing secret in its key
//   file, `keys.env` in BD_DATA_DIR (local mode needs no configuration, and
//   ADR 0012 keeps credentials out of `settings`). The checks try each value
//   in that file; the one the site accepts is the secret.
// - The unsubscribe link in an email is `/unsubscribe?token=<t>` (or
//   `/unsubscribe/<t>`), where `t` is the subscriber's token that the site's
//   pages carry in their hidden `token` fields (the confirmed page's
//   "Switch to weekly" button, the preferences page's forms).
// - A person who fills in the form waits a moment; the checks wait 3 seconds
//   between reading the form and posting it, so a time-based bot check does
//   not refuse them.
// Never a real address: every address is under example.org.
import { Database } from "bun:sqlite";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const ROOT = process.cwd();
const { makeConfirmToken } = await import(`${ROOT}/apps/pipeline/src/core/confirm-link.ts`);

export { makeConfirmToken };

export const HOUR = 60 * 60 * 1000;

export function fail(message: string): never {
  console.error(`FAIL: ${message}`);
  throw new CheckFailure(message);
}
export class CheckFailure extends Error {}

/** Prints an unexpected error as a failure (a check's own failure is printed already). */
export function report(err: unknown): void {
  if (!(err instanceof CheckFailure)) {
    console.error(`FAIL: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function freePort(): number {
  const s = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("") });
  const port = s.port;
  s.stop(true);
  return port;
}

let counter = 0;
/** A fresh address under example.org, lower case. */
export function address(tag: string): string {
  counter += 1;
  return `reader-${tag}-${counter}-${Math.random().toString(36).slice(2, 8)}@example.org`;
}

export interface Page {
  status: number;
  url: string;
  html: string;
  headers: Headers;
}

export interface Form {
  action: string;
  method: string;
  inputs: { name: string; type: string; value: string }[];
}

export interface Subscriber {
  id: string;
  email: string;
  status: string;
  edition: string;
  lang: string;
}

/** Every <form> on a page with its named inputs, selects and textareas. */
export async function forms(html: string): Promise<Form[]> {
  const out: Form[] = [];
  let current: Form | null = null;
  await new HTMLRewriter()
    .on("form", {
      element(el) {
        current = {
          action: el.getAttribute("action") ?? "",
          method: (el.getAttribute("method") ?? "get").toLowerCase(),
          inputs: [],
        };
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

/** The hidden `token` values of every form on a page. */
export async function tokens(html: string): Promise<string[]> {
  const found = (await forms(html)).flatMap((f) =>
    f.inputs.filter((i) => i.name === "token" && i.value !== "").map((i) => i.value),
  );
  return [...new Set(found)];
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

export interface Local {
  site: string;
  dataDir: string;
  get(path: string): Promise<Page>;
  post(path: string, fields: Record<string, string>): Promise<Page>;
  /** Reads the subscribe form from a page, waits, fills in `email` only and posts it. */
  subscribe(email: string): Promise<Page>;
  /** Subscribes several addresses after one wait. */
  subscribeAll(emails: string[]): Promise<Page[]>;
  /** The stored row for an address; null when there is none (or no private database yet). */
  row(email: string): Subscriber | null;
  count(): number;
  /** The private database file, found by its `subscribers` table. */
  privateFile(): string | null;
  /** GETs the confirm link for a token; tries `/confirm?token=` then `/confirm/<t>`. */
  openConfirm(token: string): Promise<Page>;
  /**
   * Finds the confirm link secret among the values of keys.env by confirming
   * `email` (already subscribed, pending) with a fresh token. Returns the
   * secret and the confirmed page.
   */
  findSecret(email: string): Promise<{ secret: string; page: Page }>;
  /** Stops local mode and removes its data folder, unless `keepData`. */
  stop(keepData?: boolean): Promise<void>;
  log(): string;
}

export async function startLocal(): Promise<Local> {
  const dataDir = mkdtempSync(join(tmpdir(), "bd-subscribe-"));
  const webPort = freePort();
  const pipePort = freePort();
  const output: string[] = [];
  const env: Record<string, string | undefined> = { ...process.env };
  // No model bridge, no agent command from the caller's shell.
  delete env.BD_BRIDGE_COMMAND;
  const proc = Bun.spawn(["bun", "apps/local/start.ts"], {
    cwd: ROOT,
    env: {
      ...env,
      BD_DATA_DIR: dataDir,
      BD_PORT: String(pipePort),
      BD_WEB_PORT: String(webPort),
      BD_TICK_SECONDS: "86400",
      BD_SETUP: "skip",
      BD_SOURCES: "fixtures",
      MODEL_DRIVER: "fake",
      READ_SOURCE: "fixtures",
      FIXTURE_SET: "busy",
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  const drain = async (stream: ReadableStream<Uint8Array>) => {
    const decoder = new TextDecoder();
    for await (const chunk of stream) output.push(decoder.decode(chunk));
  };
  void drain(proc.stdout);
  void drain(proc.stderr);
  const site = `http://127.0.0.1:${webPort}`;

  let stopped = false;
  const stop = async (keepData = false) => {
    if (stopped) return;
    stopped = true;
    proc.kill("SIGTERM");
    const exited = await Promise.race([
      proc.exited.then(() => true),
      sleep(15000).then(() => false),
    ]);
    if (!exited) {
      proc.kill("SIGKILL");
      await proc.exited;
    }
    if (!keepData) rmSync(dataDir, { recursive: true, force: true });
  };

  // Ready when the site answers its front page.
  const deadline = Date.now() + 90_000;
  for (;;) {
    if (proc.exitCode !== null) {
      await stop();
      fail(
        `local mode exited (${proc.exitCode}): ${output.join("").trim().split("\n").slice(-5).join(" | ")}`,
      );
    }
    try {
      const res = await fetch(`${site}/`);
      await res.arrayBuffer();
      if (res.status === 200) break;
    } catch {}
    if (Date.now() > deadline) {
      await stop();
      fail("local mode's site did not answer within 90 s");
    }
    await sleep(300);
  }

  const read = async (res: Response): Promise<Page> => ({
    status: res.status,
    url: res.url,
    html: await res.text(),
    headers: res.headers,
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

  const subscribeForm = async (): Promise<Form> => {
    const page = await get("/privacy");
    const form = formTo(await forms(page.html), "/subscribe");
    if (form === undefined) fail("no form posting to /subscribe in the footer of /privacy");
    return form;
  };
  const humanFields = (form: Form, email: string): Record<string, string> => {
    const fields: Record<string, string> = {};
    for (const input of form.inputs) {
      if (["submit", "button", "reset", "image"].includes(input.type)) continue;
      if (input.name === "email") fields.email = email;
      else if (input.type === "hidden") fields[input.name] = input.value;
      else if (input.type === "checkbox" || input.type === "radio") continue;
      else fields[input.name] = "";
    }
    if (!("email" in fields)) fail("the subscribe form has no `email` field");
    return fields;
  };
  const subscribeAll = async (emails: string[]) => {
    const prepared: [Form, string][] = [];
    for (const email of emails) prepared.push([await subscribeForm(), email]);
    await sleep(3000);
    const pages: Page[] = [];
    for (const [form, email] of prepared)
      pages.push(await post(form.action, humanFields(form, email)));
    return pages;
  };

  let privatePath: string | null = null;
  const privateFile = () => {
    if (privatePath !== null) return privatePath;
    const walk = (dir: string): string | null => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        const st = statSync(path);
        if (st.isDirectory()) {
          const found = walk(path);
          if (found) return found;
          continue;
        }
        if (/-(wal|shm|journal)$/.test(name) || st.size < 100) continue;
        const head = readFileSync(path).subarray(0, 16).toString("latin1");
        if (!head.startsWith("SQLite format 3")) continue;
        try {
          const db = new Database(path, { readonly: true });
          const t = db
            .query("SELECT name FROM sqlite_master WHERE type='table' AND name='subscribers'")
            .get();
          db.close();
          if (t) return path;
        } catch {}
      }
      return null;
    };
    privatePath = walk(dataDir);
    return privatePath;
  };
  const withDb = <T>(fn: (db: Database) => T, none: T): T => {
    const path = privateFile();
    if (path === null) return none;
    const db = new Database(path);
    try {
      return fn(db);
    } finally {
      db.close();
    }
  };
  const row = (email: string) =>
    withDb(
      (db) =>
        (db
          .query(
            "SELECT id, email, status, edition, lang FROM subscribers WHERE lower(email) = lower(?)",
          )
          .get(email) as Subscriber | null) ?? null,
      null,
    );
  const count = () =>
    withDb((db) => (db.query("SELECT count(*) AS n FROM subscribers").get() as { n: number }).n, 0);

  const openConfirm = async (token: string) => {
    const q = await get(`/confirm?token=${encodeURIComponent(token)}`);
    if (q.status !== 404) return q;
    return get(`/confirm/${encodeURIComponent(token)}`);
  };

  const findSecret = async (email: string) => {
    const r = row(email);
    if (r === null)
      fail(`${email} was posted to the form but no row was stored in a private database`);
    const keysFile = join(dataDir, "keys.env");
    const candidates = existsSync(keysFile)
      ? readFileSync(keysFile, "utf8")
          .split("\n")
          .map((l) => l.slice(l.indexOf("=") + 1).trim())
          .filter((v) => v !== "")
      : [];
    for (const secret of candidates) {
      const page = await openConfirm(await makeConfirmToken(secret, r.id, Date.now()));
      if (row(email)?.status === "confirmed") return { secret, page };
    }
    fail(
      `no value in local mode's keys.env (${candidates.length} values) signs a confirm link that ` +
        "confirms a pending subscriber",
    );
  };

  return {
    site,
    dataDir,
    get,
    post,
    subscribe: async (email) => (await subscribeAll([email]))[0] as Page,
    subscribeAll,
    row,
    count,
    privateFile,
    openConfirm,
    findSecret,
    stop,
    log: () => output.join(""),
  };
}

/** Whether a page shows the subscribe form's `sent` answer. */
export function isSent(page: Page): boolean {
  return /class="SubscribeForm"[^>]*data-state="sent"|data-state="sent"[^>]*class="SubscribeForm"/.test(
    page.html,
  );
}

/** Runs a check body with a local mode, always stopping it and removing its data. */
export async function withLocal(body: (local: Local) => Promise<string>): Promise<void> {
  let local: Local | null = null;
  try {
    local = await startLocal();
    const line = await body(local);
    await local.stop();
    console.log(line);
    process.exit(0);
  } catch (err) {
    if (local) await local.stop().catch(() => {});
    report(err);
    process.exit(1);
  }
}
