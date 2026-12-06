// Helper for 3-off-hides-feature.mjs.
// Criterion: "With no delivery method configured the whole mail feature is
// off." (Board 49: "Off: no email, the subscribe form is hidden".)
//
// Real surface: local mode as a user starts it (`bun apps/local/start.ts`,
// the site reading the live database, fixture sources, fake model, no
// network), three times on one data folder:
// A. A fresh install, no SMTP secrets: no page shows a form that posts to
//    /subscribe.
// B. The delivery method set to SMTP (the setting whose default is "off"
//    and which takes "smtp", written into the settings row while local mode
//    is stopped), SMTP's secrets in the environment (mail.ts's contract),
//    a fake SMTP server listening: the footer's subscribe form is shown,
//    and posting it stores the address in the private database.
// C. The method set back to Off, the secrets still there: the form is gone
//    again, and posting B's form with a new address stores nothing.
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { address, fail, fakeSmtp, report } from "./smtp.ts";

const ROOT = process.cwd();
const { SettingsSchema } = await import(`${ROOT}/packages/contracts/src/index.ts`);
type Shape = Record<string, { safeParse(v: unknown): { success: boolean } }>;
const shape = SettingsSchema.shape as Shape;
const defaults = SettingsSchema.parse({}) as Record<string, unknown>;
const methodKey =
  Object.keys(defaults).find(
    (k) => defaults[k] === "off" && shape[k]?.safeParse("smtp").success === true,
  ) ?? null;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PAGES = ["/", "/privacy", "/about"];

function freePort(): number {
  const s = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("") });
  const port = s.port;
  s.stop(true);
  return port;
}

interface Form {
  action: string;
  inputs: { name: string; type: string; value: string }[];
}
async function forms(html: string): Promise<Form[]> {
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
const subscribeForm = (all: Form[]) =>
  all.find((f) => {
    try {
      return new URL(f.action, "http://x").pathname.endsWith("/subscribe");
    } catch {
      return false;
    }
  });

async function launch(dataDir: string, extra: Record<string, string>) {
  const webPort = freePort();
  const env: Record<string, string | undefined> = { ...process.env };
  for (const k of Object.keys(env))
    if (/^(SMTP_|MAIL_FROM|READ_SOURCE|FIXTURE_SET|BD_BRIDGE_COMMAND)/.test(k)) delete env[k];
  const output: string[] = [];
  const proc = Bun.spawn(["bun", "apps/local/start.ts"], {
    cwd: ROOT,
    env: {
      ...env,
      ...extra,
      BD_DATA_DIR: dataDir,
      BD_PORT: String(freePort()),
      BD_WEB_PORT: String(webPort),
      BD_TICK_SECONDS: "86400",
      BD_SETUP: "skip",
      BD_SOURCES: "fixtures",
      MODEL_DRIVER: "fake",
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
  const stop = async () => {
    proc.kill("SIGTERM");
    const exited = await Promise.race([
      proc.exited.then(() => true),
      sleep(15000).then(() => false),
    ]);
    if (!exited) {
      proc.kill("SIGKILL");
      await proc.exited;
    }
  };
  const deadline = Date.now() + 90_000;
  for (;;) {
    if (proc.exitCode !== null)
      fail(
        `local mode exited (${proc.exitCode}): ${output.join("").trim().split("\n").slice(-5).join(" | ")}`,
      );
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
  const get = async (path: string) => (await fetch(new URL(path, site))).text();
  const post = async (path: string, fields: Record<string, string>) => {
    const res = await fetch(new URL(path, site), {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin: site,
        referer: `${site}/privacy`,
      },
      body: new URLSearchParams(fields).toString(),
    });
    await res.arrayBuffer();
    return res.status;
  };
  return { get, post, stop };
}

function setSettings(dataDir: string, patch: Record<string, unknown>): void {
  const db = new Database(join(dataDir, "content.db"));
  try {
    const row = db.query("SELECT json FROM settings WHERE id = 1").get() as { json: string } | null;
    const json = JSON.stringify({ ...(row ? JSON.parse(row.json) : {}), ...patch });
    if (row)
      db.query("UPDATE settings SET json = ?, updated_at = ? WHERE id = 1").run(json, Date.now());
    else
      db.query("INSERT INTO settings (id, json, updated_at) VALUES (1, ?, ?)").run(
        json,
        Date.now(),
      );
  } finally {
    db.close();
  }
}

function stored(dataDir: string, email: string): boolean {
  try {
    const db = new Database(join(dataDir, "private.sqlite"), { readonly: true });
    try {
      return db.query("SELECT 1 FROM subscribers WHERE email = ?").get(email) !== null;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

async function formOnAnyPage(get: (p: string) => Promise<string>): Promise<Form | undefined> {
  for (const page of PAGES) {
    const found = subscribeForm(await forms(await get(page)));
    if (found) return found;
  }
  return undefined;
}

const dataDir = mkdtempSync(join(tmpdir(), "bd-mail-off-"));
const smtp = await fakeSmtp();
let running: Awaited<ReturnType<typeof launch>> | null = null;
let line = "";
try {
  // A: a fresh install.
  running = await launch(dataDir, {});
  if (await formOnAnyPage(running.get)) fail("a fresh install shows the subscribe form");
  await running.stop();
  running = null;

  // B: SMTP configured.
  if (methodKey === null)
    fail('there is no delivery-method setting (a setting whose default is "off" and takes "smtp")');
  const password = `pw-${crypto.randomUUID()}`;
  const secrets = {
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(smtp.port),
    SMTP_USER: "bd-check",
    SMTP_PASSWORD: password,
    SMTP_URL: `smtp://bd-check:${password}@127.0.0.1:${smtp.port}`,
    MAIL_FROM: "desk@example.org",
  };
  const patch: Record<string, unknown> = { [methodKey]: "smtp" };
  for (const k of Object.keys(shape)) {
    if (/pass|secret/i.test(k)) continue;
    if (/smtp/i.test(k) && /host|server/i.test(k)) patch[k] = "127.0.0.1";
    else if (/smtp/i.test(k) && /port/i.test(k))
      patch[k] = shape[k]?.safeParse(smtp.port).success ? smtp.port : String(smtp.port);
    else if (/smtp/i.test(k) && /user/i.test(k)) patch[k] = "bd-check";
    else if (/from/i.test(k) && /addr|email|mail/i.test(k)) patch[k] = "desk@example.org";
    else if (/from/i.test(k) && /name/i.test(k)) patch[k] = "Breaker Delta";
  }
  for (const k of Object.keys(patch)) if (!shape[k]?.safeParse(patch[k]).success) delete patch[k];
  setSettings(dataDir, patch);
  running = await launch(dataDir, secrets);
  const form = subscribeForm(await forms(await running.get("/privacy")));
  if (!form) fail("with SMTP configured, the footer of /privacy shows no subscribe form");
  const fill = (email: string) => {
    const fields: Record<string, string> = {};
    for (const input of form.inputs) {
      if (["submit", "button", "reset", "image", "checkbox", "radio"].includes(input.type))
        continue;
      if (input.name === "email") fields.email = email;
      else if (input.type === "hidden") fields[input.name] = input.value;
      else fields[input.name] = "";
    }
    return fields;
  };
  const on = address("on");
  const onFields = fill(on);
  await sleep(3000);
  await running.post(form.action, onFields);
  if (!stored(dataDir, on)) fail("with SMTP configured, posting the subscribe form stored nothing");
  await running.stop();
  running = null;

  // C: Off again.
  setSettings(dataDir, { [methodKey]: "off" });
  running = await launch(dataDir, secrets);
  if (await formOnAnyPage(running.get))
    fail("with the delivery method set back to Off, a page still shows the subscribe form");
  const off = address("off");
  await running.post(form.action, fill(off));
  if (stored(dataDir, off))
    fail("with the delivery method Off, posting the subscribe form stored the address");
  await running.stop();
  running = null;
  line =
    "Off (fresh install, and set back): no subscribe form on any page and a post stores nothing; " +
    "with SMTP configured the form is shown and stores the address";
} catch (err) {
  report(err);
} finally {
  if (running) await running.stop().catch(() => {});
  await smtp.stop().catch(() => {});
  rmSync(dataDir, { recursive: true, force: true });
}
if (line === "") process.exit(1);
console.log(line);
process.exit(0);
