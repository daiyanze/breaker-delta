/**
 * Smoke test for a deployed site (#73): walks the key pages of bd-web in
 * headless Chromium and fails when one does not load. The `preview` workflow
 * runs it on every PR's preview, after the preview is up.
 *
 *   bun apps/web/scripts/preview-smoke.ts <web URL>
 *
 * A page passes when its document answers 200, it shows an `h1`, it throws
 * no uncaught error, and none of its own stylesheets, scripts or images
 * answers 400 or more. The pages are the masthead's sections and search,
 * plus the first topic linked from them, so a topic page is walked whatever
 * the preview database holds. A source group's page is not walked: the
 * fixture sets give it for two groups of eight, so on a local fixture site
 * a group taken from a link answers 404.
 *
 * Previews are public (no Cloudflare Access, ADR 0019 amendment of
 * 2026-12-06), so the requests carry no token.
 *
 * Needs headless Chromium: `bun run ui:browser` once.
 */
import { type Browser, chromium } from "playwright-core";
// The site first: the pages import each other in a cycle that only settles
// when entered from the site, as the Worker does.
import "../src/core/site.ts";
import { CHANGES_PATH } from "../src/core/pages/changes.tsx";
import { ECHOES_PATH } from "../src/core/pages/classifieds.tsx";
import { SEARCH_PATH } from "../src/core/pages/search.tsx";
import { SOURCES_PATH } from "../src/core/pages/sources.tsx";
import { TRACK_RECORD_PATH } from "../src/core/pages/verdicts.tsx";

const FIXED = ["/", TRACK_RECORD_PATH, SEARCH_PATH, SOURCES_PATH, ECHOES_PATH, CHANGES_PATH];
/** Pages found by following a link: the first link matching each, in walking order. */
const LINKED: { name: string; match: RegExp }[] = [{ name: "topic", match: /^\/topic\/[^/]+$/ }];

const base = process.argv[2];
if (base === undefined || !/^https?:\/\//.test(base)) {
  console.error("usage: bun apps/web/scripts/preview-smoke.ts <web URL>");
  process.exit(2);
}
const origin = new URL(base).origin;

async function launch(): Promise<Browser> {
  try {
    return await chromium.launch();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("Executable doesn't exist")) {
      throw new Error("no headless Chromium: run `bun run ui:browser` once, then try again");
    }
    throw error;
  }
}

const failures: string[] = [];
const browser = await launch();
const context = await browser.newContext();
const links = new Set<string>();

async function walk(path: string): Promise<void> {
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`uncaught error: ${error.message}`));
  page.on("response", (res) => {
    const url = new URL(res.url());
    const kind = res.request().resourceType();
    if (url.origin === origin && kind !== "document" && res.status() >= 400) {
      problems.push(`${kind} ${url.pathname} answered ${res.status()}`);
    }
  });
  try {
    const res = await page.goto(origin + path, { waitUntil: "load", timeout: 30_000 });
    const status = res?.status() ?? 0;
    const landed = new URL(page.url());
    if (status !== 200) problems.push(`answered ${status}`);
    if (landed.origin !== origin) problems.push(`left the site for ${landed.origin}`);
    if (problems.length === 0 && (await page.locator("h1").count()) === 0) {
      problems.push("has no h1");
    }
    for (const href of await page
      .locator("a[href]")
      .evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href))) {
      const u = new URL(href);
      if (u.origin === origin) links.add(u.pathname);
    }
  } catch (error) {
    problems.push(error instanceof Error ? (error.message.split("\n")[0] ?? "") : String(error));
  } finally {
    await page.close();
  }
  if (problems.length === 0) console.log(`ok   ${path}`);
  else {
    console.log(`FAIL ${path}: ${problems.join("; ")}`);
    failures.push(path);
  }
}

try {
  for (const path of FIXED) await walk(path);
  for (const { name, match } of LINKED) {
    const path = [...links].find((p) => match.test(p));
    if (path === undefined) {
      console.log(`FAIL no ${name} page is linked from the pages walked`);
      failures.push(name);
    } else await walk(path);
  }
} finally {
  await browser.close();
}

const walked = FIXED.length + LINKED.length;
if (failures.length > 0) {
  console.log(`smoke: ${failures.length} of ${walked} pages failed on ${origin}`);
  process.exit(1);
}
console.log(`smoke: ${walked} pages passed on ${origin}`);
