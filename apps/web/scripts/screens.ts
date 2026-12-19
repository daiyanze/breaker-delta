/**
 * The screenshot check (#258, ADR 0020 section 12): every state in the
 * catalog, in each theme and width, at rest, hovered and focused, compared
 * with the same states of another commit, on this machine.
 *
 *   bun run ui:screens               compare with where this branch left develop
 *   --base=<ref>                     compare with another commit
 *   --hashes=<file>                  the base's hashes, from its `--write`: a
 *                                    picture with the base's hash is not taken again
 *   --allow-surprises                a changed component whose files are not in
 *                                    this change does not fail the run
 *   --write=<file>                   only take the pictures and write their hashes
 *   --languages                      take every component in every language:
 *                                    fail if one not in LANGUAGE_DEPENDENT
 *                                    differs from English, report one listed
 *                                    that never does (Linux: macOS picks CJK
 *                                    fonts by page language)
 *
 * No picture is committed. A component's states share one page (a sheet), so
 * a run loads hundreds of pages, not thousands, and hover and focus are
 * forced on every state of it at once (CDP `forcePseudoState`): CSS, not
 * pointer events, is what they show. Pictures that differ by a byte are
 * taken again for both commits and compared state by state, pixel by pixel.
 *
 * It starts the local site in process (no Cloudflare tooling) and drives
 * headless Chromium with Playwright's library on Bun. The browser is not
 * part of `bun install`: `bun run ui:browser` downloads it once, or
 * `BD_SCREENS_CHROME` names a Chrome already on the machine.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { parseArgs } from "node:util";
import { type Browser, type CDPSession, chromium, type Page } from "playwright-core";
import {
  BASE_LANGUAGE,
  type Difference,
  fontsSwap,
  judge,
  LANGUAGE_DEPENDENT,
  languageFindings,
  markChanges,
  overThreshold,
  POSES,
  type Pose,
  pictureKey,
  type Sheet,
  sheetKey,
  sheetsOf,
  THRESHOLD,
  touchedComponents,
  WIDTHS,
} from "./sheets.ts";

const ROOT = join(import.meta.dir, "../../..");
const OUT = join(ROOT, ".ui-screens");
// The first in document order is hovered and focused. `summary` is a
// `<details>` button (LanguageMenu): without it the first match of a closed
// menu is a hidden link.
const FOCUSABLE = "a[href], button, input, select, textarea, summary, [tabindex]";
/** How many browsers work at once: one per CPU, up to 8. */
const WORKERS = Math.min(8, availableParallelism());
/** How long an island may take to hydrate, in milliseconds. */
const HYDRATE_LIMIT = 10_000;

/**
 * How long every frame on a sheet must stay unchanged before its picture is
 * taken (#466). Longer than the mail composer's preview delay (120 ms) with
 * room for the post it then makes.
 */
const FRAME_QUIET = 500;

/** What every frame on a sheet loads (#466): a fixed, empty page. */
const FRAME_PAGE = "<!doctype html><html><head><meta charset=utf-8></head><body></body></html>";
/** Room above and below a state for what paints outside its box: rings, shadows. */
const ROOM = 48;
/** The tallest piece of a sheet taken at once: Chromium draws at most 16384 pixels. */
const STRIP = 8000;

/** One checkout's catalog, served. */
interface Side {
  url: string;
  states: ReadonlyMap<string, readonly string[]>;
  themes: readonly Sheet["theme"][];
  languages: readonly Sheet["lang"][];
  href(theme: Sheet["theme"], lang: Sheet["lang"], shot: string): string;
  stop(): Promise<void>;
}

async function serve(dir: string): Promise<Side> {
  type Catalog = typeof import("@bd/ui/catalog");
  type Page = typeof import("../src/local/catalog.tsx");
  type Local = typeof import("../src/local/index.ts");
  const catalog: Catalog = await import(join(dir, "packages/ui/src/catalog/index.ts"));
  const page: Page = await import(join(dir, "apps/web/src/local/catalog.tsx"));
  const local: Local = await import(join(dir, "apps/web/src/local/index.ts"));
  const site = local.startSite({ port: 0, vars: {}, log: () => {} });
  return {
    url: site.url,
    states: new Map(catalog.CATALOG.map((e) => [e.name, e.states])),
    themes: catalog.THEMES,
    languages: page.LANGUAGES,
    href: page.catalogHref,
    stop: async () => void (await site.stop()),
  };
}

/** Runs a command, returning what it printed; throws with its errors when it fails. */
async function run(cmd: string[], cwd = ROOT): Promise<string> {
  const child = Bun.spawn(cmd, { cwd, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (code !== 0) throw new Error(`${cmd.join(" ")}: ${err}`);
  return out;
}

/** The files this checkout changed since `base`, not committed ones included. */
async function changedFiles(base: string): Promise<string[]> {
  const tracked = await run(["git", "diff", "--name-only", "--no-renames", "-z", base]);
  const added = await run(["git", "ls-files", "--others", "--exclude-standard", "-z"]);
  return `${tracked}${added}`.split("\0").filter((f) => f !== "");
}

/** A copy of another commit, with its own dependencies. */
async function checkout(ref: string, dir: string): Promise<void> {
  const tar = join(dir, "..", "base.tar");
  mkdirSync(dir, { recursive: true });
  const paths = ["--", ".", ":(exclude)apps/web/screenshots"];
  await run(["git", "archive", "--format=tar", "-o", tar, ref, ...paths]);
  await run(["tar", "-xf", tar, "-C", dir]);
  await run(["bun", "install", "--frozen-lockfile"], dir);
}

/** One state on a sheet. `area` is its own box's, without the room around it. */
interface Cell {
  state: string;
  top: number;
  height: number;
  area: number;
  /** Something in it can be hovered and focused. */
  live: boolean;
}

/** A sheet in one pose: a picture, in strips of at most `STRIP` pixels. */
interface Picture {
  pose: Pose;
  cells: Cell[];
  strips: string[];
}

/** A browser: a page to load sheets in, and one to compare pictures in. */
interface Worker {
  page: Page;
  cdp: CDPSession;
  reader: Page;
  /** The document `page` gets for `SHEET_PATH`. */
  html: string;
}
const SHEET_PATH = "/__sheet";
/** Each side's stylesheets, by URL, as the sheets get them (`fontsSwap`). */
const stylesheets = new Map<string, string>();

async function launch(): Promise<Browser> {
  try {
    // A browser already on the machine, when `ui:browser` cannot download one.
    const path = process.env.BD_SCREENS_CHROME;
    return await chromium.launch(path ? { executablePath: path } : {});
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("Executable doesn't exist")) {
      throw new Error("no headless Chromium: run `bun run ui:browser` once, then try again");
    }
    throw error;
  }
}

async function startWorker(browser: Browser): Promise<Worker> {
  const context = await browser.newContext({ deviceScaleFactor: 1, reducedMotion: "reduce" });
  const reader = await context.newPage();
  await reader.addScriptTag({ content: `globalThis.markChanges = ${markChanges.toString()};` });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const worker: Worker = { page, cdp, reader, html: "" };
  await page.route(`**${SHEET_PATH}`, (route) =>
    route.fulfill({ contentType: "text/html; charset=utf-8", body: worker.html }),
  );
  // A frame's own page (the mail composer's preview) is not part of any
  // component's pictures, and the site answers it with whatever the desk's
  // state is, its stylesheet's faces `optional`, so it drew differently from
  // run to run (#466). Every frame gets the same empty page instead.
  await page.route("**/*", (route) => {
    const request = route.request();
    if (request.resourceType() === "document" && request.frame() !== page.mainFrame()) {
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: FRAME_PAGE });
    }
    return route.fallback();
  });
  // Requests a frame has not had answered yet: a frame's old document stays
  // `complete` while its next one is on the way.
  let inFlight = 0;
  const mine = (r: { frame(): unknown }) => r.frame() !== page.mainFrame();
  page.on("request", (r) => {
    if (mine(r)) inFlight++;
  });
  const ended = (r: { frame(): unknown }) => {
    if (mine(r)) inFlight = Math.max(0, inFlight - 1);
  };
  page.on("requestfinished", ended);
  page.on("requestfailed", ended);
  await page.exposeFunction("bdFramesBusy", () => inFlight > 0);
  return worker;
}

/**
 * A page's head with each linked stylesheet put in its place as a `<style>`,
 * its faces made to swap in (`fontsSwap`). The sheet is served by a route,
 * and a route turns the browser's cache off and sends every request through
 * this process, so a font is never sure to be in time for the site's
 * `font-display: optional`: a slice that came late was not used, and the
 * same page gave pictures with and without it (#354). The pictures show the
 * page with its fonts, so each face swaps in when its file comes, and `open`
 * and `capture` wait for it. (`block` is no better: a slice that came in its
 * block period could leave its text undrawn in a picture.)
 */
async function withStyles(side: Side, head: string): Promise<string> {
  const links = [...head.matchAll(/<link rel="stylesheet" href="([^"]+)"\s*\/?>/g)];
  if (links.length === 0) throw new Error("no stylesheet in the page's head");
  let out = head;
  for (const [tag, href] of links) {
    const url = new URL(href as string, side.url).href;
    let css = stylesheets.get(url);
    if (css === undefined) {
      const answer = await fetch(url);
      if (!answer.ok) throw new Error(`no stylesheet: ${url} (${answer.status})`);
      css = fontsSwap(await answer.text());
      stylesheets.set(url, css);
    }
    out = out.replace(tag, () => `<style>${css}</style>`);
  }
  return out;
}

/** A state's own page: its document up to `<body>`, and what is in it. */
async function statePage(side: Side, s: Sheet, state: string) {
  const path = side.href(s.theme, s.lang, `${s.component}/${state}`);
  const answer = await fetch(`${side.url}${path}`);
  const text = await answer.text();
  const start = text.indexOf("<body>");
  const end = text.lastIndexOf("</body>");
  if (!answer.ok || start < 0 || end < 0) throw new Error(`no page: ${path} (${answer.status})`);
  return { head: text.slice(0, start), body: text.slice(start + "<body>".length, end) };
}

/**
 * Load a sheet: every state's page body, one under the other, in the first's
 * document. Every face swaps in when its file comes (`fontsSwap`), so a face
 * the page uses is in the picture however long it took. Then wait for what
 * the pictures depend on, each by name: images, fonts and islands.
 */
async function open(worker: Worker, side: Side, sheet: Sheet, states: readonly string[]) {
  const { page } = worker;
  const pages = await Promise.all(states.map((state) => statePage(side, sheet, state)));
  const cells = pages.map(({ body }) => `<div data-sheet-cell>${body}</div>`);
  const head = await withStyles(side, pages[0]?.head ?? "");
  worker.html = `${head}<body>${cells.join("")}</body></html>`;
  await page.setViewportSize({ width: WIDTHS[sheet.width], height: 1200 });
  const go = () => page.goto(`${side.url}${SHEET_PATH}`, { waitUntil: "load" });
  await go();
  // Both families must be declared (`fonts.check` alone is true for a family
  // no `@font-face` declares), every face must swap in when it comes, and no face
  // the page asked for may still be loading or have failed. A face the page
  // does not use stays unloaded.
  const problems = await page.evaluate(
    async ({ limit, room, focusable, quiet }) => {
      const frame = () => new Promise((done) => requestAnimationFrame(done));
      // No caret in a picture; room above each state, and nothing collapses into it.
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(
        `* { caret-color: transparent !important; }
         [data-sheet-cell] { display: flow-root; box-sizing: border-box; padding-top: ${room}px; }`,
      );
      document.adoptedStyleSheets.push(sheet);
      const end = performance.now() + limit;
      // Preact keeps its tree on the element it hydrates, as `__k` (its
      // build's name for `_children`). Were that renamed, every island would
      // time out here, and say so.
      const cold = () => [...document.querySelectorAll("bd-island")].filter((e) => !("__k" in e));
      while (cold().length > 0 && performance.now() < end) {
        await new Promise((done) => setTimeout(done, 2));
      }
      const late = cold().map((e) => `island ${e.getAttribute("name")} (not hydrated)`);
      // An island's effects run after a frame, and may render again in the next.
      if (document.querySelector("bd-island") !== null) {
        await frame();
        await frame();
        await new Promise((done) => setTimeout(done, 0));
        await frame();
      }
      // `decode` fails for a broken image, which then is what the page shows.
      await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
      // A face starts loading when a layout first needs it, and `fonts.ready`
      // does not wait for one no layout has asked for yet: lay out, then wait,
      // until no face is loading.
      const loading = () => [...document.fonts].some((f) => f.status === "loading");
      const fontsEnd = performance.now() + limit;
      do {
        await frame();
        await document.fonts.ready;
      } while (loading() && performance.now() < fontsEnd);
      // A frame loads on its own schedule, and may load again: the mail
      // composer posts its preview into its frame a moment after it renders
      // (#466), then fits the frame to the page. The outer document's fonts
      // and islands do not cover a frame's. Wait until every frame has
      // loaded, its own faces have come and nothing about it has changed for
      // `FRAME_QUIET` ms: its size, how many times it loaded, its document.
      const frames = () => [...document.querySelectorAll("iframe")];
      if (frames().length > 0) {
        // Counted from here: a frame's first load may have come already,
        // which is fine, since only a change in the count matters.
        const loads = new Map<HTMLIFrameElement, number>();
        for (const f of frames()) {
          loads.set(f, 0);
          f.addEventListener("load", () => loads.set(f, (loads.get(f) ?? 0) + 1));
        }
        const busy = (globalThis as unknown as { bdFramesBusy?: () => Promise<boolean> })
          .bdFramesBusy;
        let ready = true;
        const state = () =>
          frames()
            .map((f) => {
              let doc = "opaque";
              try {
                const d = f.contentDocument;
                if (d) {
                  const fonts = [...d.fonts].some((x) => x.status === "loading");
                  if (d.readyState !== "complete" || fonts) ready = false;
                  doc = `${d.readyState}:${fonts}:${d.documentElement?.scrollHeight ?? 0}`;
                }
              } catch {}
              return `${f.offsetWidth}x${f.offsetHeight}:${loads.get(f) ?? 0}:${doc}`;
            })
            .join("|");
        const framesEnd = performance.now() + limit;
        let last = "";
        let quietSince = performance.now();
        let settled = false;
        while (performance.now() < framesEnd) {
          await new Promise((done) => setTimeout(done, 25));
          await frame();
          ready = true;
          const now = state();
          if ((await busy?.()) === true) ready = false;
          if (now !== last || !ready) {
            last = now;
            quietSince = performance.now();
          } else if (performance.now() - quietSince >= quiet) {
            settled = true;
            break;
          }
        }
        if (!settled) late.push("a frame (still loading or changing)");
      }
      // Whole-pixel cells, as tall as all they draw, so each starts on a pixel.
      for (const cell of document.querySelectorAll<HTMLElement>("[data-sheet-cell]")) {
        const { top } = cell.getBoundingClientRect();
        let bottom = top + cell.scrollHeight;
        for (const e of cell.querySelectorAll("*")) {
          if (!e.checkVisibility({ visibilityProperty: true })) continue;
          bottom = Math.max(bottom, e.getBoundingClientRect().bottom);
        }
        cell.style.height = `${Math.ceil(bottom - top) + room}px`;
        cell.querySelector(`[data-shot] :is(${focusable})`)?.setAttribute("data-sheet-target", "");
      }
      const faces = [...document.fonts];
      const missing = ["Instrument Sans", "Fraunces"].filter(
        (family) => !faces.some((f) => f.family.replaceAll('"', "") === family),
      );
      const bad = faces
        .filter((f) => f.status === "loading" || f.status === "error")
        .map((f) => `${f.family} ${f.style} (${f.status})`);
      const early = faces
        .filter((f) => f.display !== "swap")
        .map((f) => `${f.family} ${f.style} (font-display: ${f.display})`);
      return [...late, ...missing.map((family) => `${family} (not declared)`), ...bad, ...early];
    },
    { limit: HYDRATE_LIMIT, room: ROOM, focusable: FOCUSABLE, quiet: FRAME_QUIET },
  );
  if (problems.length > 0) throw new Error(`not ready: ${sheetKey(sheet)}: ${problems.join(", ")}`);
}

/** A sheet's pictures, one per pose; none of a side without the component. */
async function* capture(worker: Worker, side: Side, sheet: Sheet): AsyncGenerator<Picture> {
  const states = side.states.get(sheet.component) ?? [];
  if (states.length === 0) return;
  await open(worker, side, sheet, states);
  const { page, cdp } = worker;
  const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
  const find = async (selector: string) =>
    (await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector })).nodeIds;
  const targets = await find("[data-sheet-target]");
  const around = await find("[data-sheet-cell] :has([data-sheet-target])");
  const force = (nodeIds: number[], forcedPseudoClasses: string[]) =>
    Promise.all(
      nodeIds.map((nodeId) => cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses })),
    );
  for (const pose of POSES) {
    if (pose !== "rest" && targets.length === 0) return;
    // What contains the target is hovered, and has the focus within, too.
    await force(
      targets,
      { rest: [], hover: ["hover"], focus: ["focus", "focus-visible", "focus-within"] }[pose],
    );
    await force(around, { rest: [], hover: ["hover"], focus: ["focus-within"] }[pose]);
    // Animations are stopped first, at their end or, for one without an end,
    // before it began. A pose can ask for a face no layout needed before (a
    // bolder weight on hover): it is waited for as in `open`.
    const { cells, width, height, loading } = await page.evaluate(async (limit) => {
      for (const a of document.getAnimations()) {
        if (a.effect?.getComputedTiming().endTime === Number.POSITIVE_INFINITY) a.cancel();
        else a.finish();
      }
      const pending = () =>
        [...document.fonts]
          .filter((f) => f.status === "loading")
          .map((f) => `${f.family} ${f.style} ${f.weight}`);
      const end = performance.now() + limit;
      do {
        await new Promise((done) => requestAnimationFrame(done));
        await document.fonts.ready;
      } while (pending().length > 0 && performance.now() < end);
      const cells = [...document.querySelectorAll("[data-sheet-cell]")].map((cell) => {
        const at = cell.getBoundingClientRect();
        const box = (cell.querySelector("[data-shot]") as Element).getBoundingClientRect();
        return {
          top: Math.round(at.top + scrollY),
          height: Math.round(at.height),
          area: Math.max(1, box.width * box.height),
          live: cell.querySelector("[data-sheet-target]") !== null,
        };
      });
      const { scrollWidth: width, scrollHeight: height } = document.documentElement;
      return { cells, width, height, loading: pending() };
    }, HYDRATE_LIMIT);
    if (cells.length !== states.length) throw new Error(`${sheetKey(sheet)}: a state is missing`);
    if (loading.length > 0) {
      throw new Error(`not ready: ${sheetKey(sheet)}.${pose}: ${loading.join(", ")} (loading)`);
    }
    const strips: string[] = [];
    for (let y = 0; y < height; y += STRIP) {
      const { data } = await cdp.send("Page.captureScreenshot", {
        format: "png",
        optimizeForSpeed: true,
        captureBeyondViewport: true,
        clip: { x: 0, y, width, height: Math.min(STRIP, height - y), scale: 1 },
      });
      strips.push(data);
    }
    yield { pose, strips, cells: cells.map((c, i) => ({ ...c, state: states[i] as string })) };
  }
}

/** Names a picture's bytes and where its states are in it. */
const hashOf = (p: Picture): string => Bun.hash(JSON.stringify([p.strips, p.cells])).toString(36);

interface StateDifference {
  state: string;
  kind: Difference["kind"];
  /** PNGs, in base64. */
  images: { before?: string; after?: string; diff?: string };
}

/** The states two pictures of a sheet show differently, compared in the browser (a canvas). */
async function compare(
  reader: Page,
  before: Picture | undefined,
  after: Picture | undefined,
): Promise<StateDifference[]> {
  const used = (p: Picture | undefined) =>
    p === undefined ? null : { ...p, cells: p.cells.filter((c) => c.live || p.pose === "rest") };
  const read = await reader.evaluate(
    async ({ before, after, channel, strip }) => {
      const tools = globalThis as unknown as { markChanges: typeof markChanges };
      const draw = (w: number, h: number) => {
        const canvas = new OffscreenCanvas(w, h);
        const ctx = canvas.getContext("2d", {
          willReadFrequently: true,
        }) as OffscreenCanvasRenderingContext2D;
        return { canvas, ctx };
      };
      const encode = async (pixels: ImageData) => {
        const { canvas, ctx } = draw(pixels.width, pixels.height);
        ctx.putImageData(pixels, 0, 0);
        const bytes = new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer());
        let text = "";
        for (const byte of bytes) text += String.fromCharCode(byte);
        return btoa(text);
      };
      const load = async (picture: typeof before) => {
        const states = new Map<string, { pixels: () => ImageData; area: number }>();
        if (picture === null) return states;
        const images = await Promise.all(
          picture.strips.map(async (data) =>
            createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()),
          ),
        );
        const width = images[0]?.width ?? 1;
        for (const { state, top, height, area } of picture.cells) {
          const pixels = () => {
            const { ctx } = draw(width, height);
            for (const [i, image] of images.entries()) ctx.drawImage(image, 0, i * strip - top);
            return ctx.getImageData(0, 0, width, height);
          };
          states.set(state, { pixels, area });
        }
        return states;
      };
      const [was, is] = [await load(before), await load(after)];
      const out = [];
      for (const state of new Set([...was.keys(), ...is.keys()])) {
        const b = was.get(state)?.pixels();
        const now = is.get(state);
        const a = now?.pixels();
        const base = { state, changed: 0, area: now?.area ?? 1, resized: false };
        if (a === undefined || b === undefined) {
          const images = {
            ...(b === undefined ? {} : { before: await encode(b) }),
            ...(a === undefined ? {} : { after: await encode(a) }),
          };
          out.push({ ...base, kind: a === undefined ? "gone" : "new", images } as const);
          continue;
        }
        if (a.width !== b.width || a.height !== b.height) {
          const images = { before: await encode(b), after: await encode(a) };
          out.push({ ...base, kind: "changed", resized: true, images } as const);
          continue;
        }
        // Most states are the same exactly: whole pixels tell, fast.
        const words = new Uint32Array(b.data.buffer);
        if (new Uint32Array(a.data.buffer).every((pixel, i) => pixel === words[i])) continue;
        const marked = new ImageData(a.width, a.height);
        const changed = tools.markChanges(a.data, b.data, channel, marked.data);
        if (changed === 0) continue;
        const images = {
          before: await encode(b),
          after: await encode(a),
          diff: await encode(marked),
        };
        out.push({ ...base, kind: "changed", changed, images } as const);
      }
      return out;
    },
    { before: used(before), after: used(after), channel: THRESHOLD.channel, strip: STRIP },
  );
  return read.filter((d) => d.kind !== "changed" || d.resized || overThreshold(d.changed, d.area));
}

/** Runs `each` on every item, one browser per CPU. */
async function inBrowsers<T>(
  items: readonly T[],
  each: (worker: Worker, item: T) => Promise<void>,
) {
  const queue = items.values();
  const browsers: Browser[] = [];
  try {
    await Promise.all(
      Array.from({ length: Math.min(WORKERS, items.length) }, async () => {
        const browser = await launch();
        browsers.push(browser);
        const worker = await startWorker(browser);
        for (let next = queue.next(); !next.done; next = queue.next()) {
          await each(worker, next.value);
        }
      }),
    );
  } finally {
    await Promise.all(browsers.map((browser) => browser.close()));
  }
}

/** The hash of every picture of these sheets. */
async function hashes(side: Side, sheets: readonly Sheet[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await inBrowsers(sheets, async (worker, sheet) => {
    for await (const picture of capture(worker, side, sheet)) {
      out[pictureKey(sheet, picture.pose)] = hashOf(picture);
    }
  });
  return out;
}

const sheetsIn = (side: Side, every = false): Sheet[] =>
  sheetsOf([...side.states.keys()], side.themes, side.languages, every);

/**
 * `--languages`: every component in every language. Fails when one not in
 * `LANGUAGE_DEPENDENT` differs from English; reports, without failing, one
 * listed that never does (#526), as a warning annotation on GitHub Actions.
 */
async function checkLanguages(side: Side): Promise<number> {
  // Every component, so the run also sees the listed ones that never change (#526).
  const sheets = sheetsIn(side, true);
  const taken = await hashes(side, sheets);
  const { free, dependent } = languageFindings(sheets, taken);
  const freeSheets = sheets.filter((s) => !LANGUAGE_DEPENDENT.has(s.component)).length;
  if (dependent.length === 0) {
    console.log("ui screenshots: every component in LANGUAGE_DEPENDENT differs between languages");
  } else {
    // Reported, not failed: a wrong entry only costs each PR's run its time.
    // On GitHub Actions also an annotation, so the green run shows it.
    const line = `the page's language does not change ${dependent.join(", ")}: move them to LANGUAGE_FREE, or note in sheets.ts why they stay (#526)`;
    console.log(`ui screenshots: ${line}`);
    if (process.env.GITHUB_ACTIONS === "true")
      console.log(`::warning title=ui screenshots::${line}`);
  }
  if (free.length === 0) {
    console.log(
      `ui screenshots: the ${freeSheets} sheets of LANGUAGE_FREE are the same in every language`,
    );
    return 0;
  }
  console.error(
    `ui screenshots: the page's language changes ${free.join(", ")}: list them in LANGUAGE_DEPENDENT, not LANGUAGE_FREE (apps/web/scripts/sheets.ts)`,
  );
  return 1;
}

interface Options {
  base: string | undefined;
  hashes: string | undefined;
  allow: boolean;
}

async function check(head: Side, options: Options, temp: string): Promise<number> {
  const base = options.base ?? (await run(["git", "merge-base", "origin/develop", "HEAD"])).trim();
  const touched = touchedComponents(await changedFiles(base));
  const all = sheetsIn(head);
  let sheets = all;
  let known = 0;
  if (options.hashes !== undefined && existsSync(options.hashes)) {
    const was: Record<string, string> = await Bun.file(options.hashes).json();
    const is = await hashes(head, all);
    const differ = new Set(
      [...Object.keys(was), ...Object.keys(is)].filter((key) => was[key] !== is[key]),
    );
    known = Object.keys(is).length;
    if (differ.size === 0) {
      console.log(`ui screenshots: ${known} pictures, all as in the base`);
      return 0;
    }
    sheets = all.filter((s) => POSES.some((pose) => differ.has(pictureKey(s, pose))));
  }
  const dir = join(temp, "base");
  await checkout(base, dir);
  const before = await serve(dir);
  try {
    // A component only the base has.
    const gone = sheetsIn(before).filter((s) => !head.states.has(s.component));
    const differences: Difference[] = [];
    await inBrowsers([...sheets, ...gone], async (worker, sheet) => {
      const was = new Map<Pose, Picture>();
      for await (const picture of capture(worker, before, sheet)) was.set(picture.pose, picture);
      const is = new Map<Pose, Picture>();
      for await (const picture of capture(worker, head, sheet)) is.set(picture.pose, picture);
      for (const pose of POSES) {
        const [a, b] = [was.get(pose), is.get(pose)];
        if (a === undefined && b === undefined) continue;
        if (a !== undefined && b !== undefined && hashOf(a) === hashOf(b)) continue;
        for (const d of await compare(worker.reader, a, b)) {
          differences.push({ component: sheet.component, kind: d.kind });
          const name = `${d.state}.${sheet.theme}.${sheet.lang}.${sheet.width}.${pose}`;
          for (const [which, png] of Object.entries(d.images)) {
            const path = join(OUT, sheet.component, `${name}.${which}.png`);
            mkdirSync(dirname(path), { recursive: true });
            writeFileSync(path, Buffer.from(png, "base64"));
          }
        }
      }
    });
    if (differences.length === 0) {
      console.log(`ui screenshots: ${sheets.length} sheets compared, no state differs`);
      return 0;
    }
    const { surprises, lines } = judge(differences, touched);
    const failed = surprises.length > 0 && !options.allow;
    console[failed ? "error" : "log"](
      [
        `ui screenshots: ${differences.length} states differ (pictures in ${relative(ROOT, OUT)})`,
        ...lines,
        ...(surprises.length === 0
          ? []
          : [
              options.allow
                ? "Allowed (--allow-surprises)."
                : `Not expected: ${surprises.join(", ")}. Fix it, or, when it is meant, the owner allows it (--allow-surprises).`,
            ]),
      ].join("\n"),
    );
    return failed ? 1 : 0;
  } finally {
    await before.stop();
  }
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      base: { type: "string" },
      hashes: { type: "string" },
      write: { type: "string" },
      languages: { type: "boolean", default: false },
      "allow-surprises": { type: "boolean", default: false },
    },
  });
  rmSync(OUT, { recursive: true, force: true });
  const temp = mkdtempSync(join(tmpdir(), "ui-screens-"));
  const head = await serve(ROOT);
  const began = performance.now();
  try {
    if (values.languages) return await checkLanguages(head);
    if (values.write !== undefined) {
      const taken = await hashes(head, sheetsIn(head));
      await Bun.write(values.write, JSON.stringify(taken));
      console.log(`ui screenshots: ${Object.keys(taken).length} pictures taken`);
      return 0;
    }
    return await check(
      head,
      { base: values.base, hashes: values.hashes, allow: values["allow-surprises"] },
      temp,
    );
  } finally {
    console.log(`(${((performance.now() - began) / 1000).toFixed(1)} s, ${WORKERS} browsers)`);
    await head.stop();
    rmSync(temp, { recursive: true, force: true });
  }
}

process.exit(await main());
