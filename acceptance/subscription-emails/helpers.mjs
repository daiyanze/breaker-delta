// Shared helpers for the subscription-emails checks (run with node from the
// repository root). The emails are rendered by render-emails.mjs under Bun;
// see that file for the surface it calls and the input it passes.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";

export const ROOT = process.cwd();
export const KINDS = ["confirm", "morning", "weekly"];
export const LANGS = ["en", "zh", "ja"];

export function fail(message) {
  console.log(`FAIL: ${message}`);
  process.exit(1);
}

export function run(args, opts = {}) {
  const r = spawnSync(args[0], args.slice(1), {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    timeout: opts.timeout ?? 300_000,
    env: { ...process.env, NO_COLOR: "1" },
  });
  return { code: r.status ?? 1, out: `${r.stdout ?? ""}${r.stderr ?? ""}`, stdout: r.stdout ?? "" };
}

export function tail(text, n = 30) {
  return text.trim().split("\n").slice(-n).join("\n");
}

/**
 * Renders emails through the pipeline. Fails the check when a kind asked for
 * has no function, or a render throws. Returns the parsed result.
 */
export function renderEmails(opts = {}) {
  const r = run(["bun", "acceptance/subscription-emails/render-emails.mjs", JSON.stringify(opts)]);
  const line = r.stdout.trim().split("\n").at(-1) ?? "";
  let result;
  try {
    result = JSON.parse(line);
  } catch {
    fail(`the render helper printed no result:\n${tail(r.out)}`);
  }
  if (result.error) fail(result.error);
  if (result.missing.length) {
    fail(
      `apps/pipeline/src/core/mail.ts has no ${result.missing.join(" or ")} email function (exports: ${result.exports || "none"})`,
    );
  }
  if (result.errors.length) fail(result.errors.join("\n"));
  return result;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decode(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(Number.parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

/** The body without comments, scripts, styles and hidden preheaders. */
function bodyOf(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<head[\s\S]*?<\/head>/i, " ")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<div[^>]*display:\s*none[^>]*>[\s\S]*?<\/div>/gi, " ");
}

/** Text a reader of the HTML sees, with images showing (alt not included). */
export function visibleText(html) {
  return normalize(decode(bodyOf(html).replace(/<[^>]+>/g, " ")));
}

/**
 * What is left with images off: images and inline SVG gone, each <img>
 * replaced by its alt text, as mail apps show it.
 */
export function imagesOffText(html) {
  const body = bodyOf(html)
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<img\b[^>]*>/gi, (tag) => ` ${attr(tag, "alt") ?? ""} `);
  return normalize(decode(body.replace(/<[^>]+>/g, " ")));
}

export function attr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  if (!m) return undefined;
  return decode(m[2] ?? m[3] ?? m[4] ?? "");
}

/** Every <a href> with its visible text. */
export function links(html) {
  return [...bodyOf(html).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map((m) => ({
    href: attr(`<a ${m[1]}>`, "href") ?? "",
    text: normalize(
      decode(
        m[2].replace(/<img\b[^>]*>/gi, (t) => ` ${attr(t, "alt") ?? ""} `).replace(/<[^>]+>/g, ""),
      ),
    ),
  }));
}

export function normalize(s) {
  return s.replace(/\s+/g, " ").trim();
}

export function label(e) {
  return `${e.kind} (${e.name}, ${e.lang})`;
}

/** playwright-core, from apps/web where the repository installs it. */
export function playwright() {
  const req = createRequire(join(ROOT, "apps/web/package.json"));
  try {
    return req("playwright-core");
  } catch (err) {
    fail(`cannot load playwright-core from apps/web: ${err.message}`);
  }
}

/** Test files git would see (tracked or untracked, not ignored). */
export function testFiles() {
  const r = run(["git", "ls-files", "--cached", "--others", "--exclude-standard"]);
  return r.stdout
    .split("\n")
    .filter((f) => /\.test\.tsx?$/.test(f) && !f.startsWith("acceptance/"))
    .filter((f) => {
      try {
        return statSync(join(ROOT, f)).isFile();
      } catch {
        return false;
      }
    });
}

export function read(f) {
  return readFileSync(join(ROOT, f), "utf8");
}

/** Every file under `dir` (relative to the root), skipping node_modules and build output. */
export function filesUnder(dir) {
  const out = [];
  const walk = (d) => {
    let entries;
    try {
      entries = readdirSync(join(ROOT, d), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (["node_modules", "public", "screenshots", ".wrangler", "dist"].includes(e.name)) continue;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.push(relative(ROOT, join(ROOT, p)));
    }
  };
  walk(dir);
  return out;
}
