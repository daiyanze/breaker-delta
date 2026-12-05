#!/usr/bin/env bash
# Criterion 3 as the owner amended it on PR #380 (#138 wins): a route made to
# throw TypeError over a readable database no longer makes `handle` reject.
# `handle` answers #138's page that did not load: 503, no-store, the masthead,
# one paragraph and one "Try again" link to the same address, and logs no
# `[site] cannot read the database: ` line. The unreadable database's plain
# 500 is check 9's.
set -uo pipefail
TMP="$(mktemp -d "${TMPDIR:-/tmp}/wire-site-11-XXXXXX")"
trap 'rm -rf "$TMP"' EXIT
cat >"$TMP/route-error.ts" <<'SCRIPT'
import { Database as SQLite } from "bun:sqlite";
import { join } from "node:path";

const ROOT = process.cwd();
const TMP = process.argv[2] as string;
const LOG_PREFIX = "[site] cannot read the database: ";
// biome-ignore lint/suspicious/noExplicitAny: the site's options are read loosely here
type Any = any;

function fail(why: string): never {
  console.error(`FAIL: ${why}`);
  process.exit(1);
}

const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

interface Link {
  href: string;
  text: string;
}
/** What a reader sees of a page: its title, the masthead's links, the content. */
async function read(html: string) {
  const header: Link[] = [];
  const main: Link[] = [];
  let title = "";
  let mains = 0;
  let paragraphs = 0;
  let controls = 0;
  const links = (into: Link[]) => ({
    element(e: Any) {
      into.push({ href: e.getAttribute("href") ?? "", text: "" });
    },
    text(t: Any) {
      const last = into[into.length - 1];
      if (last) last.text += t.text;
    },
  });
  await new HTMLRewriter()
    .on("title", {
      text(t: Any) {
        title += t.text;
      },
    })
    .on("header a[href]", links(header))
    .on("main", {
      element() {
        mains++;
      },
    })
    .on("main p", {
      element() {
        paragraphs++;
      },
    })
    .on("main a[href]", links(main))
    .on("main button, main input, main select, main textarea", {
      element() {
        controls++;
      },
    })
    .transform(new Response(html))
    .text();
  for (const l of [...header, ...main]) l.text = decode(l.text);
  return { title: decode(title), header, main, mains, paragraphs, controls };
}

const { migrate } = await import(join(ROOT, "apps/pipeline/src/local/migrate.ts"));
const { handle } = await import(join(ROOT, "apps/web/src/select.ts"));
const { sqliteDatabase } = await import(join(ROOT, "packages/db/src/bun/index.ts"));
// Loaded after select.ts, as the app loads it (routes.ts alone is an import cycle).
const { ROUTES } = await import(join(ROOT, "apps/web/src/core/routes.ts"));

const file = join(TMP, "content.db");
const made = new SQLite(file, { create: true });
migrate(made);
made.close();
const sqlite = new SQLite(file, { readonly: true });

const logged: string[] = [];
const data = {
  db: () => sqliteDatabase(sqlite),
  clock: { now: () => Date.now() },
  log: (line: string) => logged.push(line),
};
const ask = (path: string) =>
  (handle as Any)(new Request(`http://bd.test${path}`, { headers: { "accept-language": "en" } }), {}, data);

// The site's name, as the front page over this readable database shows it.
const front = (await ask("/")) as Response;
if (front.status !== 200) fail(`the front page over a readable database is ${front.status}, not 200`);
const name = (await read(await front.text())).title;
if (name === "") fail("the front page has no title to take the site's name from");

const planted = new TypeError("planted by the acceptance check");
const originals = (ROUTES as Any[]).map((r) => r.handle);
for (const route of ROUTES as Any[]) {
  route.handle = () => {
    throw planted;
  };
}
const saved = { log: console.log, error: console.error, warn: console.warn, info: console.info };
const said: string[] = [];
const push = (...args: unknown[]) => {
  said.push(args.map(String).join(" "));
};
Object.assign(console, { log: push, error: push, warn: push, info: push });
const path = "/?from=the-check";
let res: Response;
try {
  res = (await ask(path)) as Response;
} catch (error) {
  Object.assign(console, saved);
  fail(
    `handle rejected with ${error === planted ? "the planted TypeError" : String(error)}; #138 wants the page that did not load`,
  );
} finally {
  Object.assign(console, saved);
  (ROUTES as Any[]).forEach((r, i) => {
    r.handle = originals[i];
  });
  sqlite.close();
}

if (res.status !== 503) fail(`a route's TypeError answers ${res.status}, not 503`);
const type = res.headers.get("content-type") ?? "";
if (!type.startsWith("text/html")) fail(`the answer is "${type}", not an HTML page`);
if (!(res.headers.get("cache-control") ?? "").includes("no-store"))
  fail(`cache-control is "${res.headers.get("cache-control")}", not no-store`);
const page = await read(await res.text());
if (!page.header.some((l) => l.href === "/" && l.text === name))
  fail(`no masthead: no link to the front page named "${name}" in the page's header`);
if (page.mains !== 1) fail(`${page.mains} content areas, expected one`);
if (page.paragraphs !== 1) fail(`${page.paragraphs} paragraphs in the content, expected one`);
if (page.main.length !== 1 || page.controls !== 0)
  fail(
    `${page.main.length} links and ${page.controls} other controls in the content, expected the one retry link`,
  );
const retry = page.main[0] as Link;
const to = new URL(retry.href, `http://bd.test${path}`);
if (to.origin !== "http://bd.test" || `${to.pathname}${to.search}` !== path)
  fail(`the retry link goes to ${retry.href}, not the same address ${path}`);
if (retry.text.toLowerCase() !== "try again") fail(`the retry link says "${retry.text}", not "Try again"`);
const lines = [...logged, ...said].filter((l) => l.includes(LOG_PREFIX));
if (lines.length > 0) fail(`logged "${lines[0]}" for a route's own error`);
console.log(
  `PASS: a route's TypeError over a readable database: handle answers 503, text/html, no-store, the masthead ("${name}" linking home), one paragraph and one "Try again" link to ${path}; no "${LOG_PREFIX.trim()}" line`,
);
SCRIPT
exec bun "$TMP/route-error.ts" "$TMP"
