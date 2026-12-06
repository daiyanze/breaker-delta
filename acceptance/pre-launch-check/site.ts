/**
 * Helper for the pre-launch checks (not a check). Run under Bun.
 *
 * Starts local mode as a self-hoster does (`bun apps/local/start.ts`) in a
 * fresh temporary BD_DATA_DIR on free 127.0.0.1 ports, with the fixtures
 * (READ_SOURCE=fixtures, FIXTURE_SET=busy, BD_SOURCES=fixtures),
 * MODEL_DRIVER=fake, BD_SETUP=skip and the desk's `local` sign-in (this
 * machine only, no password). No network, no secret. `stop()` removes the
 * data folder.
 *
 * Then it lists every page a person can open, in every language where the
 * page has one:
 * - public: the front page, a past edition, a topic, the track record,
 *   search (empty and with a query that finds and one that finds nothing),
 *   sources, a source group, echoes, changes, about, privacy, terms, a page
 *   that does not exist, in en, zh and ja (`/`, `/zh/`, `/ja/`);
 * - mail: the pages a subscriber reaches from an email: subscription
 *   confirmed, link expired, preferences (the email's "weekly" link), and
 *   unsubscribed, in English (see `mail`). Readers subscribe with the
 *   footer form (example.org addresses); confirm links are signed with the
 *   secret local mode keeps in `keys.env`, as acceptance/subscribe/local.ts
 *   finds it;
 * - desk: `/admin` on each of its five tabs, the settings history and the
 *   verdicts page, in en, zh and ja (the desk's language from the browser's
 *   Accept-Language).
 */
import { Database } from "bun:sqlite";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const ROOT = join(import.meta.dir, "../..");
const WEB = join(ROOT, "apps/web");
const { chromium } = await import(Bun.resolveSync("playwright-core", WEB));
const { makeConfirmToken } = await import(join(ROOT, "apps/pipeline/src/core/confirm-link.ts"));
const { createFixtureReadQueries, RAW_SETS } = await import(
  join(ROOT, "packages/fixtures/src/index.ts")
);
const { editionPath } = await import(join(WEB, "src/core/pages/newsstand.tsx"));

export type Browser = Awaited<ReturnType<typeof chromium.launch>>;
export type Page = Awaited<ReturnType<Browser["newPage"]>>;
export const LANGS = ["en", "zh", "ja"] as const;
export type Lang = (typeof LANGS)[number];

export interface SitePage {
  /** What a reader would call it, for messages. */
  name: string;
  kind: "public" | "mail" | "desk";
  lang: Lang;
  /** Path and query on the site. */
  path: string;
  /** Sent as Accept-Language (the desk picks its language from it). */
  acceptLanguage: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function freePort(): number {
  const s = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("") });
  const port = s.port;
  s.stop(true);
  return port;
}

class CheckFailed extends Error {}
export function fail(message: string): never {
  throw new CheckFailed(message);
}

export interface Site {
  url: string;
  pages: SitePage[];
  /** The mail pages (they can be opened again with the same answer). */
  mailPages(): Promise<SitePage[]>;
  stop(): Promise<void>;
}

async function startSite(): Promise<Site> {
  const dataDir = mkdtempSync(join(tmpdir(), "bd-pre-launch-"));
  const webPort = freePort();
  const pipePort = freePort();
  const env: Record<string, string | undefined> = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith("BD_") || key.startsWith("DESK_")) delete env[key];
  }
  const output: string[] = [];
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
      DESK_SIGN_IN: "local",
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
  const url = `http://127.0.0.1:${webPort}`;
  let stopped = false;
  const stop = async () => {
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
    rmSync(dataDir, { recursive: true, force: true });
  };
  const deadline = Date.now() + 90_000;
  for (;;) {
    if (proc.exitCode !== null) {
      await stop();
      fail(`local mode exited (${proc.exitCode}): ${output.join("").trim().slice(-600)}`);
    }
    try {
      const res = await fetch(`${url}/`);
      await res.arrayBuffer();
      if (res.status === 200) break;
    } catch {}
    if (Date.now() > deadline) {
      await stop();
      fail("local mode's site did not answer within 90 s");
    }
    await sleep(300);
  }

  try {
    const pages: SitePage[] = [];
    // Public pages.
    const q = createFixtureReadQueries("busy");
    const raw = RAW_SETS.busy;
    let topic = "";
    for (const slug of Object.keys(raw.topics)) {
      if ((await q.topic(slug))?.kind === "topic") {
        topic = slug;
        break;
      }
    }
    const group = Object.keys(raw.sourceDetails)[0] ?? "";
    const edition = await q.edition("en");
    const routes: [string, string][] = [
      ["front page", "/"],
      ["past edition", editionPath(edition.slot)],
      ["topic", `/topic/${topic}`],
      ["track record", "/record"],
      ["search", "/search"],
      ["search results", "/search?q=chip"],
      ["search, nothing found", "/search?q=zzqqxxnothing"],
      ["sources", "/sources"],
      ["source group", `/sources/${group}`],
      ["echoes", "/echoes"],
      ["changes", "/changes"],
      ["about", "/about"],
      ["privacy", "/privacy"],
      ["terms", "/terms"],
      ["not found", "/no-such-page"],
    ];
    for (const lang of LANGS) {
      for (const [name, path] of routes) {
        const p = lang === "en" ? path : path === "/" ? `/${lang}/` : `/${lang}${path}`;
        pages.push({ name, kind: "public", lang, path: p, acceptLanguage: lang });
      }
    }
    // Desk pages.
    const desk: [string, string][] = [
      ["desk settings tab", "/admin?tab=settings"],
      ["desk verdicts tab", "/admin?tab=verdicts"],
      ["desk topics tab", "/admin?tab=topics"],
      ["desk corrections tab", "/admin?tab=corrections"],
      ["desk scans tab", "/admin?tab=scans"],
      ["desk settings history", "/admin/settings"],
      ["desk verdicts page", "/admin/verdicts"],
    ];
    for (const lang of LANGS) {
      for (const [name, path] of desk) {
        pages.push({ name, kind: "desk", lang, path, acceptLanguage: lang });
      }
    }
    const mailList = await mail(url, dataDir);
    const mailPages = async () => mailList;
    pages.push(...mailList);
    return { url, pages, mailPages, stop };
  } catch (err) {
    await stop();
    throw err;
  }
}

/** Every <form>'s action and named inputs on a page. */
async function forms(html: string) {
  const out: { action: string; inputs: { name: string; type: string; value: string }[] }[] = [];
  let current: (typeof out)[number] | null = null;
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

/**
 * The pages a subscriber reaches from an email, each one that can be opened
 * again and again with the same answer (the site allows a few sign-ups an
 * hour from one address, so the readers are made once):
 * - reader A, confirmed: "subscription confirmed" (a fresh confirm link of
 *   a confirmed reader answers the same page) and "subscription
 *   preferences" (the email's weekly link);
 * - reader B, never confirmed: "confirm link expired" (a 30-day-old link);
 * - reader C, confirmed then unsubscribed: "unsubscribed".
 */
async function mail(url: string, dataDir: string): Promise<SitePage[]> {
  const privacy = await (await fetch(`${url}/privacy`)).text();
  const form = (await forms(privacy)).find((f) => f.action.includes("/subscribe"));
  if (!form) fail("no subscribe form in the footer of /privacy");
  const emails = ["a", "b", "c"].map(
    (k) => `pre-launch-${k}-${Math.random().toString(36).slice(2, 8)}@example.org`,
  );
  // A person takes a moment to fill the form in.
  await sleep(3000);
  for (const email of emails) {
    const fields: Record<string, string> = {};
    for (const i of form.inputs) {
      if (["submit", "button", "reset", "image", "checkbox", "radio"].includes(i.type)) continue;
      fields[i.name] = i.name === "email" ? email : i.type === "hidden" ? i.value : "";
    }
    const posted = await fetch(new URL(form.action, url), {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin: url,
        referer: `${url}/privacy`,
      },
      body: new URLSearchParams(fields).toString(),
    });
    await posted.arrayBuffer();
  }

  // The private database, found by its table.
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
      if (!readFileSync(path).subarray(0, 16).toString("latin1").startsWith("SQLite format 3"))
        continue;
      try {
        const db = new Database(path, { readonly: true });
        const t = db.query("SELECT name FROM sqlite_master WHERE name='subscribers'").get();
        db.close();
        if (t) return path;
      } catch {}
    }
    return null;
  };
  const file = walk(dataDir);
  if (file === null) fail("subscribing stored no subscriber");
  const row = (email: string) => {
    const db = new Database(file, { readonly: true });
    try {
      return db
        .query("SELECT id, status FROM subscribers WHERE lower(email) = lower(?)")
        .get(email) as { id: string; status: string } | null;
    } finally {
      db.close();
    }
  };
  const ids = emails.map((e) => row(e)?.id);
  if (ids.some((id) => !id)) fail("the subscribe form did not store a row for each reader");
  const [a, b, c] = ids as [string, string, string];
  const keys = join(dataDir, "keys.env");
  const secrets = existsSync(keys)
    ? readFileSync(keys, "utf8")
        .split("\n")
        .map((l) => l.slice(l.indexOf("=") + 1).trim())
        .filter(Boolean)
    : [];
  const confirm = async (secret: string, id: string, at = Date.now()) => {
    const res = await fetch(
      `${url}/confirm?token=${encodeURIComponent(await makeConfirmToken(secret, id, at))}`,
    );
    return res.text();
  };
  let secret = "";
  for (const s of secrets) {
    await confirm(s, a);
    if (row(emails[0] as string)?.status === "confirmed") {
      secret = s;
      break;
    }
  }
  if (secret === "") fail("no confirm link signed with local mode's keys confirms a reader");
  const subscriberToken = async (html: string) => {
    const token = (await forms(html))
      .flatMap((f) => f.inputs)
      .find((i) => i.name === "token" && i.value !== "")?.value;
    if (!token) fail("the confirmed page carries no subscriber token");
    return encodeURIComponent(token);
  };
  const tokenA = await subscriberToken(await confirm(secret, a));
  const tokenC = await subscriberToken(await confirm(secret, c));
  await (await fetch(`${url}/unsubscribe?token=${tokenC}`)).arrayBuffer();
  if (row(emails[2] as string)?.status !== "unsubscribed") fail("reader C could not unsubscribe");
  const fresh = await makeConfirmToken(secret, a, Date.now());
  const old = await makeConfirmToken(secret, b, Date.now() - 30 * 24 * 3600 * 1000);
  const out: SitePage[] = [];
  const add = (name: string, path: string) =>
    out.push({ name, kind: "mail", lang: "en", path, acceptLanguage: "en" });
  add("subscription confirmed", `/confirm?token=${encodeURIComponent(fresh)}`);
  add("confirm link expired", `/confirm?token=${encodeURIComponent(old)}`);
  add("subscription preferences", `/subscription/weekly?token=${tokenA}`);
  add("unsubscribed", `/unsubscribe?token=${tokenC}`);
  return out;
}

/** Where pictures go: `$ONUS_PICTURES`, or nowhere when it is not set. */
export function picture(name: string): string | undefined {
  const dir = process.env.ONUS_PICTURES;
  return dir ? join(dir, name.replace(/[^\w.-]+/g, "_")) : undefined;
}

/**
 * Loads a page and waits until it is what a reader sees: every island
 * hydrated (Preact keeps its tree on the element as `__k`), a few frames,
 * fonts loaded.
 */
export async function open(page: Page, url: string) {
  const res = await page.goto(url, { waitUntil: "load" });
  await page.evaluate(async () => {
    const end = performance.now() + 10_000;
    const cold = () => [...document.querySelectorAll("bd-island")].filter((e) => !("__k" in e));
    while (cold().length > 0 && performance.now() < end) {
      await new Promise((done) => setTimeout(done, 5));
    }
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    await frame();
    await frame();
    await document.fonts.ready;
  });
  return res;
}

let visitors = 0;
/**
 * A browser context for one page's language and colour scheme. Each one is
 * a different reader to the site's search limit (a few searches a minute
 * per reader, #410): locally the limit keys on the `CF-Connecting-IP`
 * header Cloudflare would set, so each context sends its own documentation
 * address (198.51.100.0/24, 203.0.113.0/24). Public pages only: the
 * desk's local sign-in lets in only this machine, which that header would
 * hide.
 */
export async function context(
  browser: Browser,
  p: Pick<SitePage, "acceptLanguage" | "kind">,
  options: { width: number; height?: number; scheme?: "light" | "dark"; reducedMotion?: string },
) {
  return browser.newContext({
    viewport: { width: options.width, height: options.height ?? 900 },
    colorScheme: options.scheme ?? "light",
    reducedMotion: (options.reducedMotion ?? "no-preference") as "reduce" | "no-preference",
    extraHTTPHeaders: {
      "accept-language": p.acceptLanguage,
      ...(p.kind === "public"
        ? {
            "cf-connecting-ip": `${visitors++ % 2 ? "203.0.113" : "198.51.100"}.${(visitors % 250) + 1}`,
          }
        : {}),
    },
    // Lets a check add its own measuring style (the site's CSP allows only its own files).
    bypassCSP: true,
  });
}

/** Checks that a page opened is the page asked for: HTML, not an error, and for the desk, not the sign-in. */
export async function confirmOpened(page: Page, p: SitePage, status: number | undefined) {
  const want404 = p.path.includes("no-such-page");
  if (want404 ? status !== 404 : status !== 200) {
    fail(`${p.name} (${p.lang}, ${p.path}) answered ${status}`);
  }
  if ((await page.locator("main").count()) === 0) fail(`${p.name} (${p.path}) has no <main>`);
  if (
    p.kind === "desk" &&
    p.path.includes("?tab=") &&
    (await page.getByRole("tab").count()) === 0
  ) {
    fail(`${p.name} (${p.lang}): the desk did not open (no tabs), at ${page.url()}`);
  }
}

/**
 * Runs one check with a started site and a browser, always closing both.
 * `body` returns the line that says what was proved; any failure prints one
 * FAIL line and exits 1.
 */
export async function check(body: (site: Site, browser: Browser) => Promise<string>) {
  let site: Site | null = null;
  let browser: Browser | null = null;
  let code = 0;
  try {
    site = await startSite();
    browser = await chromium.launch({ headless: true });
    console.log(`PASS: ${await body(site, browser)}`);
  } catch (error) {
    code = 1;
    console.log(
      `FAIL: ${error instanceof CheckFailed ? error.message : ((error as Error).stack ?? String(error))}`,
    );
  } finally {
    await browser?.close().catch(() => {});
    await site?.stop().catch(() => {});
  }
  process.exit(code);
}

/** Lists failures, the first few in full, as one line. */
export function summary(failures: string[], max = 12): string {
  const shown = failures.slice(0, max).join(" ; ");
  return failures.length > max ? `${shown} ; and ${failures.length - max} more` : shown;
}
