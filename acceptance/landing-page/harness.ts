/**
 * Helper for the landing page checks (#493, not a check itself). It starts
 * the real local beat site (`startSite`, the adapter `bun run local` uses)
 * on 127.0.0.1 with `READ_SOURCE=fixtures` (the `busy` fixture set behind
 * the read contracts), and the real local landing server (`startLanding`,
 * the adapter `bun run landing` uses) with the first live beat pointed at
 * that site, so the beat card's figures travel the real path: the landing
 * server reads the site's `GET /api/v1/board` over HTTP. Or, for the
 * bd-web-down case, with the beat pointed at a dead address. Pages are read
 * in headless Chromium (playwright-core, as apps/web/scripts/screens.ts
 * does; `CHROME_PATH` names a browser when playwright's own is missing).
 * No network beyond 127.0.0.1, no file written except pictures in
 * $ONUS_PICTURES.
 */
import { join } from "node:path";

export const ROOT = join(import.meta.dir, "../..");
const WEB = join(ROOT, "apps/web");

const { startSite } = await import(join(WEB, "src/local/server.ts"));
const { startLanding } = await import(join(ROOT, "apps/landing/src/local/server.ts"));
const { BEATS, liveBeats, withOrigins } = await import(
  join(ROOT, "apps/landing/src/core/beats.ts")
);
const { chromium } = await import(Bun.resolveSync("playwright-core", WEB));

export const WIDTHS = { desktop: 1440, phone: 390 } as const;
export const PAGES = [
  { path: "/", lang: "en" },
  { path: "/zh/", lang: "zh" },
  { path: "/ja/", lang: "ja" },
] as const;
export const THEMES = ["light", "dark"] as const;
/** Nothing listens here: the beat site is down. */
export const DEAD = "http://127.0.0.1:9";

export interface Served {
  url: string;
  stop(): Promise<void>;
}

/** The landing server, its first live beat at the local fixture site, or at `DEAD`. */
export function serve(beat: "site" | "down" = "site"): Served {
  const site =
    beat === "site"
      ? startSite({
          port: 0,
          hostname: "127.0.0.1",
          vars: { READ_SOURCE: "fixtures", FIXTURE_SET: "busy" },
          log: () => {},
        })
      : null;
  const [first] = liveBeats(BEATS);
  const landing = startLanding({
    port: 0,
    beats: withOrigins(BEATS, { [first.slug]: site?.url ?? DEAD }),
    // The form's posts are not part of these checks; nothing is passed on.
    subscribe: async () => null,
  });
  return {
    url: landing.url,
    stop: async () => {
      await landing.stop();
      await site?.stop();
    },
  };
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

type Browser = Awaited<ReturnType<typeof chromium.launch>>;
export type Page = Awaited<ReturnType<Browser["newPage"]>>;

/** Runs one check with a served landing page and a browser, always closing both. */
export async function check(
  body: (site: Served, browser: Browser) => Promise<string>,
  beat: "site" | "down" = "site",
) {
  const site = serve(beat);
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  });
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

/** Loads a page and waits until it is what a reader sees: islands hydrated, a few frames, fonts. */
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
    await document.fonts.ready;
  });
  return res;
}
