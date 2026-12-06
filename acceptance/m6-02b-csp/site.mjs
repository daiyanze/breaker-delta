// Helper (not a check) for the CSP checks. Runs under node.
//
// `start()` runs serve.ts with Bun: the local site on fixture data, on a
// free port, and returns its address and page paths. `stop()` closes its
// standard input and kills it. No network, no secret, no file left behind.
//
// `policies(headers, html)` reads the Content-Security-Policy a document is
// sent with: every `content-security-policy` header (a Report-Only one does
// not count: it blocks nothing) and every `<meta http-equiv>` one in the
// HTML, each parsed into directives.
//
// `scriptSources(policy)` is the list a browser applies to script elements:
// `script-src-elem`, else `script-src`, else `default-src` (CSP Level 3);
// null when the policy does not restrict scripts at all.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);

const require = createRequire(join(ROOT, "apps/web/package.json"));
export const { chromium } = require("playwright-core");

/** A failure because the work is not there or is wrong (not a setup error). */
export function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

export async function start() {
  const child = spawn("bun", [join(ROOT, "acceptance/m6-02b-csp/serve.ts")], {
    cwd: ROOT,
    stdio: ["pipe", "pipe", "pipe"],
  });
  let out = "";
  let err = "";
  child.stderr.on("data", (c) => {
    err += c;
  });
  const info = await new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error(`setup: the site did not start:\n${err}`)), 60000);
    child.stdout.on("data", (c) => {
      out += c;
      const line = out.split("\n").find((l) => l.startsWith("{"));
      if (line && out.includes("\n")) {
        clearTimeout(timer);
        ok(JSON.parse(line));
      }
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      no(new Error(`setup: the site exited with ${code}:\n${err}`));
    });
  });
  const stop = async () => {
    child.removeAllListeners("exit");
    if (child.exitCode !== null || child.signalCode !== null) return;
    await new Promise((done) => {
      child.once("exit", done);
      child.stdin.end();
      setTimeout(() => child.kill("SIGKILL"), 3000).unref();
    });
  };
  process.on("exit", () => child.kill("SIGKILL"));
  return { url: info.url, origin: new URL(info.url).origin, paths: info.paths, stop };
}

/** Same-origin page paths linked from an HTML document. */
export function links(html, origin) {
  const found = new Set();
  for (const m of html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)) {
    try {
      const u = new URL(m[1].replace(/&amp;/g, "&"), `${origin}/`);
      if (u.origin === origin) found.add(u.pathname + u.search);
    } catch {}
  }
  return [...found];
}

function parse(text) {
  const directives = new Map();
  for (const part of text.split(";")) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (!name) continue;
    const key = name.toLowerCase();
    if (!directives.has(key)) directives.set(key, values);
  }
  return { text: text.trim(), directives };
}

export function policies(headers, html) {
  const out = [];
  const header = headers.get("content-security-policy");
  // Several headers arrive joined by ", "; each is its own policy.
  if (header) for (const one of header.split(/,(?=\s*[a-z-]+\s)/i)) out.push(parse(one));
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/http-equiv\s*=\s*["']?content-security-policy["'\s>]/i.test(tag)) continue;
    const content = /content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(tag);
    if (content) out.push(parse((content[1] ?? content[2]).replace(/&#39;|&apos;/g, "'")));
  }
  return out;
}

export function scriptSources(policy) {
  const d = policy.directives;
  return d.get("script-src-elem") ?? d.get("script-src") ?? d.get("default-src") ?? null;
}

/** The list for inline event handlers (`onclick=`): `script-src-attr`, else as above. */
export function attrSources(policy) {
  const d = policy.directives;
  return d.get("script-src-attr") ?? d.get("script-src") ?? d.get("default-src") ?? null;
}

/** The pages to look at: the listed ones, plus the first linked topic, source group and edition. */
export async function allPages(site) {
  const pages = [...site.paths.smoke, ...site.paths.more];
  const seen = new Set();
  for (const p of [...site.paths.smoke]) {
    const res = await fetch(site.origin + p);
    for (const l of links(await res.text(), site.origin)) seen.add(l);
  }
  for (const shape of [/^\/topic\/[^/?]+$/, /^\/sources\/[^/?]+$/, /^\/edition\/[^/?]+$/]) {
    const hit = [...seen].find((l) => shape.test(l));
    if (hit) pages.push(hit);
  }
  return pages;
}
