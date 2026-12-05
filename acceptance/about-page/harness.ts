/**
 * Helper for the about-page checks (not a check itself). It starts the real
 * local site (`startSite` from apps/web/src/local/server.ts, the adapter
 * `bun run local` uses) on 127.0.0.1 with `READ_SOURCE=fixtures`, so pages
 * read the fixture query layer behind the read contracts (#162), and opens
 * pages in headless Chromium (playwright-core, as apps/web/scripts/screens.ts
 * does). No network, no file written except pictures in $ONUS_PICTURES.
 */
import { join } from "node:path";

export const ROOT = join(import.meta.dir, "../..");
const WEB = join(ROOT, "apps/web");

const { startSite } = await import(join(WEB, "src/local/server.ts"));
const { chromium } = await import(Bun.resolveSync("playwright-core", WEB));

export const WIDTHS = { desktop: 1440, phone: 390 } as const;
export const ABOUT = "/about";
/** A topic of the busy fixture set with a published summary. */
export const TOPIC = "/topic/chipmaker-board-founder-ceo";

export interface Served {
  url: string;
  stop(): Promise<void>;
}

export function serve(): Served {
  const site = startSite({
    port: 0,
    hostname: "127.0.0.1",
    vars: { READ_SOURCE: "fixtures", FIXTURE_SET: "busy" },
    log: () => {},
  });
  return { url: site.url, stop: () => site.stop() };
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

/**
 * Runs one check with a served site and a browser, always closing both.
 * `body` returns the line that says what was proved; any failure prints one
 * FAIL line and exits 1.
 */
export async function check(body: (site: Served, browser: Browser) => Promise<string>) {
  const site = serve();
  const browser = await chromium.launch({ headless: true });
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

/**
 * Loads a page and waits until it is what a reader sees: every island
 * hydrated (Preact keeps its tree on the element as `__k`), a few frames,
 * fonts loaded.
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

/**
 * Opens the about page and fails unless it is one: status 200 and the
 * "Who does what" section that the topic page already links to (`#who`)
 * shown as a heading.
 */
export async function openAbout(page: Page, url: string, where = "") {
  const res = await open(page, url);
  if (res?.status() !== 200) fail(`${where}${url}: status ${res?.status()}, no about page`);
  const who = page.locator("main #who");
  if ((await who.count()) === 0 || !(await who.first().isVisible()))
    fail(`${where}${url}: no visible "Who does what" section (#who) in the page content`);
  return res;
}

export type Box = { x: number; y: number; width: number; height: number };
export const bottom = (b: Box) => b.y + b.height;
export const right = (b: Box) => b.x + b.width;

/**
 * The comic: the first element in `main` with exactly three element
 * children, each holding a visible drawing (`svg[role=img]` or `img`) and a
 * heading. Returns the boxes of the three panels, or null.
 */
export async function comicPanels(page: Page): Promise<Box[] | null> {
  return page.evaluate(() => {
    const main = document.querySelector("main");
    if (!main) return null;
    const shown = (el: Element) => el.checkVisibility() && el.getBoundingClientRect().width > 0;
    for (const el of main.querySelectorAll("*")) {
      const kids = [...el.children];
      if (kids.length !== 3) continue;
      const panel = (k: Element) =>
        [...k.querySelectorAll('svg[role="img"], img')].some(shown) &&
        [...k.querySelectorAll("h2, h3, h4")].some(shown);
      if (kids.every(panel)) return kids.map((k) => k.getBoundingClientRect().toJSON());
    }
    return null;
  });
}

/** The box of the section a heading (by id) belongs to: its `section`, else its parent. */
export function sectionOf(page: Page, id: string) {
  return page.locator(`main #${id}`).first().locator("xpath=ancestor-or-self::section[1]");
}
