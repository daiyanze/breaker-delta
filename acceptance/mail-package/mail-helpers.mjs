// Shared helpers for the mail-package checks. Run from the repository root.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export const ROOT = process.cwd();
export const STRINGS_PATH = "apps/pipeline/src/core/mail-strings.ts";

export function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

/** `renderConfirm` from `@bd/mail`, as an app importing the package gets it. */
export async function loadRender() {
  if (!existsSync(join(ROOT, "packages/mail/package.json"))) {
    fail("packages/mail/package.json does not exist: there is no @bd/mail package");
  }
  let mod;
  try {
    mod = await import(Bun.resolveSync("@bd/mail", ROOT));
  } catch (err) {
    fail(`cannot import @bd/mail: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (typeof mod.renderConfirm !== "function") fail("@bd/mail exports no function renderConfirm");
  return mod.renderConfirm;
}

/** Calls renderConfirm and checks the result's shape. */
export async function render(renderConfirm, data) {
  const out = await renderConfirm(data);
  if (!out || typeof out.html !== "string" || typeof out.text !== "string") {
    fail("renderConfirm(data) did not resolve to { html: string; text: string }");
  }
  if (out.html.trim() === "" || out.text.trim() === "")
    fail("renderConfirm returned an empty html or text");
  return out;
}

/** The default of the `languages` setting in @bd/contracts. */
export async function defaultLanguages() {
  const contracts = await import(join(ROOT, "packages/contracts/src/index.ts"));
  return contracts.SettingsSchema.shape.languages.parse(undefined);
}

/**
 * The string table of mail-strings.ts: the export whose keys are exactly the
 * default languages, each holding an object (one entry per language).
 */
export async function loadStrings() {
  const path = join(ROOT, STRINGS_PATH);
  if (!existsSync(path)) fail(`${STRINGS_PATH} does not exist`);
  const languages = await defaultLanguages();
  const mod = await import(path);
  const want = [...languages].sort().join(",");
  for (const [name, value] of Object.entries(mod)) {
    if (!value || typeof value !== "object") continue;
    const keys = Object.keys(value).sort().join(",");
    if (keys !== want) continue;
    if (!languages.every((l) => value[l] && typeof value[l] === "object")) continue;
    return { name, table: value, languages };
  }
  fail(
    `${STRINGS_PATH} has no export keyed by exactly the default languages (${languages.join(", ")}); exports: ${Object.keys(mod).join(", ") || "none"}`,
  );
}

const SKIP_PROXY = new Set([
  "then",
  "toJSON",
  "constructor",
  "valueOf",
  "toString",
  "toLocaleString",
  "hasOwnProperty",
  "isPrototypeOf",
  "propertyIsEnumerable",
  "asymmetricMatch",
  "nodeType",
  "key",
  "ref",
]);

/**
 * Wraps data so a string field the template reads but `entry` lacks (a link,
 * say) still gets a value from `fallback(key)`. The keys read that way are
 * collected in `missing`.
 */
export function withFallback(data, fallback, missing = new Set()) {
  return new Proxy(data, {
    get(target, key, receiver) {
      if (typeof key === "symbol" || key in target) return Reflect.get(target, key, receiver);
      if (SKIP_PROXY.has(key) || key.startsWith("_") || key.startsWith("$")) return undefined;
      missing.add(key);
      return fallback(key);
    },
  });
}

/** Every string in `value` replaced by `next(path)`, recursively. */
export function mapStrings(value, next, path = []) {
  if (typeof value === "string") return next(path);
  if (typeof value === "function") return () => next(path);
  if (Array.isArray(value)) return value.map((v, i) => mapStrings(v, next, [...path, String(i)]));
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = mapStrings(v, next, [...path, k]);
    return withFallback(out, (key) => next([...path, key]));
  }
  return value;
}

/** Each string in `value` with its path. */
export function stringsOf(value, path = []) {
  if (typeof value === "string") return [[path.join("."), value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => stringsOf(v, [...path, String(i)]));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => stringsOf(v, [...path, k]));
  }
  return [];
}

export function decode(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(Number.parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/**
 * The text a reader of the HTML sees: the body's text (head, style and script
 * left out), the document title, and alt, title and aria-label attributes.
 */
export function visibleText(html) {
  const h = html.replace(/<!--[\s\S]*?-->/g, " ");
  const titles = [...h.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => m[1]);
  const attrs = [...h.matchAll(/\s(?:alt|title|aria-label)\s*=\s*"([^"]*)"/gi)].map((m) => m[1]);
  const body = h
    .replace(/<head[\s\S]*?<\/head>/gi, " ")
    .replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  return decode([body, ...titles, ...attrs].join(" "));
}

const INVISIBLE =
  /[\u00ad\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g;

/** Collapses whitespace and the invisible characters preview padding uses. */
export function normalize(text) {
  return text
    .replace(INVISIBLE, " ")
    .replace(/\u034f/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Test files of the repository (not dependencies, not these checks). */
export function testFiles(dir = ROOT) {
  const skip = new Set([
    "node_modules",
    ".git",
    "dist",
    ".wrangler",
    ".wrangler-dist",
    "acceptance",
  ]);
  let out = [];
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out = out.concat(testFiles(path));
    else if (/\.test\.[cm]?tsx?$/.test(name)) out.push(relative(ROOT, path));
  }
  return out;
}

export function read(path) {
  return readFileSync(join(ROOT, path), "utf8");
}

/** Runs a command from the root; returns its exit code and combined output. */
export function run(cmd, opts = {}) {
  const p = Bun.spawnSync(cmd, {
    cwd: ROOT,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, ...opts.env },
  });
  return { code: p.exitCode, out: `${p.stdout.toString()}${p.stderr.toString()}` };
}

export function tail(text, n = 15) {
  return text.trimEnd().split("\n").slice(-n).join("\n");
}
