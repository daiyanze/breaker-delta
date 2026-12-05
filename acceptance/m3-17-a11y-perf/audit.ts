/**
 * Helper for the checks (not a check). Starts the real local site over the
 * fixtures on a free localhost port and drives every page a reader can open
 * in headless Chromium (Playwright's library, the browser `bun run ui:browser`
 * installs; no network). Prints one JSON line: how much it looked at, and
 * every finding, each `{ area, page, detail }` with `area` one of
 * `keyboard`, `contrast`, `mobile`, `load`.
 *
 * Pages: every route of `apps/web` (front page, a topic, track record,
 * search, sources, a source group, echoes, changes, and a page that does not
 * exist) in every site language over the `busy` fixtures, and the same
 * routes in the default language over every other fixture set. A response
 * that is not HTML (the plain-text 404) is weighed but not judged otherwise.
 *
 * - keyboard (busy, default language, light and dark, 1280 px wide): pressing
 *   Tab from the top of the page reaches every visible focusable element, and
 *   each one looks different on screen while it has keyboard focus than
 *   without it (a picture of it and the space around it, 8 px, taken both
 *   ways, must differ).
 * - contrast (light and dark, 1280 and 320 px): every visible text has a
 *   contrast ratio with what is behind it of at least 4.5:1, or 3:1 for large
 *   text (24 px, or 18.66 px bold) (WCAG 2.2 AA, 1.4.3). Text over a
 *   background image is not judged.
 * - mobile (320 and 375 px): the page sets a viewport of the device width and
 *   does not stop zooming, and nothing makes the page wider than the screen
 *   (WCAG 2.2 AA, 1.4.10 and 1.4.4).
 * - load (busy, every page, an empty cache, 375 px): what the page fetches
 *   until the network is idle weighs at most 1600 KiB. HTML, CSS, script and
 *   JSON count at their gzip size when the local server does not compress
 *   them, as the hosted site sends them compressed; fonts and images count
 *   as sent.
 */
import { gzipSync } from "node:zlib";
// Relative: the workspace links packages per app, not at the root.
import playwright from "../../apps/web/node_modules/playwright-core/index.js";
import { startSite } from "../../apps/web/src/local/index.ts";
import { createFixtureReadQueries, FIXTURE_SET_NAMES } from "../../packages/fixtures/src/index.ts";

const { chromium } = playwright;
const LOAD_BUDGET = 1600 * 1024;
const FOCUSABLE =
  "a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]";
const QUIET_CSS = "*,*::before,*::after{transition:none!important;animation:none!important}";

type Finding = { area: string; page: string; detail: string };
const findings: Finding[] = [];
const add = (area: string, page: string, detail: string) => findings.push({ area, page, detail });

async function routesOf(set: string): Promise<string[]> {
  const q = createFixtureReadQueries(set as (typeof FIXTURE_SET_NAMES)[number]);
  const routes = ["/", "/record", "/search", "/search?q=a", "/sources", "/echoes", "/changes"];
  routes.push("/no-such-page");
  const sets = await import("../../packages/fixtures/src/index.ts");
  const raw = sets.RAW_SETS[set as keyof typeof sets.RAW_SETS];
  for (const slug of Object.keys(raw.topics)) {
    if ((await q.topic(slug))?.kind === "topic") {
      routes.push(`/topic/${slug}`);
      break;
    }
  }
  const group = Object.keys(raw.sourceDetails)[0];
  if (group !== undefined) routes.push(`/sources/${group}`);
  return routes;
}

const withSet = (path: string, set: string) => `${path}${path.includes("?") ? "&" : "?"}set=${set}`;

const site = startSite({ port: 0, vars: { READ_SOURCE: "fixtures" }, log: () => {} });
const browser = await chromium.launch();
const stats = { pages: 0, html: 0, texts: 0, focusables: 0, focusPictures: 0, weighed: 0 };
try {
  const meta = await createFixtureReadQueries("busy").siteMeta();
  const pages: { path: string; busy: boolean; lang: string }[] = [];
  for (const set of FIXTURE_SET_NAMES) {
    const routes = await routesOf(set);
    const langs = set === "busy" ? meta.languages : [meta.defaultLanguage];
    for (const lang of langs) {
      const prefix = lang === meta.defaultLanguage ? "" : `/${lang}`;
      for (const r of routes) {
        pages.push({ path: withSet(prefix + r, set), busy: set === "busy", lang });
      }
    }
  }
  stats.pages = pages.length;

  // contrast and mobile
  for (const scheme of ["light", "dark"] as const) {
    for (const width of [1280, 375, 320]) {
      const ctx = await browser.newContext({
        viewport: { width, height: 800 },
        colorScheme: scheme,
      });
      const page = await ctx.newPage();
      for (const p of pages) {
        const label = `${p.path} (${scheme}, ${width} px)`;
        const res = await page.goto(site.url + p.path, { waitUntil: "load" });
        if (!(res?.headers()["content-type"] ?? "").includes("text/html")) continue;
        await page.addStyleTag({ content: QUIET_CSS });
        if (width !== 375) {
          const bad = await page.evaluate(contrastFailures);
          stats.texts += bad.checked;
          if (scheme === "light" && width === 1280) stats.html += 1;
          for (const b of bad.failures) add("contrast", label, b);
        }
        if (width !== 1280 && scheme === "light") {
          const m = await page.evaluate(() => ({
            viewport:
              document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "",
            wider: document.documentElement.scrollWidth - window.innerWidth,
          }));
          const vp = m.viewport.replace(/\s/g, "").toLowerCase();
          if (!vp.split(",").includes("width=device-width")) {
            add("mobile", label, `viewport is "${m.viewport}", not the device width`);
          }
          const max = /maximum-scale=([\d.]+)/.exec(vp);
          if (/user-scalable=(no|0)/.test(vp) || (max && Number(max[1]) < 2)) {
            add("mobile", label, `viewport "${m.viewport}" stops zooming`);
          }
          if (m.wider > 0) add("mobile", label, `the page is ${m.wider} px wider than the screen`);
        }
      }
      await ctx.close();
    }
  }

  // keyboard
  for (const scheme of ["light", "dark"] as const) {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      colorScheme: scheme,
    });
    const page = await ctx.newPage();
    for (const p of pages.filter((x) => x.busy && x.lang === meta.defaultLanguage)) {
      const label = `${p.path} (${scheme})`;
      const res = await page.goto(site.url + p.path, { waitUntil: "load" });
      if (!(res?.headers()["content-type"] ?? "").includes("text/html")) continue;
      await page.addStyleTag({ content: QUIET_CSS });
      const count = await page.evaluate((sel) => {
        const all = [...document.querySelectorAll<HTMLElement>(sel)].filter(
          (e) =>
            e.tabIndex >= 0 &&
            !(e as HTMLButtonElement).disabled &&
            e.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
        );
        all.forEach((e, i) => {
          e.dataset.onusK = String(i);
        });
        return all.length;
      }, FOCUSABLE);
      stats.focusables += count;
      const reached = new Set<string>();
      for (let i = 0; i < count + 5 && reached.size < count; i++) {
        await page.keyboard.press("Tab");
        const box = await page.evaluate(() => {
          const e = document.activeElement as HTMLElement | null;
          const k = e?.dataset?.onusK;
          if (!e || k === undefined) return null;
          const r = e.getBoundingClientRect();
          return { k, x: r.x, y: r.y, w: r.width, h: r.height, html: e.outerHTML.slice(0, 90) };
        });
        if (box === null || reached.has(box.k)) continue;
        reached.add(box.k);
        const vw = 1280;
        const vh = 800;
        const x = Math.max(0, box.x - 8);
        const y = Math.max(0, box.y - 8);
        const clip = {
          x,
          y,
          width: Math.max(1, Math.min(vw, box.x + box.w + 8) - x),
          height: Math.max(1, Math.min(vh, box.y + box.h + 8) - y),
        };
        const on = await page.screenshot({ clip });
        await page.evaluate(() => (document.activeElement as HTMLElement).blur());
        const off = await page.screenshot({ clip });
        stats.focusPictures += 1;
        if (Buffer.compare(on, off) === 0) {
          add("keyboard", label, `no visible change on keyboard focus: ${box.html}`);
        }
        await page.evaluate((k) => {
          document.querySelector<HTMLElement>(`[data-onus-k="${k}"]`)?.focus();
        }, box.k);
      }
      if (reached.size < count) {
        const missed = await page.evaluate(
          (got) =>
            [...document.querySelectorAll<HTMLElement>("[data-onus-k]")]
              .filter((e) => !got.includes(e.dataset.onusK as string))
              .map((e) => e.outerHTML.slice(0, 90)),
          [...reached],
        );
        add(
          "keyboard",
          label,
          `Tab reaches ${reached.size} of ${count} focusable elements; not: ${missed.slice(0, 3).join(" ; ")}`,
        );
      }
    }
    await ctx.close();
  }

  // load
  for (const p of pages.filter((x) => x.busy)) {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
    const page = await ctx.newPage();
    const sizes: Promise<number>[] = [];
    page.on("requestfinished", (req) => {
      sizes.push(
        (async () => {
          const res = await req.response();
          if (res === null) return 0;
          const type = req.resourceType();
          const text = ["document", "stylesheet", "script", "fetch", "xhr"].includes(type);
          const encoded = res.headers()["content-encoding"];
          const body = await res.body().catch(() => Buffer.alloc(0));
          return text && !encoded ? gzipSync(body).length : body.length;
        })(),
      );
    });
    await page.goto(site.url + p.path, { waitUntil: "networkidle" });
    const total = (await Promise.all(sizes)).reduce((a, b) => a + b, 0);
    stats.weighed += 1;
    if (total > LOAD_BUDGET) {
      add("load", p.path, `weighs ${Math.round(total / 1024)} KiB, over 1600 KiB`);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  await site.stop();
}
process.stdout.write(`${JSON.stringify({ stats, findings })}\n`);
process.exit(0);

/** Runs in the page: texts whose contrast is under WCAG AA, and how many were judged. */
function contrastFailures() {
  type Rgba = [number, number, number, number];
  const parse = (c: string): Rgba | null => {
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) return null;
    const p = (m[1] as string)
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number);
    return [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0, p[3] ?? 1];
  };
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = (c: Rgba) => 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
  const over = (top: Rgba, bottom: Rgba): Rgba => {
    const a = top[3];
    return [
      top[0] * a + bottom[0] * (1 - a),
      top[1] * a + bottom[1] * (1 - a),
      top[2] * a + bottom[2] * (1 - a),
      1,
    ];
  };
  const failures: string[] = [];
  let checked = 0;
  for (const el of document.body.querySelectorAll<HTMLElement>("*")) {
    const own = [...el.childNodes].some(
      (n) => n.nodeType === 3 && (n.textContent ?? "").trim().length > 0,
    );
    if (!own) continue;
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (el.closest('[aria-hidden="true"]')) continue;
    const cs = getComputedStyle(el);
    let fg = parse(cs.color);
    if (fg === null) continue;
    const layers: Rgba[] = [];
    let image = false;
    let opacity = 1;
    for (let node: Element | null = el; node; node = node.parentElement) {
      const s = getComputedStyle(node);
      opacity *= Number(s.opacity);
      if (s.backgroundImage !== "none") image = true;
      const b = parse(s.backgroundColor);
      if (b && b[3] > 0) {
        layers.push(b);
        if (b[3] >= 1) break;
      }
    }
    if (image) continue;
    // Nothing opaque behind it: the canvas, dark only where the page opts in.
    const dark =
      matchMedia("(prefers-color-scheme: dark)").matches &&
      getComputedStyle(document.documentElement).colorScheme.includes("dark");
    let bg: Rgba = dark ? [18, 18, 18, 1] : [255, 255, 255, 1];
    for (const l of layers.reverse()) bg = over(l, bg);
    if (fg[3] < 1) fg = over(fg, bg);
    if (opacity < 1) fg = over([fg[0], fg[1], fg[2], opacity], bg);
    const a = lum(fg);
    const b = lum(bg);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const size = Number.parseFloat(cs.fontSize);
    const need = size >= 24 || (Number(cs.fontWeight) >= 700 && size >= 18.66) ? 3 : 4.5;
    checked += 1;
    if (ratio < need) {
      const text = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
      failures.push(
        `"${text}" is ${ratio.toFixed(2)}:1, under ${need}:1 (${cs.color} on rgb(${bg.slice(0, 3).map(Math.round).join(", ")}))`,
      );
    }
  }
  return { checked, failures };
}
