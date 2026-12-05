/**
 * Helper for the confirm-pages checks (not a check itself).
 *
 * The landing pages cannot be reached on a route yet: checking the link,
 * confirming and sending again are the subscription backend's (#81, the
 * pipeline over the service binding), which is not built. As with #145,
 * the pages' content is UI in `@bd/ui` whose states show in the local-only
 * component catalog `/_catalog` (apps/web/src/local/catalog.tsx). These
 * checks start the real local site (`startSite` from
 * apps/web/src/local/server.ts) on 127.0.0.1 and look at those states in
 * headless Chromium (playwright-core, as apps/web/scripts/screens.ts does).
 *
 * The writer names the component and its states. The checks find them by
 * reading the catalog page (`/_catalog?theme=light&lang=en`): every element
 * marked `data-shot="<Name>/<state>"`, except the `Mascot` component's own
 * poses. A state is a landing state when it draws Breaker (the design
 * system's `Mascot`, `data-mascot="breaker"`) and has a link to the front
 * page; the link's path gives its language (`/`, `/zh`, `/ja`):
 * - success: Breaker seen from the front (`data-pose="front"`) and a button;
 * - expired: Breaker perched on a post (`data-pose="post"`) and a button.
 * In English the success state also says "You are in" in a heading and its
 * button's name says "weekly"; the expired state says "... link has
 * expired" in a heading and its button's name says "send". Each state is
 * then opened alone at `/_catalog?theme=&lang=&shot=<Name>/<state>`.
 *
 * No network, no file written except pictures in $ONUS_PICTURES.
 */
import { join } from "node:path";

export const ROOT = join(import.meta.dir, "../..");
const WEB = join(ROOT, "apps/web");

const { startSite } = await import(join(WEB, "src/local/server.ts"));
const { chromium } = await import(Bun.resolveSync("playwright-core", WEB));

export const WIDTHS = { desktop: 1440, phone: 390 } as const;
export const LANGS = ["en", "zh", "ja"] as const;
export type Lang = (typeof LANGS)[number];
export type Kind = "success" | "expired";
export const POSE: Record<Kind, string> = { success: "front", expired: "post" };

export interface Served {
  url: string;
  stop(): Promise<void>;
}

export function serve(): Served {
  const site = startSite({ port: 0, hostname: "127.0.0.1", vars: {}, log: () => {} });
  return { url: site.url, stop: () => site.stop() };
}

/** Where pictures go: `$ONUS_PICTURES`, or nowhere when it is not set. */
export function picture(name: string): string | undefined {
  const dir = process.env.ONUS_PICTURES;
  return dir ? join(dir, name.replace(/[^\w.-]+/g, "_")) : undefined;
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

/** Waits until the page is what a reader sees: islands hydrated, a few frames, fonts. */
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

/** What the catalog shows of one state, read in the browser. */
export interface Shot {
  shot: string;
  /** Breaker's visible poses in it. */
  poses: string[];
  /** The paths of its links that go to a front page: "/", "/zh", "/ja". */
  homes: string[];
  headings: string[];
  /** The accessible text of its visible buttons. */
  buttons: string[];
  text: string;
}

/** Reads every state on a catalog page (or the one state of a `shot=` page). */
export function readShots(page: Page): Promise<Shot[]> {
  return page.evaluate(() => {
    const shown = (e: Element) => e.checkVisibility() && e.getBoundingClientRect().width > 0;
    const say = (e: Element) =>
      // biome-ignore lint/performance/useDomNodeTextContent: what a reader sees, hidden parts left out
      (e.getAttribute("aria-label") ?? (e as HTMLElement).innerText ?? "")
        .replace(/\s+/g, " ")
        .trim();
    return [...document.querySelectorAll("[data-shot]")].map((el) => ({
      shot: el.getAttribute("data-shot") ?? "",
      poses: [...el.querySelectorAll('svg[data-mascot="breaker"]')]
        .filter(shown)
        .map((s) => s.getAttribute("data-pose") ?? ""),
      homes: [...el.querySelectorAll("a[href]")]
        .filter(shown)
        .map((a) => new URL((a as HTMLAnchorElement).href).pathname.replace(/(.)\/$/, "$1"))
        .filter((p) => /^\/((zh|ja))?$/.test(p)),
      headings: [...el.querySelectorAll("h1, h2, h3")].filter(shown).map(say),
      buttons: [
        ...el.querySelectorAll(
          'button, [role="button"], input[type="submit"], input[type="button"]',
        ),
      ]
        .filter(shown)
        .map((b) => (b instanceof HTMLInputElement ? b.value : say(b))),
      // biome-ignore lint/performance/useDomNodeTextContent: what a reader sees, hidden parts left out
      text: ((el as HTMLElement).innerText ?? "").replace(/\s+/g, " "),
    }));
  });
}

export const langOf = (home: string): Lang =>
  home === "/zh" ? "zh" : home === "/ja" ? "ja" : "en";

const RULES: Record<Kind, { heading: RegExp; button: RegExp }> = {
  success: { heading: /\byou are in\b/i, button: /weekly/i },
  expired: { heading: /\blink has expired\b/i, button: /send/i },
};

/** Whether a state is a landing state of `kind` in `lang`, by the rules above. */
export function isLanding(s: Shot, kind: Kind, lang: Lang): boolean {
  if (s.shot.startsWith("Mascot/")) return false;
  if (!s.poses.includes(POSE[kind]) || s.buttons.length === 0) return false;
  if (!s.homes.some((h) => langOf(h) === lang)) return false;
  if (lang !== "en") return true;
  const rule = RULES[kind];
  return s.headings.some((h) => rule.heading.test(h)) && s.buttons.some((b) => rule.button.test(b));
}

export type Found = Record<Kind, Record<Lang, string>> & { all: Shot[] };

/**
 * Finds the success and the expired state in each language on the catalog
 * page; fails, naming what is missing, when one is not there.
 */
export async function findLanding(site: Served, browser: Browser): Promise<Found> {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const res = await open(page, `${site.url}/_catalog?theme=light&lang=en`);
  if (res?.status() !== 200) fail(`/_catalog answered ${res?.status()}`);
  const all = await readShots(page);
  await page.close();
  const found = { all } as Found;
  const missing: string[] = [];
  for (const kind of ["success", "expired"] as const) {
    found[kind] = {} as Record<Lang, string>;
    for (const lang of LANGS) {
      const hit = all.find((s) => isLanding(s, kind, lang));
      if (hit) found[kind][lang] = hit.shot;
      else missing.push(`${kind} in ${lang}`);
    }
  }
  if (missing.length > 0)
    fail(
      `the catalog (${all.length} states) has no landing state for ${missing.join(", ")}: success = Breaker "front", expired = Breaker "post", each with a button and a link to the front page (in English: "You are in" + a "weekly" button; "link has expired" + a "send" button)`,
    );
  return found;
}

/** The address of one state alone. */
export function shotUrl(site: Served, shot: string, theme = "light", lang: Lang = "en"): string {
  return `${site.url}/_catalog?theme=${theme}&lang=${lang}&shot=${encodeURIComponent(shot)}`;
}

/** Opens one state alone and fails unless it is there. */
export async function openShot(
  page: Page,
  site: Served,
  shot: string,
  theme = "light",
  lang: Lang = "en",
) {
  const res = await open(page, shotUrl(site, shot, theme, lang));
  if (res?.status() !== 200)
    fail(`${shot} (${theme}, ${lang}): the catalog answered ${res?.status()}`);
}

export type Box = { x: number; y: number; width: number; height: number };
