/**
 * Helper for the error-states checks (not a check itself). It serves the
 * real site core (`createSite`) over HTTP on 127.0.0.1 with the fixture
 * query layer, the client files, fonts and icons, exactly as the local
 * adapter does, and lets a check make chosen read queries fail. No network,
 * no file written.
 */
import { join } from "node:path";

export const ROOT = join(import.meta.dir, "../..");
const WEB = join(ROOT, "apps/web");

type Queries = Record<string, (...args: unknown[]) => Promise<unknown>>;

const { createSite } = await import(join(WEB, "src/core/site.ts"));
const { createFixtureReadQueries } = await import(Bun.resolveSync("@bd/fixtures", WEB));
const { clientServer } = await import(join(WEB, "src/local/client.ts"));
const { serveFont } = await import(join(WEB, "src/local/fonts.ts"));
const { serveIcon } = await import(join(WEB, "src/local/icons.ts"));
const { chromium } = await import(Bun.resolveSync("playwright-core", WEB));

export const WIDTHS = { desktop: 1440, phone: 390 } as const;

/** The fixture set's queries, with the named ones rejecting as a broken read would. */
export function queries(set: string, failing: readonly string[] = []): Queries {
  const base = createFixtureReadQueries(set) as Queries;
  const out: Queries = { ...base };
  for (const name of failing) {
    out[name] = () => Promise.reject(new Error(`read failed: ${name}`));
  }
  return out;
}

export interface Served {
  url: string;
  stop(): Promise<void>;
}

/** The site over HTTP; `pick` chooses the query layer per request (`?fail=` style helpers). */
export function serve(pick: (url: URL) => Queries | null): Served {
  const client = clientServer();
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    async fetch(request: Request) {
      const fromFiles = client.serve(request) ?? serveFont(request) ?? serveIcon(request);
      if (fromFiles !== null) return fromFiles;
      const url = new URL(request.url);
      try {
        return await createSite(() => pick(url)).fetch(request);
      } catch (error) {
        // What the bare runtime does with an unhandled error: a 500 with no page.
        return new Response(`unhandled: ${(error as Error).message}`, { status: 500 });
      }
    },
  });
  return {
    url: `http://127.0.0.1:${server.port}`,
    async stop() {
      await server.stop(true);
    },
  };
}

/**
 * The usual test server: `?fail=a,b` on any page makes those read queries
 * reject; `?set=` picks the fixture set (default busy). Both parameters are
 * the harness's, not the site's.
 */
export function serveFixtures(): Served {
  return serve((url) => {
    const fail = (url.searchParams.get("fail") ?? "").split(",").filter(Boolean);
    return queries(url.searchParams.get("set") ?? "busy", fail);
  });
}

export async function launch() {
  return chromium.launch({ headless: true });
}

/** Where pictures go: `$ONUS_PICTURES`, or nowhere when it is not set. */
export function picture(name: string): string | undefined {
  const dir = process.env.ONUS_PICTURES;
  return dir ? join(dir, name) : undefined;
}

class CheckFailed extends Error {}

export function fail(message: string): never {
  throw new CheckFailed(message);
}

type Browser = Awaited<ReturnType<typeof launch>>;

/**
 * Runs one check with a served site and a browser, always closing both.
 * `body` returns the line that says what was proved; any failure prints
 * one FAIL line and exits 1.
 */
export async function check(body: (site: Served, browser: Browser) => Promise<string>) {
  const site = serveFixtures();
  const browser = await launch();
  let code = 0;
  try {
    console.log(`PASS: ${await body(site, browser)}`);
  } catch (error) {
    code = 1;
    console.log(`FAIL: ${error instanceof CheckFailed ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await site.stop();
  }
  process.exit(code);
}

export const WHOLE_PAGE = {
  title: "This page did not load.",
  text: "Check your connection. If you run your own instance, check that it is still running.",
  retry: "Try again",
};

/** A topic and a source group that the busy fixture set has. */
export const TOPIC = "/topic/chipmaker-board-founder-ceo";
export const SOURCES = "/sources";

/** Pages whose main read fails as a whole, with the query that fails. */
export const WHOLE_PAGE_CASES = [
  { path: "/", fail: "edition" },
  { path: TOPIC, fail: "topic" },
  { path: SOURCES, fail: "sources" },
] as const;

/** Front-page sections whose own read fails, the rest of the page reading fine. */
export const PARTIAL_CASES = [
  { path: "/", fail: "echoes" },
  { path: "/", fail: "editionList" },
] as const;

export const withFail = (path: string, fail: string) =>
  `${path}${path.includes("?") ? "&" : "?"}fail=${fail}`;

/** Text with runs of white space made one space. */
export const squash = (s: string) => s.replace(/\s+/g, " ").trim();

type Page = Awaited<ReturnType<Browser["newPage"]>>;

/**
 * Loads a page and waits until it is what a reader sees: every island
 * hydrated (Preact keeps its tree on the element as `__k`, as
 * apps/web/scripts/screens.ts waits for), a few frames, fonts loaded.
 */
export async function open(page: Page, url: string) {
  const res = await page.goto(url, { waitUntil: "load" });
  await page.evaluate(async () => {
    const end = performance.now() + 10_000;
    const cold = () => [...document.querySelectorAll("bd-island")].filter((e) => !("__k" in e));
    while (cold().length > 0 && performance.now() < end) {
      await new Promise((done) => setTimeout(done, 5));
    }
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    await frame();
    await frame();
    await new Promise((done) => setTimeout(done, 0));
    await frame();
    await document.fonts.ready;
  });
  return res;
}
