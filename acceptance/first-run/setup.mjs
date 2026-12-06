// Helper (not a check) for the first-run checks.
//
// `launch()` starts `bun run local` the way a self-hoster does
// (apps/local/start.ts) on a fresh install: fixture sources, free ports, an
// empty temporary folder that `stop()` removes. That folder holds the data
// folder (BD_DATA_DIR), the process's home and XDG folders, and is its
// working folder, so whatever the launcher writes (a local config file
// included) lands there and goes with it. Outbound HTTP goes to a proxy that
// refuses every connection (HTTP_PROXY, HTTPS_PROXY on a closed port), so
// no model provider or other host is ever reached: a key test to a hosted
// provider gets no answer. `driver: "fake"` runs the fake model driver
// (MODEL_DRIVER=fake), which stands in for every model, so topics and waves
// form from the fixtures; `driver: null` runs the provider chains from the
// settings, as an install with no fake driver does. It does not wait for a
// scan: on a first run the scan is the setup's fourth step.
//
// The rest are browser helpers (playwright-core from apps/web, the browser
// of `bun run ui:browser`): open the desk at /admin, read each setup step's
// look (done, in progress, not started) from what a person sees, pick a
// provider, go on with a step, finish the setup, switch the desk language,
// save pictures to $ONUS_PICTURES. Every text comes from
// design/strings/desk-setup.json (and desk-shell.json for the desk's tabs).
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);

const require = createRequire(join(ROOT, "apps/web/package.json"));
const { chromium } = require("playwright-core");

/** The approved setup strings, { en, zh, ja }. */
export const STRINGS = JSON.parse(readFileSync("design/strings/desk-setup.json", "utf8"));
export const S = STRINGS.en;
/** The approved desk strings (tabs, Settings), { en, zh, ja }. */
export const SHELL = JSON.parse(readFileSync("design/strings/desk-shell.json", "utf8"));
export const LANGS = ["en", "zh", "ja"];
export const DESKTOP = { width: 1440, height: 1000 };
export const PHONE = { width: 390, height: 844 };
export const HEADINGS = (lang = "en") => [1, 2, 3, 4].map((n) => STRINGS[lang][`s${n}`]);

/** "Step 2 of 4" for step `n`, in `lang`, from the approved "now". */
export function nowLabel(n, lang = "en") {
  return STRINGS[lang].now.replace("2", String(n));
}

/** The front page's empty-state title (board 17) in `lang`, from the site's strings. */
export function emptyTitle(lang = "en") {
  const text = readFileSync(`apps/web/src/core/strings/${lang}.ts`, "utf8");
  const m = /"empty\.title":\s*"([^"]+)"/.exec(text);
  if (!m) throw new Error(`setup: no empty.title in the site's ${lang} strings`);
  return m[1];
}

/** The content database, with Bun's or Node's SQLite, read-only. */
export async function openDb(file) {
  if (globalThis.Bun) {
    const { Database } = await import("bun:sqlite");
    const db = new Database(file, { readonly: true });
    return { all: (q, ...p) => db.query(q).all(...p), close: () => db.close() };
  }
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(file, { readOnly: true });
  return { all: (q, ...p) => db.prepare(q).all(...p), close: () => db.close() };
}

/** One read-only query on the instance's database; [] while it has no such table. */
export async function sql(local, q, ...p) {
  let db;
  try {
    db = await openDb(local.file);
    return db.all(q, ...p);
  } catch (err) {
    if (/no such table|unable to open|SQLITE_CANTOPEN|database is locked/i.test(String(err))) {
      return [];
    }
    throw err;
  } finally {
    db?.close();
  }
}

/** Runs that have ended (done or failed). */
export async function endedRuns(local) {
  return sql(
    local,
    "SELECT slot, status FROM runs WHERE status <> 'running' OR finished_at IS NOT NULL",
  );
}

export async function launch({ driver = "fake", signIn = "local" } = {}) {
  const root = mkdtempSync(join(tmpdir(), "bd-first-run-"));
  const dataDir = join(root, "data");
  const home = join(root, "home");
  mkdirSync(home, { recursive: true });
  const password = signIn === "password" ? `pw-${randomBytes(12).toString("hex")}` : null;
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(BD_|DESK_|MODEL_|XDG_)/.test(key) || /_proxy$/i.test(key)) delete env[key];
  }
  for (const key of ["PROBE_TOKEN", "REPORT_TOKEN", "READ_SOURCE", "FIXTURE_SET"]) delete env[key];
  for (const key of Object.keys(env)) {
    if (/API_KEY|_TOKEN|SECRET/i.test(key)) delete env[key];
  }
  Object.assign(env, {
    HOME: home,
    XDG_CONFIG_HOME: join(home, ".config"),
    XDG_DATA_HOME: join(home, ".local", "share"),
    HTTP_PROXY: "http://127.0.0.1:9",
    HTTPS_PROXY: "http://127.0.0.1:9",
    http_proxy: "http://127.0.0.1:9",
    https_proxy: "http://127.0.0.1:9",
    NO_PROXY: "localhost,127.0.0.1,::1",
    no_proxy: "localhost,127.0.0.1,::1",
    BD_DATA_DIR: dataDir,
    BD_SOURCES: "fixtures",
    BD_PORT: "0",
    BD_WEB_PORT: "0",
    BD_TICK_SECONDS: "3600",
    DESK_SIGN_IN: signIn,
    ...(driver === null ? {} : { MODEL_DRIVER: driver }),
    ...(password === null ? {} : { DESK_PASSWORD: password }),
  });
  const child = spawn("bun", [join(ROOT, "apps/local/start.ts")], {
    env,
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  const read = (chunk) => {
    output += chunk;
  };
  child.stdout.on("data", read);
  child.stderr.on("data", read);
  const stop = async () => {
    child.removeAllListeners("exit");
    if (child.exitCode === null && child.signalCode === null) {
      await new Promise((done) => {
        child.once("exit", done);
        child.kill("SIGKILL");
      });
    }
    rmSync(root, { recursive: true, force: true });
  };
  try {
    const urls = await new Promise((ok, no) => {
      const timer = setTimeout(
        () => no(new Error(`setup: the launcher did not start:\n${output}`)),
        60000,
      );
      const poll = setInterval(() => {
        const m = /\[local\] pipeline (\S+), site (\S+),/.exec(output);
        if (m) {
          clearTimeout(timer);
          clearInterval(poll);
          ok({ pipeline: m[1], site: m[2] });
        }
      }, 50);
      child.on("exit", (code) => {
        clearTimeout(timer);
        clearInterval(poll);
        no(new Error(`setup: the launcher exited with ${code}:\n${output}`));
      });
    });
    return {
      ...urls,
      root,
      dataDir,
      file: join(dataDir, "content.db"),
      password,
      output: () => output,
      /** Every file under the instance's folder: [{ path (relative), text }]. */
      files: () =>
        readdirSync(root, { recursive: true })
          .map((f) => join(root, String(f)))
          .filter((f) => {
            try {
              return statSync(f).isFile();
            } catch {
              return false;
            }
          })
          .map((f) => {
            let text = "";
            try {
              text = readFileSync(f).toString("latin1");
            } catch {}
            return { path: relative(root, f), text };
          }),
      stop,
    };
  } catch (err) {
    await stop();
    throw err;
  }
}

export async function browser() {
  return chromium.launch();
}

/** A desk page at /admin, signed in through the password form when there is one. */
export async function openDesk(b, local, options = {}) {
  const context = await b.newContext({
    viewport: options.viewport ?? DESKTOP,
    colorScheme: options.colorScheme ?? "light",
    locale: "en-US",
    extraHTTPHeaders: { "accept-language": "en" },
    reducedMotion: "reduce",
    bypassCSP: true,
  });
  const page = await context.newPage();
  await page.goto(`${local.site}/admin`, { waitUntil: "networkidle" });
  if (local.password !== null && (await page.locator('input[type="password"]').count()) > 0) {
    await page.locator('input[type="password"]').first().fill(local.password);
    await Promise.all([
      page.waitForURL((u) => !u.pathname.endsWith("/sign-in"), { timeout: 10000 }),
      page.locator('input[type="password"]').first().press("Enter"),
    ]);
    await page.waitForLoadState("networkidle");
  }
  return { context, page };
}

/** Back to /admin, as a person reopening the desk. */
export async function reopen(page, local) {
  await page.goto(`${local.site}/admin`, { waitUntil: "networkidle" });
}

/** What a person reads in a locator, spaces collapsed. */
export async function textOf(locator) {
  return ((await locator.innerText().catch(() => "")) || "").replace(/\s+/g, " ").trim();
}

/** True when the page shows the setup: its title and the four steps' names. */
export async function setupShown(page, lang = "en") {
  const text = await textOf(page.locator("body"));
  return text.includes(STRINGS[lang].title) && HEADINGS(lang).every((h) => text.includes(h));
}

/** Why the page is not the setup (empty when it is). */
export async function setupProblems(page, lang = "en") {
  const text = await textOf(page.locator("body"));
  const out = [];
  if (!text.includes(STRINGS[lang].title)) out.push(`no title "${STRINGS[lang].title}"`);
  const missing = HEADINGS(lang).filter((h) => !text.includes(h));
  if (missing.length > 0) out.push(`no step named ${missing.map((m) => `"${m}"`).join(", ")}`);
  return out.length === 0
    ? []
    : [`the desk at ${page.url()} shows no first-run setup: ${out.join("; ")}`];
}

/**
 * Runs in the page: `stepBox(n)` is the element holding step n: the
 * smallest visible element around the step's name that also holds one of
 * the three looks (done, "Step n of 4", not yet) and no other step's name.
 * `look(box, n)` reads its look.
 */
const STEP_HELPERS = `
  const norm = (s) => (s || "").replace(/\\s+/g, " ").trim();
  const visible = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
  const look = (box, n) => {
    const t = norm(box.innerText);
    if (t.includes(L.now[n - 1])) return "now";
    if (t.includes(L.done)) return "done";
    if (t.includes(L.todo)) return "todo";
    return null;
  };
  const stepBox = (n) => {
    const name = L.headings[n - 1];
    const others = L.headings.filter((_, i) => i !== n - 1);
    const starts = [...document.querySelectorAll("body *")].filter(
      (e) => visible(e) && norm(e.innerText) === name,
    );
    for (const s of starts) {
      for (let e = s; e && e !== document.body; e = e.parentElement) {
        const t = norm(e.innerText);
        if (others.some((o) => t.includes(o))) break;
        if (look(e, n) !== null) return e;
      }
    }
    return null;
  };
`;

function labels(lang) {
  const s = STRINGS[lang];
  return {
    headings: HEADINGS(lang),
    now: [1, 2, 3, 4].map((n) => nowLabel(n, lang)),
    done: s.done,
    todo: s.todo,
  };
}

/** Each step's look, in order: "done", "now", "todo", or null (not found). */
export async function stepLooks(page, lang = "en") {
  return page.evaluate(
    ({ L, helpers }) =>
      new Function(
        "L",
        `${helpers} return [1,2,3,4].map((n) => { const b = stepBox(n); return b ? look(b, n) : null; });`,
      )(L),
    { L: labels(lang), helpers: STEP_HELPERS },
  );
}

/** The step a person is on: the first one not done (1-4), or 0 when all are done. */
export function current(looks) {
  const i = looks.findIndex((l) => l !== "done");
  return i + 1;
}

/** A locator for step n's box (marked in the page), or null. */
export async function stepLocator(page, n, lang = "en") {
  const found = await page.evaluate(
    ({ L, helpers, n }) =>
      new Function(
        "L",
        "n",
        `${helpers} document.querySelectorAll("[data-first-run-step]").forEach((e) => e.removeAttribute("data-first-run-step"));
         const b = stepBox(n); if (!b) return false; b.setAttribute("data-first-run-step", String(n)); return true;`,
      )(L, n),
    { L: labels(lang), helpers: STEP_HELPERS, n },
  );
  return found ? page.locator(`[data-first-run-step="${n}"]`) : null;
}

/**
 * Picks the summary provider in step 2: "none" (no summaries, headlines
 * only), "local" (a local model), or "hosted" (the first offered that is
 * neither). A choice among radios or in a select.
 */
export async function chooseProvider(page, which, lang = "en") {
  const s = STRINGS[lang];
  const box = await stepLocator(page, 2, lang);
  if (box === null) throw new Error("no step 2 on the page");
  const picked = await box.evaluate(
    (el, { which, none, loc }) => {
      const norm = (t) => (t || "").replace(/\s+/g, " ").trim();
      el.querySelectorAll("[data-first-run-pick]").forEach((e) => {
        e.removeAttribute("data-first-run-pick");
      });
      const fits = (name) =>
        which === "none"
          ? name.includes(none)
          : which === "local"
            ? name.includes(loc)
            : name !== "" && !name.includes(none) && !name.includes(loc);
      for (const r of el.querySelectorAll("input[type=radio], [role=radio]")) {
        const name = norm(
          [...(r.labels ?? [])].map((l) => l.innerText).join(" ") ||
            r.getAttribute("aria-label") ||
            r.closest("label")?.innerText ||
            r.innerText,
        );
        if (fits(name)) {
          r.setAttribute("data-first-run-pick", "radio");
          return "radio";
        }
      }
      for (const sel of el.querySelectorAll("select")) {
        const o = [...sel.options].find((o) => fits(norm(o.text)));
        if (o) {
          sel.setAttribute("data-first-run-pick", o.value);
          return "select";
        }
      }
      return null;
    },
    { which, none: s.none, loc: s.loc },
  );
  if (picked === null) throw new Error(`step 2 offers no provider choice "${which}"`);
  const target = box.locator("[data-first-run-pick]").first();
  if (picked === "radio") await target.click();
  else await target.selectOption(await target.getAttribute("data-first-run-pick"));
  await page.waitForTimeout(150);
}

/**
 * Clicks step n's button that goes on: "Save and continue", or for step 4
 * one named "Run the first scan" (or the Scans tab's "Run a scan now").
 * Returns false when the step has no such button.
 */
export async function goOn(page, n, lang = "en", names = null) {
  const s = STRINGS[lang];
  const box = await stepLocator(page, n, lang);
  if (box === null) return false;
  const wanted = names ?? (n === 4 ? [s.s4, s.save, SHELL[lang].rnB] : [s.save]);
  const marked = await box.evaluate((el, wanted) => {
    const norm = (t) => (t || "").replace(/\s+/g, " ").trim();
    el.querySelectorAll("[data-first-run-go]").forEach((e) => {
      e.removeAttribute("data-first-run-go");
    });
    const buttons = [...el.querySelectorAll("button, input[type=submit], [role=button]")].filter(
      (b) => b.getClientRects().length > 0 && !b.disabled,
    );
    const b = buttons.find((b) =>
      wanted.includes(norm(b.innerText || b.value || b.getAttribute("aria-label"))),
    );
    if (!b) return false;
    b.setAttribute("data-first-run-go", "1");
    return true;
  }, wanted);
  if (!marked) return false;
  await Promise.all([
    page.waitForLoadState("networkidle"),
    box.locator("[data-first-run-go]").click(),
  ]);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(300);
  return true;
}

/**
 * Goes through the setup as a person does, from where it is, until step
 * `until` is the one to do (or to the end with `until` 5): step 1 kept as
 * configured, step 2 with `provider` ("none" by default), step 3 with the
 * starter groups, step 4 run and waited for (up to 4 minutes) until a run
 * has ended and the desk no longer shows step 4 unfinished. Throws with
 * what a person would see when a step does not go on.
 */
export async function goThrough(page, local, { until = 5, provider = "none", lang = "en" } = {}) {
  let tries = 0;
  for (;;) {
    if (!(await setupShown(page, lang))) {
      if (until === 5 && (await endedRuns(local)).length > 0) return;
      throw new Error((await setupProblems(page, lang))[0] ?? "the setup went away");
    }
    const looks = await stepLooks(page, lang);
    if (looks.some((l) => l === null)) {
      throw new Error(
        `cannot tell each step's look (done, ${nowLabel(1, lang)}, ${STRINGS[lang].todo}): ${JSON.stringify(looks)}`,
      );
    }
    const n = current(looks);
    if (n === 0 || n >= until) {
      if (n === 0 && until === 5 && (await endedRuns(local)).length === 0) {
        throw new Error("every step shows done but no scan has ended");
      }
      return;
    }
    if (++tries > 8)
      throw new Error(`the setup does not go past step ${n}: ${JSON.stringify(looks)}`);
    if (n === 2) await chooseProvider(page, provider, lang);
    if (!(await goOn(page, n, lang))) {
      throw new Error(`step ${n} has no button to go on (looks: ${JSON.stringify(looks)})`);
    }
    if (n === 4) {
      const deadline = Date.now() + 240000;
      for (;;) {
        await page.waitForTimeout(2000);
        await reopen(page, local);
        const ended = (await endedRuns(local)).length > 0;
        const shown = await setupShown(page, lang);
        const done = !shown || current(await stepLooks(page, lang)) === 0;
        if (ended && done) break;
        if (Date.now() > deadline) throw new Error("the first scan did not end within 4 minutes");
      }
    }
  }
}

/** Switches the desk's language with its language form (POST /admin/language), back on /admin. */
export async function deskLanguage(page, local, lang) {
  // Wait for the POST's answer and the page it leads to: the submit only
  // schedules the navigation, and a goto before it ends would cancel it.
  const landed = page.waitForNavigation({ waitUntil: "networkidle", timeout: 15000 });
  const answered = page.waitForResponse(
    (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/admin/language",
    { timeout: 15000 },
  );
  await page.evaluate((l) => {
    const f = document.createElement("form");
    f.method = "post";
    f.action = "/admin/language";
    const i = document.createElement("input");
    i.name = "lang";
    i.value = l;
    f.append(i);
    document.body.append(f);
    f.submit();
  }, lang);
  await answered;
  await landed;
  await reopen(page, local);
  return (await page.locator("html").getAttribute("lang")) === lang;
}

/** Saves a full-page picture when $ONUS_PICTURES is set; returns its path or null. */
export async function picture(page, name) {
  const dir = process.env.ONUS_PICTURES;
  if (!dir) return null;
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `first-run-${name}.png`);
  await page.screenshot({ path, fullPage: true });
  return path;
}

/** The front page's HTML, as a reader's browser gets it. */
export async function frontPage(local, lang = "en") {
  const res = await fetch(`${local.site}/`, { headers: { "accept-language": lang } });
  return res.text();
}

/** Runs in the page: colour helpers (rgba, WCAG luminance and contrast, the colour behind). */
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
