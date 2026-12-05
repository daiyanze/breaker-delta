// Helper (not a check). Starts `bun run local` the way a self-hoster does
// (fixture sources, the fake model driver, free ports, a temporary data
// folder that `stop()` removes), finds the desk's Settings form by crawling
// the desk from /admin, submits it the way a browser does, and reads the
// stored settings back from the content database. No network, no secret.
//
// The Settings form is found by its fields: a POST form under /admin with a
// field for `runIntervalMinutes` and one for `waveThreshold`, the names the
// settings carry in `@bd/contracts` (a field name may wrap the key, as in
// `settings.waveThreshold` or `settings[waveThreshold]`).
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const PROBE_TOKEN = "acceptance-m4-02-probe";

export async function launch() {
  const dataDir = mkdtempSync(join(tmpdir(), "bd-m4-02-"));
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith("BD_") || key.startsWith("DESK_")) delete env[key];
  }
  delete env.PROBE_TOKEN;
  delete env.REPORT_TOKEN;
  Object.assign(env, {
    BD_DATA_DIR: dataDir,
    BD_SOURCES: "fixtures",
    BD_PORT: "0",
    BD_WEB_PORT: "0",
    BD_TICK_SECONDS: "3600",
    MODEL_DRIVER: "fake",
    READ_SOURCE: "fixtures",
    PROBE_TOKEN,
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
      await new Promise((resolve) => {
        child.once("exit", resolve);
        child.kill("SIGKILL");
      });
    }
    rmSync(dataDir, { recursive: true, force: true });
  };
  try {
    // Started, and the first tick (which runs at start) has finished, so the
    // settings row exists and the next run needs a new slot.
    const urls = await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`launcher did not start and finish its first tick:\n${output}`)),
        120000,
      );
      const poll = setInterval(() => {
        const m = /\[local\] pipeline (\S+), site (\S+),/.exec(output);
        if (m && /\[pipeline\] tick (\{|failed)/.test(output)) {
          clearTimeout(timer);
          clearInterval(poll);
          resolve({ pipeline: m[1], site: m[2] });
        }
      }, 100);
      child.on("exit", (code) => {
        clearTimeout(timer);
        clearInterval(poll);
        reject(new Error(`launcher exited with ${code}:\n${output}`));
      });
    });
    return { ...urls, dataDir, output: () => output, stop };
  } catch (err) {
    await stop();
    throw err;
  }
}

/** The stored settings JSON and the number of history rows. */
export async function stored(dataDir) {
  const file = join(dataDir, "content.db");
  let db;
  if (globalThis.Bun) {
    const { Database } = await import("bun:sqlite");
    db = new Database(file, { readonly: true });
    try {
      const row = db.query("SELECT json FROM settings WHERE id = 1").get();
      const count = db.query("SELECT COUNT(*) AS n FROM settings_history").get();
      return { settings: row ? JSON.parse(row.json) : null, history: Number(count.n) };
    } finally {
      db.close();
    }
  }
  const { DatabaseSync } = await import("node:sqlite");
  db = new DatabaseSync(file, { readOnly: true });
  try {
    const row = db.prepare("SELECT json FROM settings WHERE id = 1").get();
    const count = db.prepare("SELECT COUNT(*) AS n FROM settings_history").get();
    return { settings: row ? JSON.parse(row.json) : null, history: Number(count.n) };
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
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replace(/&amp;/g, "&");

function attrs(tag) {
  const out = {};
  const re = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const body = tag.replace(/^<\s*[\w-]+/, "").replace(/\/?>$/, "");
  for (const m of body.matchAll(re)) {
    out[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return out;
}

/**
 * The forms of a page, each with its fields as a browser would submit them
 * (submit buttons, unchecked boxes and disabled fields left out), in order.
 */
export function parseForms(html, pageUrl) {
  const forms = [];
  for (const m of html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/gi)) {
    const a = attrs(m[0].slice(0, m[0].indexOf(">") + 1));
    const inner = m[1];
    const fields = [];
    const re =
      /<input\b[^>]*>|<select\b[^>]*>[\s\S]*?<\/select>|<textarea\b[^>]*>[\s\S]*?<\/textarea>/gi;
    for (const f of inner.matchAll(re)) {
      const text = f[0];
      const open = text.slice(0, text.indexOf(">") + 1);
      const fa = attrs(open);
      if (!fa.name || "disabled" in fa) continue;
      if (/^<input/i.test(text)) {
        const type = (fa.type ?? "text").toLowerCase();
        if (["submit", "button", "reset", "image", "file"].includes(type)) continue;
        if ((type === "checkbox" || type === "radio") && !("checked" in fa)) {
          fields.push({ name: fa.name, kind: type, attrs: fa, value: null, unchecked: true });
          continue;
        }
        const value = fa.value ?? (type === "checkbox" || type === "radio" ? "on" : "");
        fields.push({ name: fa.name, kind: type, attrs: fa, value });
      } else if (/^<select/i.test(text)) {
        const options = [...text.matchAll(/<option\b[^>]*>([\s\S]*?)(?=<option\b|<\/select>)/gi)]
          .map((o) => {
            const oa = attrs(o[0].slice(0, o[0].indexOf(">") + 1));
            const label = decode(o[1].replace(/<[^>]*>/g, "").trim());
            return {
              value: oa.value ?? label,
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
      html: m[0],
    });
  }
  return forms;
}

function named(f, key) {
  const k = key.toLowerCase();
  const n = f.name.toLowerCase();
  return n === k || n.endsWith(`.${k}`) || n.endsWith(`[${k}]`) || n.endsWith(`-${k}`);
}

/**
 * The field for a settings key, if the form has one. For a radio group, the
 * checked radio (with the group's values as `options`).
 */
export function fieldFor(form, key) {
  const all = form.fields.filter((f) => named(f, key));
  if (all.length === 0) return undefined;
  if (all[0].kind === "radio") {
    const checked = all.find((f) => !f.unchecked) ?? all[0];
    return { ...checked, options: all.map((f) => f.attrs.value ?? "on") };
  }
  return all.find((f) => !f.unchecked) ?? all[0];
}

/** Crawls the desk from /admin (two levels of /admin links) for the Settings form. */
export async function findSettingsForm(site) {
  const seen = new Set();
  let queue = [new URL("/admin", site).href];
  const visited = [];
  for (let depth = 0; depth < 3 && queue.length > 0; depth++) {
    const next = [];
    for (const url of queue) {
      if (seen.has(url)) continue;
      seen.add(url);
      const res = await fetch(url, { redirect: "follow" });
      const html = await res.text();
      visited.push(`${new URL(url).pathname} ${res.status}`);
      if (res.status !== 200) continue;
      for (const form of parseForms(html, res.url)) {
        if (
          form.method === "post" &&
          fieldFor(form, "runIntervalMinutes") &&
          fieldFor(form, "waveThreshold")
        ) {
          return { pageUrl: res.url, form, visited };
        }
      }
      for (const m of html.matchAll(/<a\b[^>]*\shref\s*=\s*"([^"]*)"/gi)) {
        const href = new URL(decode(m[1]), res.url);
        href.hash = "";
        if (href.origin !== new URL(site).origin) continue;
        if (!/^\/admin(\/|$)/.test(href.pathname)) continue;
        if (/sign-out/.test(href.pathname)) continue;
        next.push(href.href);
      }
    }
    queue = next;
  }
  return { pageUrl: null, form: null, visited };
}

/**
 * Submits `form` as a browser would, from a desk page (same Origin), with
 * `changes` (settings key -> value) applied over the rendered values.
 * Returns the final response after following redirects, and its text.
 */
export async function submit(form, site, changes) {
  const pairs = [];
  const used = new Set();
  const radioDone = new Set();
  for (const f of form.fields) {
    const key = Object.keys(changes).find((k) => named(f, k));
    if (key !== undefined && f.kind === "radio") {
      // Choosing a value in a radio group: the group sends that one value.
      if (!radioDone.has(key)) pairs.push([f.name, String(changes[key])]);
      radioDone.add(key);
      used.add(key);
      continue;
    }
    if (f.unchecked) continue;
    let value = f.value;
    if (key !== undefined) {
      value = String(changes[key]);
      used.add(key);
    }
    pairs.push([f.name, value]);
  }
  for (const key of Object.keys(changes)) {
    if (!used.has(key)) throw new Error(`the Settings form has no field for ${key}`);
  }
  const origin = new URL(site).origin;
  let body;
  const headers = { origin, referer: form.action };
  if (form.enctype === "multipart/form-data") {
    body = new FormData();
    for (const [k, v] of pairs) body.append(k, v);
  } else {
    body = new URLSearchParams(pairs).toString();
    headers["content-type"] = "application/x-www-form-urlencoded";
  }
  let res = await fetch(form.action, { method: "POST", headers, body, redirect: "manual" });
  const firstStatus = res.status;
  for (let i = 0; i < 5 && res.status >= 300 && res.status < 400; i++) {
    const location = res.headers.get("location");
    if (!location) break;
    await res.arrayBuffer();
    res = await fetch(new URL(location, form.action), { redirect: "manual" });
  }
  return { firstStatus, status: res.status, text: await res.text() };
}

/** The value a fresh load of the Settings page shows for `key`. */
export async function shownValue(site, key) {
  const { form } = await findSettingsForm(site);
  if (!form) return undefined;
  return fieldFor(form, key)?.value;
}
