// Helper (not a check) for the desk-tabs checks.
//
// `launch()` starts `bun run local` the way a self-hoster does
// (apps/local/start.ts): fixture sources, the fake model driver, free
// ports, a temporary data folder that `stop()` removes, the site reading
// the content database the pipeline writes. It waits for the first run.
// The desk's sign-in is set through configuration: `local` (this machine)
// or `password` (a password made here). A provider key is put in the
// environment under `PROVIDER_REF`, made here too. No network, no secret.
//
// `seed()` then adds what a desk needs to act on, behind the pipeline's back
// (the first run of fixtures leaves no due test and no provider):
// - one summary provider in the settings, whose key is the reference
//   `PROVIDER_REF`;
// - the first registered test made due, with a verdict the model proposed
//   ("hit") that no person confirmed, as the review run (M4-06) leaves it.
//
// The rest are browser helpers (playwright-core from apps/web, the browser
// of `bun run ui:browser`): sign in, open a tab by clicking it, find what a
// person sees in its panel, submit a form through any preview step, save
// pictures to $ONUS_PICTURES.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);

const require = createRequire(join(ROOT, "apps/web/package.json"));
const { chromium } = require("playwright-core");

/** `design/strings/desk-shell.json`: the approved desk strings, { en, zh, ja }. */
export const STRINGS = JSON.parse(readFileSync("design/strings/desk-shell.json", "utf8"));
export const S = STRINGS.en;
export const DESKTOP = { width: 1440, height: 1000 };
export const PHONE = { width: 390, height: 844 };
/** The five tabs, in order: their key in the strings and a short name. */
export const TABS = [
  { key: "t1", name: "Settings" },
  { key: "t2", name: "Verdicts" },
  { key: "t3", name: "Topics" },
  { key: "t4", name: "Corrections" },
  { key: "t5", name: "Scans" },
];

export const PROVIDER_REF = "DESK_TABS_PROVIDER_KEY";
export const PROVIDER = {
  name: "Acceptance provider",
  baseUrl: "http://127.0.0.1:9/v1",
  apiKeyRef: PROVIDER_REF,
  model: "acceptance-model-1",
};
export const PROPOSED_ID = "vdesktabsproposed";
const HOUR = 60 * 60 * 1000;

/** The content database, with Bun's or Node's SQLite, whichever runs the check. */
export async function openDb(file, readonly = true) {
  if (globalThis.Bun) {
    const { Database } = await import("bun:sqlite");
    const db = new Database(file, readonly ? { readonly: true } : { readwrite: true });
    return {
      all: (q, ...p) => db.query(q).all(...p),
      get: (q, ...p) => db.query(q).get(...p),
      run: (q, ...p) => db.query(q).run(...p),
      close: () => db.close(),
    };
  }
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(file, { readOnly: readonly });
  return {
    all: (q, ...p) => db.prepare(q).all(...p),
    get: (q, ...p) => db.prepare(q).get(...p),
    run: (q, ...p) => db.prepare(q).run(...p),
    close: () => db.close(),
  };
}

/** One query on the instance's database, read-only. */
export async function sql(local, q, ...p) {
  const db = await openDb(local.file, true);
  try {
    return db.all(q, ...p);
  } finally {
    db.close();
  }
}

export async function launch(method = "local") {
  const dataDir = mkdtempSync(join(tmpdir(), "bd-desk-tabs-"));
  const secret = randomBytes(18).toString("hex");
  const password = method === "password" ? `pw-${randomBytes(12).toString("hex")}` : null;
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
    DESK_SIGN_IN: method,
    [PROVIDER_REF]: secret,
    ...(password === null ? {} : { DESK_PASSWORD: password }),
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
      method,
      dataDir,
      file: join(dataDir, "content.db"),
      secret,
      password,
      output: () => output,
      /** Every byte of every file in the data folder, as text. */
      files: () =>
        readdirSync(dataDir, { recursive: true })
          .map((f) => join(dataDir, String(f)))
          .map((f) => {
            try {
              return readFileSync(f).toString("latin1");
            } catch {
              return "";
            }
          })
          .join("\n"),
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

/** Adds the provider and the proposed verdict (see the top). Returns what it seeded. */
export async function seed(local) {
  const db = await openDb(local.file, false);
  try {
    const row = db.get("SELECT id, json FROM settings ORDER BY id LIMIT 1");
    if (!row) throw new Error("setup: the first run stored no settings");
    const current = JSON.parse(row.json);
    current.summarizeProviders = [PROVIDER];
    db.run("UPDATE settings SET json = ? WHERE id = ?", JSON.stringify(current), row.id);

    const test = db.get(
      `SELECT p.id AS id, p.topic_id AS topicId, p.criterion AS criterion, t.slug AS slug
       FROM predictions p JOIN topics t ON t.id = p.topic_id
       ORDER BY p.registered_at, p.id LIMIT 1`,
    );
    if (!test) throw new Error("setup: the first run registered no test to review");
    const now = Date.now();
    db.run("UPDATE predictions SET due_at = ? WHERE id = ?", now - HOUR, test.id);
    db.run(
      `INSERT INTO verdicts (id, prediction_id, outcome, status, lang, reason, evidence_ids,
        revises, writer, editor, decided_at)
       VALUES (?, ?, 'hit', 'proposed', 'en', ?, '[]', NULL, 'fake', NULL, ?)`,
      PROPOSED_ID,
      test.id,
      "Acceptance desk-tabs: the outside reports agree with the test.",
      now - 60 * 1000,
    );
    return { test, settings: current };
  } finally {
    db.close();
  }
}

export async function browser() {
  return chromium.launch();
}

/** A signed-in desk page at /admin; the password method signs in through its form. */
export async function openDesk(b, local, options = {}) {
  const context = await b.newContext({
    viewport: options.viewport ?? DESKTOP,
    colorScheme: options.colorScheme ?? "light",
    locale: "en-US",
    extraHTTPHeaders: { "accept-language": "en" },
    reducedMotion: "reduce",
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
  if ((await page.getByRole("tab").count()) === 0) {
    throw new Error(`setup: the desk did not open at ${page.url()}`);
  }
  return { context, page };
}

/** The visible tabs, in order. */
export async function tabs(page) {
  const all = page.getByRole("tab");
  const out = [];
  for (let i = 0; i < (await all.count()); i++) {
    const tab = all.nth(i);
    if (await tab.isVisible()) out.push(tab);
  }
  return out;
}

/**
 * Opens tab `i` (0 Settings ... 4 Scans) by clicking it, as a person does,
 * and returns the panel it shows: the visible tab panel, or `main`.
 */
export async function openTab(page, i) {
  const found = await tabs(page);
  const want = S[TABS[i].key].replace(/\s*[(（].*$/, "");
  const tab = found[i];
  const name = tab ? ((await tab.innerText()) || "").trim() : "";
  if (!tab || !name.startsWith(want)) {
    throw new Error(`no tab "${want}" in place ${i + 1} (tabs: ${found.length})`);
  }
  await Promise.all([page.waitForLoadState("networkidle"), tab.click()]);
  await page.waitForTimeout(150);
  return panel(page);
}

/** The panel on show: the visible `tabpanel`, else `main`. */
export function panel(page) {
  return page.locator("[role=tabpanel]:visible, main:not(:has([role=tabpanel]))").first();
}

/** What a person reads in a locator, spaces collapsed. */
export async function textOf(locator) {
  return ((await locator.innerText().catch(() => "")) || "").replace(/\s+/g, " ").trim();
}

/** The `HH:MM` of an instant in UTC and in this machine's zone. */
export function clocks(ms) {
  const f = (tz) =>
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      ...(tz ? { timeZone: tz } : {}),
    }).format(new Date(ms));
  return [...new Set([f("UTC"), f(undefined)])];
}

/**
 * What each tab must hold before it can be judged, from what the desk has
 * to show (problems; none when the content is there). In the panel:
 * - Settings: a control labelled "Scan every"; the summary provider's name
 *   and model; for each source group, its name with a switch (a checkbox or
 *   a switch) and a number or choice for its minimum interval in one row.
 * - Verdicts: the waiting test's text and a control to confirm it.
 * - Topics: a field to find a topic.
 * - Corrections: a choice of summary, the two actions (correct, retract)
 *   and a field for the public note.
 * - Scans: the first run: its time (HH:MM) and its "Done".
 */
export async function contentProblems(page, i, local, seeded) {
  const p = panel(page);
  const text = await textOf(p);
  const out = [];
  const name = TABS[i].name;
  if (i === 0) {
    if ((await p.getByLabel(S.ivL).count()) === 0) out.push(`no control labelled "${S.ivL}"`);
    if (!text.includes(PROVIDER.name) || !text.includes(PROVIDER.model)) {
      out.push("the summary provider (name and model) is not shown");
    }
    const groups = await sql(local, "SELECT id, name FROM source_groups ORDER BY id");
    const missing = [];
    for (const g of groups) {
      const ok = await p.evaluate((el, gname) => {
        const controls = [
          ...el.querySelectorAll("input[type=checkbox], [role=switch], input[type=number], select"),
        ];
        // The smallest element holding the group's name and both controls.
        const rows = [...el.querySelectorAll("*")].filter(
          (r) =>
            r.innerText?.includes(gname) &&
            controls.some((c) => r.contains(c) && (c.type === "checkbox" || c.role === "switch")) &&
            controls.some((c) => r.contains(c) && (c.type === "number" || c.tagName === "SELECT")),
        );
        return rows.some((r) => {
          // Not a container of other groups' rows: it names no other control twice.
          const box = r.getBoundingClientRect();
          return box.height > 0 && box.height < 400;
        });
      }, g.name);
      if (!ok) missing.push(g.name);
    }
    if (missing.length > 0) {
      out.push(
        `${missing.length} of ${groups.length} source groups have no row with a switch and a minimum interval (e.g. ${missing.slice(0, 3).join(", ")})`,
      );
    }
  } else if (i === 1) {
    if (!text.includes(seeded.test.criterion.trim().slice(0, 40))) {
      out.push("the waiting test's text is not shown");
    }
    if ((await p.getByRole("button", { name: /confirm/i }).count()) === 0) {
      out.push("no button to confirm the proposed verdict");
    }
  } else if (i === 2) {
    if ((await p.locator("input[type=search], [role=searchbox], input[type=text]").count()) === 0) {
      out.push("no field to find a topic");
    }
  } else if (i === 3) {
    if ((await p.locator("select, [role=listbox], input[type=radio][name]").count()) === 0) {
      out.push("no choice of summary");
    }
    if ((await p.getByLabel(S.fxA1).count()) === 0 || (await p.getByLabel(S.fxA2).count()) === 0) {
      out.push(`no actions "${S.fxA1}" and "${S.fxA2}"`);
    }
    if ((await p.locator("textarea").count()) === 0) out.push("no field for the public note");
  } else if (i === 4) {
    const run = (
      await sql(local, "SELECT started_at AS at FROM runs ORDER BY started_at LIMIT 1")
    )[0];
    if (!clocks(run.at).some((c) => text.includes(c)))
      out.push("the first scan's time is not shown");
    if (!text.includes(S.rnD)) out.push(`the first scan is not shown "${S.rnD}"`);
  }
  return out.map((m) => `${name}: ${m}`);
}

/** Saves a full-page picture when $ONUS_PICTURES is set; returns its path or null. */
export async function picture(page, name) {
  const dir = process.env.ONUS_PICTURES;
  if (!dir) return null;
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `desk-tabs-${name}.png`);
  await page.screenshot({ path, fullPage: true });
  return path;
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
 * Submits a desk form the way a person does, through a preview step if the
 * desk shows one: clicks `button`, and while `done()` is still false, clicks
 * the button that sends the same thing on (a submit button in a form that
 * still carries `carry`, the text typed into it, or else one named like the
 * first), up to two more times. Returns how many clicks it took, or null
 * when nothing was stored.
 */
export async function submitThrough(page, button, done, carry = null) {
  const label = ((await button.innerText().catch(() => "")) || "").trim();
  await Promise.all([page.waitForLoadState("networkidle"), button.click()]);
  await page.waitForTimeout(250);
  for (let step = 1; step <= 3; step++) {
    if (await done()) return step;
    if (step === 3) break;
    const next = await page.evaluate(
      ({ carry, label }) => {
        const buttons = [
          ...document.querySelectorAll(
            "main button:not([type=button]):not([type=reset]), main input[type=submit]",
          ),
        ].filter((b) => b.offsetParent !== null && !b.disabled);
        const carries = (b) =>
          carry !== null &&
          b.form &&
          [...b.form.elements].some((e) => typeof e.value === "string" && e.value.includes(carry));
        const named = (b) =>
          label !== "" && (b.innerText || b.value || "").trim().startsWith(label.slice(0, 6));
        const pick = buttons.filter(carries).at(-1) ?? buttons.find(named) ?? null;
        if (!pick) return false;
        pick.setAttribute("data-desk-tabs-next", "1");
        return true;
      },
      { carry, label },
    );
    if (!next) break;
    const b = page.locator("[data-desk-tabs-next]").last();
    await Promise.all([page.waitForLoadState("networkidle"), b.click()]);
    await page.waitForTimeout(250);
  }
  return null;
}
