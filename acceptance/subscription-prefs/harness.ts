/**
 * Helper for the subscription-prefs checks (not a check itself).
 *
 * The preferences page cannot be reached on a route yet: reading the
 * link's token, changing or deleting the subscription and sending email
 * are the subscription backend's (#81, the pipeline over the service
 * binding), which is not built. As with #145 and #148, the page's content
 * is UI in `@bd/ui` whose states show in the local-only component catalog
 * `/_catalog` (apps/web/src/local/catalog.tsx). These checks start the
 * real local site (`startSite` from apps/web/src/local/server.ts) on
 * 127.0.0.1 and look at those states in headless Chromium (playwright-core,
 * as apps/web/scripts/screens.ts does).
 *
 * The writer names the component and its states. The checks find them by
 * reading the catalog page (`/_catalog?theme=light&lang=en`): every element
 * marked `data-shot="<Name>/<state>"`, except the `Mascot` component's own
 * poses. A state is a preferences state when a reader sees in it:
 * - a notice (`role="status"`, as on boards 39 and 40);
 * - exactly three radio options of one group (`input[type=radio]` or
 *   `role="radio"`, sharing a name or a `radiogroup`);
 * - a submit button.
 * Its language is the notice's script: kana is Japanese, Han without kana
 * is Chinese, neither is English. Each state is then opened alone at
 * `/_catalog?theme=&lang=&shot=<Name>/<state>`.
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

export type Box = { x: number; y: number; width: number; height: number };

export interface Radio {
  /** What a reader hears for it: its label's text. */
  label: string;
  checked: boolean;
  box: Box;
}

/** What the catalog shows of one state, read in the browser. */
export interface Shot {
  shot: string;
  /** The visible notices' text (`role="status"`). */
  notices: string[];
  /** The notice's box, the first one. */
  notice: Box | null;
  /** The accessible names of the buttons and links inside the notice. */
  noticeControls: string[];
  /** The radio groups, by group, each with its options. */
  groups: { name: string; label: string; radios: Radio[] }[];
  /** Visible submit buttons: their names, whether they are in the radios' form, and boxes. */
  submits: { name: string; sameForm: boolean; box: Box }[];
  /** Controls that offer the email's language: name and the choices' text. */
  languages: { name: string; choices: string[]; box: Box }[];
  /** Breaker's visible poses. */
  poses: string[];
  headings: string[];
  text: string;
}

/** Reads every state on a catalog page (or the one state of a `shot=` page). */
export function readShots(page: Page): Promise<Shot[]> {
  return page.evaluate(() => {
    const shown = (e: Element) => e.checkVisibility() && e.getBoundingClientRect().width > 0;
    const flat = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
    const box = (e: Element) => e.getBoundingClientRect().toJSON();
    const nameOf = (e: Element): string => {
      const aria = e.getAttribute("aria-label");
      if (aria) return flat(aria);
      const by = e.getAttribute("aria-labelledby");
      if (by)
        return flat(
          by
            .split(/\s+/)
            // biome-ignore lint/performance/useDomNodeTextContent: what a reader sees
            .map((id) => (document.getElementById(id) as HTMLElement | null)?.innerText ?? "")
            .join(" "),
        );
      const labels = (e as HTMLInputElement).labels;
      // biome-ignore lint/performance/useDomNodeTextContent: what a reader sees
      if (labels && labels.length > 0) return flat([...labels].map((l) => l.innerText).join(" "));
      if (e instanceof HTMLInputElement && (e.type === "submit" || e.type === "button"))
        return flat(e.value);
      // biome-ignore lint/performance/useDomNodeTextContent: what a reader sees
      return flat((e as HTMLElement).innerText);
    };
    const isChecked = (r: Element) =>
      r instanceof HTMLInputElement ? r.checked : r.getAttribute("aria-checked") === "true";
    return [...document.querySelectorAll("[data-shot]")].map((el) => {
      const radios = [...el.querySelectorAll('input[type="radio"], [role="radio"]')].filter(
        (r) => shown(r) || shown(r.closest("label") ?? r),
      );
      const groups = new Map<string, Element[]>();
      const boxes = [...el.querySelectorAll('[role="radiogroup"], fieldset')];
      for (const r of radios) {
        const key =
          r instanceof HTMLInputElement && r.name
            ? `name:${r.name}`
            : `group:${boxes.indexOf(r.closest('[role="radiogroup"], fieldset') as Element)}`;
        groups.set(key, [...(groups.get(key) ?? []), r]);
      }
      const groupLabel = (rs: Element[]) => {
        const g = rs[0]?.closest('[role="radiogroup"], fieldset');
        if (!g) return "";
        const legend = g.querySelector(":scope > legend");
        // biome-ignore lint/performance/useDomNodeTextContent: what a reader sees
        return legend ? flat((legend as HTMLElement).innerText) : nameOf(g);
      };
      const editionForm = (radios[0] as HTMLInputElement | undefined)?.form ?? null;
      const notices = [...el.querySelectorAll('[role="status"]')].filter(shown);
      const languages: { name: string; choices: string[]; box: object }[] = [];
      for (const s of el.querySelectorAll("select")) {
        if (!shown(s)) continue;
        languages.push({
          name: nameOf(s),
          choices: [...s.options].map((o) => flat(o.text)),
          box: box(s),
        });
      }
      return {
        shot: el.getAttribute("data-shot") ?? "",
        // biome-ignore lint/performance/useDomNodeTextContent: what a reader sees
        notices: notices.map((n) => flat((n as HTMLElement).innerText)),
        notice: notices[0] ? box(notices[0]) : null,
        noticeControls: notices[0]
          ? [
              ...notices[0].querySelectorAll(
                'button, [role="button"], a[href], input[type="submit"], input[type="button"]',
              ),
            ]
              .filter(shown)
              .map(nameOf)
          : [],
        groups: [...groups.entries()].map(([name, rs]) => ({
          name,
          label: groupLabel(rs),
          radios: rs.map((r) => ({
            label: nameOf(r),
            checked: isChecked(r),
            box: box(r.closest("label") ?? r),
          })),
        })),
        submits: [...el.querySelectorAll('button, input[type="submit"]')]
          .filter(
            (b) =>
              shown(b) &&
              (b instanceof HTMLButtonElement ? b.type === "submit" : true) &&
              !notices.some((n) => n.contains(b)),
          )
          .map((b) => ({
            name: nameOf(b),
            sameForm: editionForm !== null && (b as HTMLButtonElement).form === editionForm,
            box: box(b),
          })),
        languages,
        poses: [...el.querySelectorAll('svg[data-mascot="breaker"]')]
          .filter(shown)
          .map((s) => s.getAttribute("data-pose") ?? ""),
        headings: [...el.querySelectorAll("h1, h2, h3")].filter(shown).map(nameOf),
        // biome-ignore lint/performance/useDomNodeTextContent: what a reader sees
        text: flat((el as HTMLElement).innerText),
      };
    }) as unknown as Shot[];
  });
}

/** The language of a state, by the script of its notice. */
export function langOf(s: Shot): Lang {
  const t = s.notices.join(" ");
  if (/[぀-ヿ]/.test(t)) return "ja";
  if (/[一-鿿]/.test(t)) return "zh";
  return "en";
}

/** The group of exactly three radio options, when the state has one. */
export function editions(s: Shot) {
  return s.groups.find((g) => g.radios.length === 3);
}

export function isPrefs(s: Shot): boolean {
  if (s.shot.startsWith("Mascot/")) return false;
  return s.notices.length > 0 && editions(s) !== undefined && s.submits.length > 0;
}

/** In English, which option is which, by what its label says. */
export const OPTION = {
  daily: /\b(every morning|daily|every day)\b/i,
  weekly: /\b(every monday|weekly|monday)\b/i,
  none: /\b(not at all|none|unsubscribe|no emails?|stop)\b/i,
} as const;

export type Found = { prefs: Record<Lang, string[]>; all: Shot[] };

/**
 * Finds the preferences states in each language on the catalog page; fails,
 * naming what is missing, when a language has none.
 */
export async function findPrefs(site: Served, browser: Browser): Promise<Found> {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const res = await open(page, `${site.url}/_catalog?theme=light&lang=en`);
  if (res?.status() !== 200) fail(`/_catalog answered ${res?.status()}`);
  const all = await readShots(page);
  await page.close();
  const prefs = { en: [], zh: [], ja: [] } as Record<Lang, string[]>;
  for (const s of all) if (isPrefs(s)) prefs[langOf(s)].push(s.shot);
  const missing = LANGS.filter((l) => prefs[l].length === 0);
  if (missing.length > 0)
    fail(
      `the catalog (${all.length} states) has no subscription preferences state in ${missing.join(", ")}: a notice (role="status"), three radio options of one group and a submit button, the notice in that language`,
    );
  return { prefs, all };
}

/** The address of one state alone. */
export function shotUrl(site: Served, shot: string, theme = "light", lang: Lang = "en"): string {
  return `${site.url}/_catalog?theme=${theme}&lang=${lang}&shot=${encodeURIComponent(shot)}`;
}

/** Opens one state alone and fails unless it is there; returns what it shows. */
export async function openShot(
  page: Page,
  site: Served,
  shot: string,
  theme = "light",
  lang: Lang = "en",
): Promise<Shot> {
  const res = await open(page, shotUrl(site, shot, theme, lang));
  if (res?.status() !== 200)
    fail(`${shot} (${theme}, ${lang}): the catalog answered ${res?.status()}`);
  const [s] = await readShots(page);
  if (!s) fail(`${shot} (${theme}, ${lang}): the state is not shown alone`);
  return s;
}

/** A time of day as each language writes it: 08:00, 8 am, 8時, 8点. */
export const TIME = /\d{1,2}:\d{2}|\d{1,2}\s?(am|pm)\b|\d{1,2}\s?[点時]/i;
