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
 * Previews are behind Cloudflare Access. With `CF_ACCESS_CLIENT_ID` and
 * `CF_ACCESS_CLIENT_SECRET` set (an Access service token, held by the
 * `preview` environment), every request to the preview's origin carries
 * them, and no request to another host does; without them the
 * pages answer Access's sign-in and the test fails.
 *
 * Needs headless Chromium: `bun run ui:browser` once.
 */
import { type Browser, chromium, type Request } from "playwright-core";
// The site first: the pages import each other in a cycle that only settles
// when entered from the site, as the Worker does.
import "../src/core/site.ts";
import { CHANGES_PATH } from "../src/core/pages/changes.tsx";
import { ECHOES_PATH } from "../src/core/pages/classifieds.tsx";
import { SEARCH_PATH } from "../src/core/pages/search.tsx";
import { SOURCES_PATH } from "../src/core/pages/sources.tsx";
import { TRACK_RECORD_PATH } from "../src/core/pages/verdicts.tsx";
import { headerValue } from "./access-token.ts";

const FIXED = ["/", TRACK_RECORD_PATH, SEARCH_PATH, SOURCES_PATH, ECHOES_PATH, CHANGES_PATH];
/** Pages found by following a link: the first link matching each, in walking order. */
const LINKED: { name: string; match: RegExp }[] = [{ name: "topic", match: /^\/topic\/[^/]+$/ }];

const base = process.argv[2];
if (base === undefined || !/^https?:\/\//.test(base)) {
  console.error("usage: bun apps/web/scripts/preview-smoke.ts <web URL>");
  process.exit(2);
}
const origin = new URL(base).origin;

const headers: Record<string, string> = {};
const id = headerValue(process.env.CF_ACCESS_CLIENT_ID);
const secret = headerValue(process.env.CF_ACCESS_CLIENT_SECRET);
for (const [name, raw, value] of [
  ["CF_ACCESS_CLIENT_ID", process.env.CF_ACCESS_CLIENT_ID, id],
  ["CF_ACCESS_CLIENT_SECRET", process.env.CF_ACCESS_CLIENT_SECRET, secret],
] as const) {
  if (raw?.trim() && value === null) {
    console.error(`${name} holds a character a header cannot carry; set the secret again`);
    process.exit(1);
  }
}
if (id && secret) {
  headers["CF-Access-Client-Id"] = id;
  headers["CF-Access-Client-Secret"] = secret;
} else {
  console.log("no Access service token set: requests go unauthenticated");
}

async function launch(): Promise<Browser> {
  try {
    // A page fulfilled by the token route below has no address, so Chromium
    // counts it as public and blocks its requests to a local or private
    // host. For a site on this machine (preview-smoke.test.ts) that check is
    // turned off, so the page loads as it would without the route; for a
    // real preview it stays on.
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname);
    return await chromium.launch({
      args: local ? ["--disable-features=LocalNetworkAccessChecks"] : [],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("Executable doesn't exist")) {
      throw new Error("no headless Chromium: run `bun run ui:browser` once, then try again");
    }
    throw error;
  }
}

/** Whether the page a request came from has closed (true when it has no page). */
function pageClosed(request: Request): boolean {
  try {
    return request.frame().page().isClosed();
  } catch {
    return true;
  }
}

const failures: string[] = [];
// Requests the token route could not fetch, for the page being walked
// (pages are walked one at a time).
const fetchFailures: string[] = [];
const browser = await launch();
const context = await browser.newContext();
// The token goes only to the preview's own origin. Its requests are fetched
// here without following redirects, so a redirect to another host is a new
// request that comes back through this route and gets no token.
if (Object.keys(headers).length > 0) {
  await context.route("**/*", async (route) => {
    const request = route.request();
    if (new URL(request.url()).origin !== origin) return route.continue();
    try {
      const response = await route.fetch({
        headers: { ...request.headers(), ...headers },
        maxRedirects: 0,
      });
      return await route.fulfill({ response });
    } catch (error) {
      // A request still in flight when its page closes (a script the page
      // loads late) fails here; the page is done with it, so it is no
      // failure of the site.
      if (pageClosed(route.request())) return;
      // Anything else is a failure, named by its path. Only the error's first
      // line is kept: Playwright's call log after it repeats the request's
      // headers, the Access token among them. The request is aborted so its
      // page does not wait for an answer until it times out.
      const first = (error instanceof Error ? error.message : String(error)).split("\n")[0];
      fetchFailures.push(`${new URL(request.url()).pathname}: fetch failed: ${first}`);
      await route.abort().catch(() => {});
    }
  });
}
const links = new Set<string>();

async function walk(path: string): Promise<void> {
  fetchFailures.length = 0;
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
  problems.push(...fetchFailures.splice(0));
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
