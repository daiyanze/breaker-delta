// Helper (not a check) for the m4-07 checks. It starts `bun run local` the
// way a self-hoster does (fixture sources, the fake model driver, free
// ports, a temporary data folder that `stop()` removes), with the site
// reading the content database (no READ_SOURCE). After the first run has
// registered its tests, it seeds what the review run (M4-06) leaves behind:
// one due test with one verdict the model proposed and no person confirmed.
// Then it finds the desk's controls by crawling the desk from /admin and
// submits them the way a browser does, and reads the verdicts back from the
// content database. No network, no secret.
//
// Pages are read with a query string: the site's page cache keeps only
// pages without one (#70), and the seed is written behind the pipeline's
// back, so no purge tells the cache about it.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);

export const PROPOSED_ID = "vacceptancem407proposed";
export const PROPOSED_REASON = "Acceptance m4-07: three outside reports agree with the test.";
const HOUR = 60 * 60 * 1000;

async function openDb(file, readonly) {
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

export async function launch() {
  const dataDir = mkdtempSync(join(tmpdir(), "bd-m4-07-"));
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
        () => no(new Error(`launcher did not start and finish its first run:\n${output}`)),
        120000,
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
        no(new Error(`launcher exited with ${code}:\n${output}`));
      });
    });
    return { ...urls, dataDir, file: join(dataDir, "content.db"), output: () => output, stop };
  } catch (err) {
    await stop();
    throw err;
  }
}

/**
 * Seeds the state the review run leaves: the first registered test is made
 * due an hour ago, and the model has proposed "hit" for it (status
 * proposed, no editor). Returns the test and its topic's slug.
 */
export async function seedProposed(local) {
  const db = await openDb(local.file, false);
  try {
    const test = db.get(
      `SELECT p.id AS id, p.topic_id AS topicId, t.slug AS slug FROM predictions p
       JOIN topics t ON t.id = p.topic_id ORDER BY p.registered_at, p.id LIMIT 1`,
    );
    if (!test) throw new Error("the first run registered no test, so there is nothing to review");
    const now = Date.now();
    db.run("UPDATE predictions SET due_at = ? WHERE id = ?", now - HOUR, test.id);
    db.run(
      `INSERT INTO verdicts (id, prediction_id, outcome, status, lang, reason, evidence_ids,
        revises, writer, editor, decided_at)
       VALUES (?, ?, 'hit', 'proposed', 'en', ?, '[]', NULL, 'fake', NULL, ?)`,
      PROPOSED_ID,
      test.id,
      PROPOSED_REASON,
      now - 60 * 1000,
    );
    return test;
  } finally {
    db.close();
  }
}

/** Every verdict row of a test, oldest first, every column. */
export async function verdictsOf(local, predictionId) {
  const db = await openDb(local.file, true);
  try {
    return db.all(
      "SELECT * FROM verdicts WHERE prediction_id = ? ORDER BY decided_at, rowid",
      predictionId,
    );
  } finally {
    db.close();
  }
}

const decode = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replace(/&amp;/g, "&");

/** The text a reader sees in a piece of HTML. */
export const textOf = (html) =>
  decode(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

function attrs(tag) {
  const out = {};
  const re = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const body = tag.replace(/^<\s*[\w-]+/, "").replace(/\/?>$/, "");
  for (const m of body.matchAll(re)) out[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? "");
  return out;
}

/**
 * The forms of a page: fields as a browser would submit them (unchecked
 * boxes and disabled fields left out), and the submit buttons apart.
 */
export function parseForms(html, pageUrl) {
  const forms = [];
  for (const m of html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/gi)) {
    const a = attrs(m[0].slice(0, m[0].indexOf(">") + 1));
    const fields = [];
    const buttons = [];
    const re =
      /<input\b[^>]*>|<select\b[^>]*>[\s\S]*?<\/select>|<textarea\b[^>]*>[\s\S]*?<\/textarea>|<button\b[^>]*>[\s\S]*?<\/button>/gi;
    for (const f of m[1].matchAll(re)) {
      const text = f[0];
      const fa = attrs(text.slice(0, text.indexOf(">") + 1));
      if ("disabled" in fa) continue;
      if (/^<button/i.test(text)) {
        const type = (fa.type ?? "submit").toLowerCase();
        if (type === "submit") {
          buttons.push({ name: fa.name ?? null, value: fa.value ?? "", label: textOf(text), fa });
        }
        continue;
      }
      if (/^<input/i.test(text)) {
        const type = (fa.type ?? "text").toLowerCase();
        if (type === "submit" || type === "image") {
          buttons.push({ name: fa.name ?? null, value: fa.value ?? "", label: fa.value ?? "", fa });
          continue;
        }
        if (!fa.name || ["button", "reset", "file"].includes(type)) continue;
        if (type === "checkbox" || type === "radio") {
          fields.push({
            name: fa.name,
            kind: type,
            attrs: fa,
            value: fa.value ?? "on",
            unchecked: !("checked" in fa),
          });
          continue;
        }
        fields.push({ name: fa.name, kind: type, attrs: fa, value: fa.value ?? "" });
      } else if (/^<select/i.test(text)) {
        if (!fa.name) continue;
        const options = [...text.matchAll(/<option\b[^>]*>([\s\S]*?)(?=<option\b|<\/select>)/gi)]
          .map((o) => {
            const oa = attrs(o[0].slice(0, o[0].indexOf(">") + 1));
            return {
              value: oa.value ?? textOf(o[1]),
              selected: "selected" in oa,
              disabled: "disabled" in oa,
            };
          })
          .filter((o) => !o.disabled);
        const chosen = options.find((o) => o.selected) ?? options[0];
        fields.push({
          name: fa.name,
          kind: "select",
          attrs: fa,
          options: options.map((o) => o.value),
          value: chosen ? chosen.value : "",
        });
      } else {
        if (!fa.name) continue;
        const body = text.slice(text.indexOf(">") + 1).replace(/<\/textarea>$/i, "");
        fields.push({
          name: fa.name,
          kind: "textarea",
          attrs: fa,
          value: decode(body.replace(/^\n/, "")),
        });
      }
    }
    forms.push({
      method: (a.method ?? "get").toLowerCase(),
      action: new URL(a.action ?? "", pageUrl).href,
      enctype: (a.enctype ?? "application/x-www-form-urlencoded").toLowerCase(),
      fields,
      buttons,
      html: m[0],
      pageUrl,
    });
  }
  return forms;
}

/** Whether a form acts on one of `ids`: a field carries it, or the action names it. */
const actsOn = (form, ids) =>
  ids.some(
    (id) =>
      form.action.includes(id) ||
      form.fields.some((f) => f.value === id || (f.attrs.value ?? "") === id),
  );

/** Crawls the desk from /admin (three levels of /admin links): every POST form acting on `ids`. */
export async function deskForms(site, ids) {
  const seen = new Set();
  let queue = [new URL("/admin", site).href];
  const visited = [];
  const found = [];
  for (let depth = 0; depth < 4 && queue.length > 0; depth++) {
    const next = [];
    for (const url of queue) {
      if (seen.has(url)) continue;
      seen.add(url);
      const res = await fetch(url, { headers: { "accept-language": "en" } });
      const html = await res.text();
      visited.push(`${new URL(url).pathname} ${res.status}`);
      if (res.status !== 200) continue;
      for (const form of parseForms(html, res.url)) {
        if (form.method === "post" && actsOn(form, ids)) found.push(form);
      }
      for (const m of html.matchAll(/<a\b[^>]*\shref\s*=\s*"([^"]*)"/gi)) {
        const href = new URL(decode(m[1]), res.url);
        href.hash = "";
        if (href.origin !== new URL(site).origin) continue;
        if (!/^\/admin(\/|$)/.test(href.pathname) || /sign-out/.test(href.pathname)) continue;
        next.push(href.href);
      }
    }
    queue = next;
  }
  return { forms: found, visited };
}

const says = (re, form, button) =>
  [
    form.action,
    button?.name ?? "",
    button?.value ?? "",
    button?.label ?? "",
    ...(button ? [] : form.buttons.map((b) => `${b.name ?? ""} ${b.value} ${b.label}`)),
  ].some((s) => re.test(s));

/** The control that confirms the proposed verdict as it stands: a form and its button. */
export function confirmControl(forms) {
  for (const form of forms) {
    const button = form.buttons.find((b) => says(/confirm/i, form, b));
    if (button) return { form, button };
  }
  for (const form of forms) {
    if (form.buttons.length <= 1 && says(/confirm/i, form, null)) {
      return { form, button: form.buttons[0] ?? null };
    }
  }
  return null;
}

/** The field choosing an outcome: a select or radio group offering "miss". */
function outcomeField(form) {
  const select = form.fields.find(
    (f) => f.kind === "select" && f.options.some((o) => /^miss$/i.test(o)),
  );
  if (select) return { name: select.name, value: select.options.find((o) => /^miss$/i.test(o)) };
  const radio = form.fields.find((f) => f.kind === "radio" && /^miss$/i.test(f.value));
  return radio ? { name: radio.name, value: radio.value } : null;
}

/** The field for the reason: a textarea, or a text field named for it. */
function reasonField(form) {
  return (
    form.fields.find((f) => f.kind === "textarea") ??
    form.fields.find((f) => /reason/i.test(f.name) && !["hidden", "radio"].includes(f.kind))
  );
}

/**
 * The control that rules differently (overrule, or revise a confirmed
 * verdict): a form with an outcome choice and a reason, and the button that
 * sends a new ruling rather than confirming.
 */
export function ruleControl(forms) {
  for (const form of forms) {
    const outcome = outcomeField(form);
    const reason = reasonField(form);
    if (!outcome || !reason) continue;
    const button =
      form.buttons.find((b) => says(/revis|overrul|overturn|change|differ/i, form, b)) ??
      form.buttons.find((b) => !says(/confirm/i, form, b)) ??
      form.buttons[0] ??
      null;
    return { form, button, outcome, reason };
  }
  return null;
}

/**
 * Submits a control as a browser would, from a desk page (same Origin):
 * the rendered values, `set` (field name -> value) over them, and the
 * button's own name and value. Follows redirects; returns the first status.
 */
export async function submit(control, site, set = {}) {
  const { form, button } = control;
  const pairs = [];
  const radios = new Set();
  for (const f of form.fields) {
    if (f.name in set) {
      if (f.kind === "radio") {
        if (!radios.has(f.name)) pairs.push([f.name, String(set[f.name])]);
        radios.add(f.name);
        continue;
      }
      pairs.push([f.name, String(set[f.name])]);
      continue;
    }
    if (f.unchecked) continue;
    pairs.push([f.name, f.value]);
  }
  if (button?.name) pairs.push([button.name, button.value]);
  const action = button?.fa.formaction
    ? new URL(button.fa.formaction, form.pageUrl).href
    : form.action;
  const origin = new URL(site).origin;
  const headers = { origin, referer: form.pageUrl, "accept-language": "en" };
  let body;
  if (form.enctype === "multipart/form-data") {
    body = new FormData();
    for (const [k, v] of pairs) body.append(k, v);
  } else {
    body = new URLSearchParams(pairs).toString();
    headers["content-type"] = "application/x-www-form-urlencoded";
  }
  let res = await fetch(action, { method: "POST", headers, body, redirect: "manual" });
  const first = res.status;
  for (let i = 0; i < 5 && res.status >= 300 && res.status < 400; i++) {
    const location = res.headers.get("location");
    if (!location) break;
    await res.arrayBuffer();
    res = await fetch(new URL(location, action), { redirect: "manual" });
  }
  await res.arrayBuffer();
  return first;
}

let reads = 0;
/** A page of the site, fresh (a query string keeps it out of the page cache). */
export async function page(site, path) {
  reads += 1;
  const url = new URL(path, site);
  url.searchParams.set("acceptance", `m4-07-${reads}`);
  const res = await fetch(url, { headers: { "accept-language": "en" } });
  return { status: res.status, html: await res.text(), url: url.href };
}

/** The track record's row for a topic: the innermost list item with a stamp linking to its page. */
export function rowFor(html, slug) {
  const link = new RegExp(`href="[^"]*/topic/${slug}"`);
  const href = { test: (li) => link.test(li) && /class="(?:[^"]*\s)?Stamp[\s"]/.test(li) };
  const items = [...html.matchAll(/<li\b[^>]*>(?:(?!<li\b)[\s\S])*?<\/li>/gi)].map((m) => m[0]);
  const direct = items.find((li) => href.test(li));
  if (direct) return direct;
  // A row holding a nested list: the smallest outer item with the link.
  const starts = [...html.matchAll(/<li\b/gi)].map((m) => m.index);
  let best = null;
  for (const start of starts) {
    let depth = 0;
    const re = /<li\b|<\/li>/gi;
    re.lastIndex = start;
    for (let m = re.exec(html); m; m = re.exec(html)) {
      depth += m[0].toLowerCase() === "</li>" ? -1 : 1;
      if (depth === 0) {
        const li = html.slice(start, m.index + 5);
        if (href.test(li) && (best === null || li.length < best.length)) best = li;
        break;
      }
    }
  }
  return best;
}

/** The text of each stamp in a piece of HTML (an element whose class names a Stamp). */
export function stampsIn(html) {
  const out = [];
  const re = /<(\w+)\b[^>]*\bclass="(?:[^"]*\s)?Stamp(?:\s[^"]*)?"[^>]*>/gi;
  for (const m of html.matchAll(re)) {
    const tag = m[1];
    const rest = html.slice(m.index + m[0].length);
    const close = new RegExp(`</${tag}>`, "i").exec(rest);
    out.push(textOf(close ? rest.slice(0, close.index) : rest));
  }
  return out;
}

/** The text of each struck-through element (`<s>`, `<del>`, `<strike>`). */
export function struckIn(html) {
  return [...html.matchAll(/<(s|del|strike)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => textOf(m[2]));
}

/**
 * Saves a picture of `path` into $ONUS_PICTURES when it is set and the
 * browser of `bun run ui:browser` is there; returns what it did.
 */
export async function picture(site, path, name) {
  const dir = process.env.ONUS_PICTURES;
  if (!dir) return "ONUS_PICTURES not set, no picture saved";
  mkdirSync(dir, { recursive: true });
  let browser;
  try {
    const require = createRequire(join(ROOT, "apps/web/package.json"));
    const { chromium } = require("playwright-core");
    browser = await chromium.launch();
    const tab = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const url = new URL(path, site);
    url.searchParams.set("acceptance", `m4-07-picture-${name}`);
    await tab.goto(url.href);
    const file = join(dir, `${name}.png`);
    await tab.screenshot({ path: file, fullPage: true });
    return `picture saved: ${file}`;
  } catch (err) {
    return `no picture saved (${err instanceof Error ? err.message.split("\n")[0] : err})`;
  } finally {
    await browser?.close();
  }
}
