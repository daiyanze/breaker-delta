// Helper (not a check) for the analytics checks.
//
// `launch()` starts `bun run local` the way a self-hoster does
// (apps/local/start.ts): fixture sources, the fake model driver, free ports,
// a temporary data folder that `stop()` removes. It waits for the first run.
// No network, no secret.
//
// `configure()` turns the visit counters on or off the way an editor does:
// in the desk's Settings tab (/admin?tab=settings), it finds each tool by
// its product name (Umami, Plausible, Google Analytics), types its ID into
// the text field that follows the name, sets the switch that follows it,
// and saves the form. It then opens the tab again and reads back what was
// kept. A tool with no such field and switch is reported as missing.
//
// `visit()` opens the public site in a fresh browser context, as a new
// visitor: every request to another host is recorded and aborted (there is
// no network), and requests to the site itself are recorded too. What the
// page asks the browser to load tells whether a tool is loaded:
// - Google Analytics: a request to a Google tag host, or any request or
//   script element naming the measurement ID;
// - Umami: a request or script element naming the website ID, or a request
//   to an Umami host;
// - Plausible: a request or script element naming the domain, or a request
//   to a Plausible host.
// The choice bar is found by its two buttons, "Allow" and "No thanks" (the
// request's own words), both visible.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);

const require = createRequire(join(ROOT, "apps/web/package.json"));
const { chromium } = require("playwright-core");

export const DESKTOP = { width: 1440, height: 1000 };
export const PHONE = { width: 390, height: 844 };
export const SMALL = { width: 320, height: 640 };
export const DAY = 24 * 60 * 60 * 1000;

/** The IDs the checks type in: valid in form, made up, unique on the page. */
export const IDS = {
  umami: "4f0c6a2e-9b1d-4e57-8a3c-15acc0155a11",
  plausible: "acceptance155.example.com",
  ga: "G-ACC155TEST",
};
/** The tools by key, with the name the desk shows for each. */
export const TOOLS = [
  { key: "umami", name: "Umami" },
  { key: "plausible", name: "Plausible" },
  { key: "ga", name: "Google Analytics" },
];
/** Public pages a visitor opens. */
export const PAGES = ["/", "/about", "/privacy"];

const GA_HOST =
  /(^|\.)(googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net)$/i;
const UMAMI_HOST = /umami/i;
const PLAUSIBLE_HOST = /plausible/i;

/** A failure because the work is not there or is wrong (not a setup error). */
export class Fail extends Error {}

/** The content database, with Bun's or Node's SQLite, whichever runs the check. */
export async function openDb(file, readonly = true) {
  if (globalThis.Bun) {
    const { Database } = await import("bun:sqlite");
    const db = new Database(file, readonly ? { readonly: true } : { readwrite: true });
    return {
      all: (q, ...p) => db.query(q).all(...p),
      close: () => db.close(),
    };
  }
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(file, { readOnly: readonly });
  return {
    all: (q, ...p) => db.prepare(q).all(...p),
    close: () => db.close(),
  };
}

export async function sql(local, q, ...p) {
  const db = await openDb(local.file, true);
  try {
    return db.all(q, ...p);
  } finally {
    db.close();
  }
}

/** The stored settings JSON (the single row of `settings`), parsed. */
export async function storedSettings(local) {
  const row = (await sql(local, "SELECT json FROM settings ORDER BY id LIMIT 1"))[0];
  if (!row) throw new Error("setup: no settings row is stored");
  return JSON.parse(row.json);
}

export async function launch() {
  const dataDir = mkdtempSync(join(tmpdir(), "bd-analytics-"));
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith("BD_") || key.startsWith("DESK_")) delete env[key];
  }
  for (const key of ["PROBE_TOKEN", "REPORT_TOKEN", "READ_SOURCE", "FIXTURE_SET"]) delete env[key];
  Object.assign(env, {
    BD_DATA_DIR: dataDir,
    BD_SOURCES: "fixtures",
    BD_PORT: "0",
    BD_WEB_PORT: "0",
    BD_TICK_SECONDS: "3600",
    MODEL_DRIVER: "fake",
    DESK_SIGN_IN: "local",
  });
  const child = spawn("bun", ["apps/local/start.ts"], { env, stdio: ["ignore", "pipe", "pipe"] });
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
    rmSync(dataDir, { recursive: true, force: true });
  };
  try {
    const urls = await new Promise((ok, no) => {
      const timer = setTimeout(
        () => no(new Error(`setup: the launcher did not finish its first run:\n${output}`)),
        150000,
      );
      const poll = setInterval(() => {
        const m = /\[local\] pipeline (\S+), site (\S+),/.exec(output);
        if (m && /\[pipeline\] tick (\{|failed)/.test(output)) {
          clearTimeout(timer);
          clearInterval(poll);
          ok({ pipeline: m[1], site: m[2] });
        }
      }, 100);
      child.on("exit", (code) => {
        clearTimeout(timer);
        clearInterval(poll);
        no(new Error(`setup: the launcher exited with ${code}:\n${output}`));
      });
    });
    const local = {
      ...urls,
      origin: new URL(urls.site).origin,
      dataDir,
      file: join(dataDir, "content.db"),
      output: () => output,
      stop,
    };
    const run = (await sql(local, "SELECT status FROM runs ORDER BY started_at DESC LIMIT 1"))[0];
    if (run?.status !== "done") {
      throw new Error(`setup: the first run ended ${run?.status ?? "missing"}, not done`);
    }
    return local;
  } catch (err) {
    await stop();
    throw err;
  }
}

export async function browser() {
  return chromium.launch();
}

function contextOptions(options = {}) {
  return {
    viewport: options.viewport ?? DESKTOP,
    colorScheme: options.colorScheme ?? "light",
    locale: "en-US",
    reducedMotion: "reduce",
    ...(options.storageState ? { storageState: options.storageState } : {}),
    extraHTTPHeaders: { "accept-language": "en", ...(options.headers ?? {}) },
  };
}

// ------------------------------------------------------------------ desk

/** The desk's Settings tab, signed in (local sign-in), and its panel. */
export async function openSettings(b, local, options = {}) {
  const context = await b.newContext(contextOptions(options));
  const page = await context.newPage();
  await page.goto(`${local.site}/admin?tab=settings`, { waitUntil: "networkidle" });
  if ((await page.getByRole("tab").count()) === 0) {
    throw new Error(`setup: the desk did not open at ${page.url()}`);
  }
  return { context, page, panel: settingsPanel(page) };
}

export function settingsPanel(page) {
  return page.locator("[role=tabpanel]:visible, main:not(:has([role=tabpanel]))").first();
}

/**
 * In the Settings panel: for each tool, the switch and the text field that
 * follow its name in reading order, before another tool's name. Marks them
 * `data-acc-switch=<key>` and `data-acc-field=<key>`, and the smallest
 * element holding the name and both `data-acc-row=<key>`. Returns the keys
 * found with both, and for the others what is missing.
 */
export async function markTools(page) {
  return settingsPanel(page).evaluate((root, tools) => {
    for (const a of ["data-acc-switch", "data-acc-field", "data-acc-row"]) {
      for (const el of root.querySelectorAll(`[${a}]`)) el.removeAttribute(a);
    }
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return st.visibility !== "hidden" && st.display !== "none" && (r.width > 0 || r.height > 0);
    };
    const isSwitch = (el) =>
      (el.matches("input[type=checkbox]") || el.getAttribute("role") === "switch") &&
      (visible(el) || (el.closest("label") && visible(el.closest("label"))));
    const isField = (el) =>
      el.matches(
        "input:not([type]), input[type=text], input[type=url], input[type=search], textarea",
      ) && visible(el);
    const nodes = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = walker.currentNode; n; n = walker.nextNode()) nodes.push(n);
    const found = {};
    for (const tool of tools) {
      const others = tools.filter((t) => t.key !== tool.key).map((t) => t.name);
      found[tool.key] = { switch: false, field: false };
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.nodeType !== 3 || !n.textContent.includes(tool.name)) continue;
        if (!n.parentElement || !visible(n.parentElement)) continue;
        let sw = null;
        let field = null;
        for (let j = i + 1; j < nodes.length && !(sw && field); j++) {
          const m = nodes[j];
          if (m.nodeType === 3) {
            if (others.some((o) => m.textContent.includes(o))) break;
            continue;
          }
          if (!sw && isSwitch(m)) sw = m;
          if (!field && isField(m)) field = m;
        }
        if (sw || field) {
          found[tool.key] = { switch: Boolean(sw), field: Boolean(field) };
        }
        if (sw && field) {
          sw.setAttribute("data-acc-switch", tool.key);
          field.setAttribute("data-acc-field", tool.key);
          let row = n.parentElement;
          while (row && !(row.contains(sw) && row.contains(field))) row = row.parentElement;
          if (row) row.setAttribute("data-acc-row", tool.key);
          break;
        }
      }
    }
    return found;
  }, TOOLS);
}

/** Problems with the Settings tab's tools, as sentences; none when all three are there. */
export function toolProblems(found) {
  const out = [];
  for (const tool of TOOLS) {
    const f = found[tool.key];
    if (!f.switch && !f.field)
      out.push(`the Settings tab has no switch and ID field for ${tool.name}`);
    else if (!f.switch) out.push(`the Settings tab has no switch for ${tool.name}`);
    else if (!f.field) out.push(`the Settings tab has no ID field for ${tool.name}`);
  }
  return out;
}

/** What the Settings tab shows for each tool now: { key: { on, id } }. */
export async function readTools(page) {
  const found = await markTools(page);
  const problems = toolProblems(found);
  if (problems.length > 0) throw new Fail(problems.join("; "));
  const out = {};
  for (const tool of TOOLS) {
    const sw = page.locator(`[data-acc-switch=${tool.key}]`);
    const on =
      (await sw.evaluate((el) =>
        el.matches("input") ? el.checked : el.getAttribute("aria-checked") === "true",
      )) === true;
    const id = await page.locator(`[data-acc-field=${tool.key}]`).inputValue();
    out[tool.key] = { on, id };
  }
  return out;
}

async function setSwitch(page, key, on) {
  const sw = page.locator(`[data-acc-switch=${key}]`);
  const now = await sw.evaluate((el) =>
    el.matches("input") ? el.checked : el.getAttribute("aria-checked") === "true",
  );
  if (now === on) return;
  try {
    await sw.click({ timeout: 3000 });
  } catch {
    // A hidden checkbox inside its label: click what a person sees.
    await sw.evaluate((el) => (el.closest("label") ?? el).click());
  }
}

/**
 * Fills the Settings tab for `want` ({ umami?, plausible?, ga? }: an ID to
 * turn the tool on with it, `false` to turn it off, absent to leave it) and
 * submits the form holding the switches. Returns the HTTP status of the
 * answer to the submit.
 */
export async function submitTools(page, want, options = {}) {
  const found = await markTools(page);
  const problems = toolProblems(found).filter((p) =>
    TOOLS.some((t) => want[t.key] !== undefined && p.endsWith(t.name)),
  );
  if (problems.length > 0) throw new Fail(problems.join("; "));
  let form = null;
  for (const tool of TOOLS) {
    const v = want[tool.key];
    if (v === undefined) continue;
    if (v === false) {
      await setSwitch(page, tool.key, false);
    } else {
      await setSwitch(page, tool.key, true);
      await markTools(page);
      await page.locator(`[data-acc-field=${tool.key}]`).fill(v);
    }
    form = page.locator(`form:has([data-acc-switch=${tool.key}])`).first();
  }
  if (form === null) return null;
  const submit = form
    .locator("button[type=submit], button:not([type]), input[type=submit]")
    .first();
  if ((await submit.count()) === 0) throw new Fail("the form with the switches has no save button");
  if (options.serverOnly) {
    // Leave the judging to the server: no browser-side validation.
    await form.evaluate((f) => {
      f.noValidate = true;
      for (const el of f.querySelectorAll("[pattern], [maxlength], [required]")) {
        el.removeAttribute("pattern");
        el.removeAttribute("maxlength");
        el.removeAttribute("required");
      }
    });
  }
  const posted = page
    .waitForResponse((r) => r.request().method() === "POST", { timeout: 15000 })
    .catch(() => null);
  await submit.click();
  const response = await posted;
  await page.waitForLoadState("networkidle");
  return response === null ? null : response.status();
}

/**
 * Turns the tools on or off through the desk (see `submitTools`), then
 * opens the Settings tab again and checks that it kept what was asked.
 */
export async function configure(b, local, want) {
  const { context, page } = await openSettings(b, local);
  try {
    await submitTools(page, want);
    await page.goto(`${local.site}/admin?tab=settings`, { waitUntil: "networkidle" });
    const now = await readTools(page);
    const wrong = [];
    for (const tool of TOOLS) {
      const v = want[tool.key];
      if (v === undefined) continue;
      if (v === false && now[tool.key].on) wrong.push(`${tool.name} is still on`);
      if (v !== false && (!now[tool.key].on || now[tool.key].id !== v)) {
        wrong.push(
          `${tool.name} was not kept on with its ID (on: ${now[tool.key].on}, ID: "${now[tool.key].id}")`,
        );
      }
    }
    if (wrong.length > 0) throw new Fail(`after saving the Settings tab: ${wrong.join("; ")}`);
    return now;
  } finally {
    await context.close();
  }
}

// ------------------------------------------------------------------ visitor

/** A new visitor's browser context; see the top for what is recorded. */
export async function visitor(b, local, options = {}) {
  const context = await b.newContext(contextOptions(options));
  if (options.fixedTime !== undefined)
    await context.clock.setFixedTime(new Date(options.fixedTime));
  if (options.initScript) await context.addInitScript(options.initScript);
  const requests = [];
  await context.route("**/*", (route) => {
    const url = route.request().url();
    requests.push(url);
    if (url.startsWith(local.origin) || url.startsWith("data:") || url.startsWith("blob:")) {
      return route.continue();
    }
    return route.abort();
  });
  const page = await context.newPage();
  return { context, page, requests };
}

/** Opens a path and lets the page's scripts run. */
export async function open(page, local, path) {
  await page.goto(`${local.site}${path}`, { waitUntil: "load" });
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(400);
}

/** Every script element's src and attribute values, on the current page. */
async function scripts(page) {
  return page
    .evaluate(() =>
      [...document.querySelectorAll("script")].map((s) => ({
        src: s.src || "",
        attrs: [...s.attributes].map((a) => `${a.name}=${a.value}`).join(" "),
        names: [...s.attributes].map((a) => [a.name, a.value]),
      })),
    )
    .catch(() => []);
}

function host(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

/** Which tools the page asked for: requests so far, and the current page's scripts. */
export async function loaded(page, requests) {
  const s = await scripts(page);
  const ga =
    requests.some((u) => GA_HOST.test(host(u)) || u.includes(IDS.ga)) ||
    s.some((x) => GA_HOST.test(host(x.src)) || x.src.includes(IDS.ga));
  const umami =
    requests.some((u) => u.includes(IDS.umami) || UMAMI_HOST.test(host(u))) ||
    s.some((x) => x.attrs.includes(IDS.umami));
  const plausible =
    requests.some((u) => u.includes(IDS.plausible) || PLAUSIBLE_HOST.test(host(u))) ||
    s.some((x) => x.attrs.includes(IDS.plausible));
  return { ga, umami, plausible, scripts: s };
}

/** Waits up to `ms` for Google Analytics to be asked for. */
export async function waitForGa(page, requests, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if ((await loaded(page, requests)).ga) return true;
    await page.waitForTimeout(200);
  }
  return false;
}

/** The bar's two buttons, when both are visible; else null. */
export async function bar(page) {
  const allow = page.getByRole("button", { name: /^\s*allow\s*$/i });
  const no = page.getByRole("button", { name: /^\s*no thanks\s*$/i });
  const a = await firstVisible(allow);
  const n = await firstVisible(no);
  if (!a || !n) return null;
  return { allow: a, no: n };
}

async function firstVisible(locator) {
  const count = await locator.count();
  for (let i = 0; i < count; i++) {
    if (await locator.nth(i).isVisible()) return locator.nth(i);
  }
  return null;
}

/** Clicks a bar button and lets what it starts run. */
export async function answer(page, which) {
  const found = await bar(page);
  if (!found) throw new Fail("the choice bar is not shown");
  await found[which].click();
  await page.waitForTimeout(500);
}

/** The footer link "Cookie choice" (its name starts so), visible; else null. */
export async function footerLink(page) {
  const links = page.locator(
    "footer a, footer button, [role=contentinfo] a, [role=contentinfo] button",
  );
  const count = await links.count();
  for (let i = 0; i < count; i++) {
    const l = links.nth(i);
    const name = ((await l.innerText().catch(() => "")) || "").trim();
    if (/^cookie choice/i.test(name) && (await l.isVisible())) return l;
  }
  return null;
}

/** The browser's cookies for the site, and what the page sees in `document.cookie`. */
export async function cookies(context, page) {
  const jar = await context.cookies();
  const doc = await page.evaluate(() => document.cookie).catch(() => "");
  return { jar, doc };
}

/**
 * The storage a visitor would have `ms` later: cookies the browser would
 * have dropped by then (expired, or kept only for the session) removed.
 */
export async function laterState(context, at) {
  const state = await context.storageState();
  state.cookies = state.cookies.filter((c) => c.expires !== -1 && c.expires * 1000 > at);
  return state;
}

/** Saves a picture when $ONUS_PICTURES is set; returns its path or null. */
export async function picture(page, name, fullPage = false) {
  const dir = process.env.ONUS_PICTURES;
  if (!dir) return null;
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `analytics-${name}.png`);
  await page.screenshot({ path, fullPage });
  return path;
}

/** Runs `code` with Bun in the repository (the contracts are TypeScript). */
export function bunEval(code) {
  const r = spawnSync("bun", ["-e", code], { cwd: ROOT, encoding: "utf8" });
  return { status: r.status, out: (r.stdout || "") + (r.stderr || "") };
}

/**
 * Runs a check body with an instance and a browser; turns a `Fail` into
 * "FAIL: <what>: <why>" and exit 1, and success into one PASS line.
 */
export async function check(what, body) {
  let local = null;
  let b = null;
  try {
    local = await launch();
    b = await browser();
    const proved = await body(local, b);
    console.log(`PASS: ${proved}`);
  } catch (err) {
    if (err instanceof Fail) {
      console.error(`FAIL: ${what}: ${err.message}`);
      process.exitCode = 1;
    } else {
      console.error(`ERROR: ${what}: ${err?.stack ?? err}`);
      process.exitCode = 2;
    }
  } finally {
    if (b) await b.close();
    if (local) await local.stop();
  }
}

/**
 * Runs in the page: colour helpers. `rgb(a)` text to [r, g, b, a]; WCAG 2
 * luminance and contrast; the colour behind an element.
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
 * Runs in the page: the bar's box, the outermost fixed or sticky ancestor
 * of both buttons, else their nearest common ancestor. Marks it
 * `data-acc-bar`. Needs the buttons marked `data-acc-allow` and `data-acc-no`.
 */
export async function markBar(page) {
  const found = await bar(page);
  if (!found) return null;
  await found.allow.evaluate((el) => el.setAttribute("data-acc-allow", ""));
  await found.no.evaluate((el) => el.setAttribute("data-acc-no", ""));
  await page.evaluate(() => {
    for (const el of document.querySelectorAll("[data-acc-bar]"))
      el.removeAttribute("data-acc-bar");
    const a = document.querySelector("[data-acc-allow]");
    const n = document.querySelector("[data-acc-no]");
    let lca = a;
    while (lca && !lca.contains(n)) lca = lca.parentElement;
    let pick = lca;
    for (let e = lca; e && e !== document.body; e = e.parentElement) {
      const p = getComputedStyle(e).position;
      if (p === "fixed" || p === "sticky") pick = e;
    }
    pick.setAttribute("data-acc-bar", "");
  });
  return { ...found, box: page.locator("[data-acc-bar]") };
}
