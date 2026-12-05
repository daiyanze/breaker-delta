// Helper for the checks (not a check): runs serve.ts with bun and hands back
// its URL and each fixture set's languages and texts, plus a reader for a page's text.
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export function startSite() {
  return new Promise((resolve, reject) => {
    const child = spawn("bun", [join(here, "serve.ts")], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`site did not start in 60 s: ${err.slice(-2000)}`));
    }, 60_000);
    child.stderr.on("data", (d) => {
      err += d;
    });
    child.stdout.on("data", (d) => {
      out += d;
      const nl = out.indexOf("\n");
      if (nl === -1) return;
      clearTimeout(timer);
      const info = JSON.parse(out.slice(0, nl));
      resolve({
        ...info,
        stop: () =>
          new Promise((done) => {
            child.on("exit", done);
            child.stdin.end();
            setTimeout(() => child.kill(), 5_000).unref();
          }),
      });
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`site exited with ${code} before starting: ${err.slice(-2000)}`));
    });
  });
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1));
      return String.fromCodePoint(n);
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/**
 * Everything a reader or a machine reading the page gets as words: text
 * nodes, the document title, and the attributes that carry text (alt,
 * title, aria-label, content, placeholder, value). Scripts' and styles'
 * bodies are left out, except JSON data. Entities decoded, spaces folded.
 */
export function pageWords(html) {
  const parts = [];
  for (const m of html.matchAll(
    /\s(?:alt|title|aria-label|aria-description|content|placeholder|value|data-[\w-]+)\s*=\s*"([^"]*)"/gi,
  )) {
    parts.push(m[1]);
  }
  for (const m of html.matchAll(
    /<script\b[^>]*type="application\/(?:ld\+)?json"[^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    parts.push(m[1]);
  }
  const body = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, "\n");
  parts.push(body);
  return decode(parts.join("\n")).replace(/[ \t ]+/g, " ");
}

/** The hrefs of the page's links, entities decoded. */
export function links(html) {
  return [...html.matchAll(/<a\b[^>]*\shref\s*=\s*"([^"]*)"/gi)].map((m) => decode(m[1]));
}
