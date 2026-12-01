/**
 * The screenshot check (#258, ADR 0020 section 12): every state on
 * `/_catalog`, in each theme, language and width, at rest, under the
 * pointer and with the focus, compared with the committed baselines.
 *
 *   bun run ui:screens     compare; exit 1 and name the components that changed
 *   bun run ui:baseline    write the baselines from this run
 *   --all-languages        compare every component in every language, not only
 *                          those in `LANGUAGE_DEPENDENT` (nightly in CI; only
 *                          on Linux: macOS picks CJK fonts by page language)
 *   --shard=2/4            take one part of the shots (CI)
 *   --fetch                the checkout left the baselines out (CI: a partial
 *                          clone, sparse): fetch the ones this run needs
 *
 * It starts the local site in process (no Cloudflare tooling) and drives
 * headless Chromium with Playwright's library on Bun. The browser is not
 * part of `bun install`: `bun run ui:browser` downloads it once. Baselines
 * are per OS (`screenshots/<platform>`), since text renders differently on
 * each; the CI job `screenshots` runs on Linux, so `screenshots/linux` is
 * the one committed. The pixels are cut out and compared in the browser (a
 * canvas), so no image library is needed. Several browsers work through the
 * states at once, one per CPU.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, relative } from "node:path";
import { parseArgs } from "node:util";
import { CATALOG, THEMES } from "@bd/ui/catalog";
import {
  type Browser,
  type BrowserContext,
  type CDPSession,
  chromium,
  type Page,
} from "playwright-core";
import { catalogHref, LANGUAGES } from "../src/local/catalog.tsx";
import { startSite } from "../src/local/index.ts";
import {
  BASE_LANGUAGE,
  type Box,
  baselinePath,
  componentOf,
  fails,
  gonePaths,
  hasBaseline,
  inkBox,
  keyOf,
  markChanges,
  type Outcome,
  overThreshold,
  type Pose,
  paintedBox,
  parseShard,
  report,
  type Shard,
  type Shot,
  type Subject,
  shardOf,
  shotPath,
  subjectKey,
  subjects,
  THRESHOLD,
  WIDTHS,
  type Width,
} from "./shots.ts";

const ROOT = join(import.meta.dir, "../../..");
const BASELINES = join(import.meta.dir, "..", "screenshots", process.platform);
const OUT = join(ROOT, ".ui-screens");
// The first in document order is hovered and focused. `summary` is a
// `<details>` button (LanguageMenu): without it the first match of a closed
// menu is a hidden link, which can never be hovered.
const FOCUSABLE = "a[href], button, input, select, textarea, summary, [tabindex]";

/** How many browsers work at once: one per CPU, up to 8 (each also keeps the site busy). */
const WORKERS = Math.min(8, availableParallelism());
/** How long an island may take to hydrate, in milliseconds. */
const HYDRATE_LIMIT = 10_000;

/** Contexts whose browser cache holds the fonts already. */
const warm = new WeakSet<BrowserContext>();

/**
 * Load a page, after loading every font once (`font-display: optional`: a
 * font not in the cache is not waited for), then wait for what the shot
 * depends on: images, fonts and islands. Each is waited for by name:
 * `networkidle` would add half a second of silence to every page.
 */
async function open(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: "load" });
  if (!warm.has(page.context())) {
    await page.evaluate(() => Promise.all([...document.fonts].map((face) => face.load())));
    await page.reload({ waitUntil: "load" });
    warm.add(page.context());
  }
  // Both families must be declared (`fonts.check` alone is true for a family
  // no `@font-face` declares), and no face the page asked for may still be
  // loading or have failed. A face the page does not use stays unloaded.
  const problems = await page.evaluate(async (limit) => {
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    const end = performance.now() + limit;
    // Preact keeps its tree on the element it hydrates, as `__k` (its
    // build's name for `_children`). Were that renamed, every island would
    // time out here, and say so.
    const cold = () => [...document.querySelectorAll("bd-island")].filter((e) => !("__k" in e));
    while (cold().length > 0 && performance.now() < end) {
      await new Promise((done) => setTimeout(done, 2));
    }
    const late = cold().map((e) => `island ${e.getAttribute("name")} (not hydrated)`);
    // An island's effects run after a frame, and may render again in the
    // next. A page without one is what the server sent.
    if (document.querySelector("bd-island") !== null) {
      await frame();
      await frame();
      await new Promise((done) => setTimeout(done, 0));
      await frame();
    }
    // No caret in a shot. Not an element, so the page's own rules see nothing new.
    const still = new CSSStyleSheet();
    still.replaceSync("* { caret-color: transparent !important; }");
    document.adoptedStyleSheets.push(still);
    // An image an island put on the page. `decode` fails for a broken one,
    // which then is what the page shows.
    await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
    await document.fonts.ready;
    const faces = [...document.fonts];
    const missing = ["Instrument Sans", "Fraunces"].filter(
      (family) => !faces.some((f) => f.family.replaceAll('"', "") === family),
    );
    const bad = faces
      .filter((f) => f.status === "loading" || f.status === "error")
      .map((f) => `${f.family} ${f.style} (${f.status})`);
    return [...late, ...missing.map((family) => `${family} (not declared)`), ...bad];
  }, HYDRATE_LIMIT);
  if (problems.length > 0) throw new Error(`not ready: ${url}: ${problems.join(", ")}`);
}

/**
 * Every pose of one subject: a screenshot of the whole page, and the boxes
 * of the state and its drawn descendants. The state is loaded on a page of
 * its own (`&shot=`), so its shot does not depend on what else the catalog
 * holds.
 */
async function* poses(page: Page, cdp: CDPSession, site: string, s: Subject) {
  await open(page, `${site}${catalogHref(s.theme, s.lang, `${s.component}/${s.state}`)}`);
  const element = page.locator("[data-shot]");
  const target = element.locator(FOCUSABLE).first();
  const all: Pose[] = (await target.count()) > 0 ? ["rest", "hover", "focus"] : ["rest"];
  for (const pose of all) {
    await page.mouse.move(0, 0);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    if (pose === "hover") {
      // The middle of its first box, as `hover()` does, without the frames
      // that waits for a moving element to stop: nothing here moves.
      const at = await target.evaluate((e) => {
        e.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        const r = [...e.getClientRects()].find((r) => r.width > 0 && r.height > 0);
        return r === undefined ? null : { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      });
      if (at === null) throw new Error(`nothing to hover: ${s.component}/${s.state}`);
      await page.mouse.move(at.x, at.y);
      if (!(await target.evaluate((e) => e.matches(":hover")))) {
        throw new Error(`not hovered (covered?): ${s.component}/${s.state}`);
      }
    }
    if (pose === "focus") await target.focus();
    // The clip: the wrapper's box, every drawn descendant's box (an open
    // menu's list is positioned outside the wrapper), and every pixel of
    // the page that differs from its background (`inkBox`: focus rings,
    // shadows, pseudo-elements). What is not drawn (a closed
    // `<details>`'s content keeps a box, but `checkVisibility` is false)
    // counts as no area. Animations are stopped first, at their end or, for
    // one without an end, before it began.
    const { boxes, size } = await element.evaluate((root) => {
      for (const a of document.getAnimations()) {
        if (a.effect?.getComputedTiming().endTime === Number.POSITIVE_INFINITY) a.cancel();
        else a.finish();
      }
      const boxes = [root, ...root.querySelectorAll("*")].map((e) => {
        const r = e.getBoundingClientRect();
        const drawn = e === root || e.checkVisibility({ visibilityProperty: true });
        return {
          x: r.x + scrollX,
          y: r.y + scrollY,
          width: drawn ? r.width : 0,
          height: drawn ? r.height : 0,
        };
      });
      const { scrollWidth, scrollHeight } = document.documentElement;
      return { boxes, size: { width: scrollWidth, height: scrollHeight } };
    });
    // Chromium's own command: Playwright's screenshot has no `optimizeForSpeed`.
    const { data: whole } = await cdp.send("Page.captureScreenshot", {
      format: "png",
      optimizeForSpeed: true,
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, ...size, scale: 1 },
    });
    yield { pose, boxes, whole };
  }
}

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

/** What `readShot` finds in one page screenshot. */
interface Read {
  /** The shot, cut out of the page: only when it is asked for or it changed. */
  png: string | null;
  changed: number;
  total: number;
  /** The two sizes, when they differ. */
  sizes: string | null;
  /** An image marking the changed pixels. */
  diff: string | null;
}

/**
 * A page screenshot read in the browser, where the PNGs are decoded (a
 * canvas): the shot is the page's painted box (`inkBox`, `paintedBox`),
 * compared pixel by pixel with the baseline (`markChanges`). Those are the
 * tested ones from `shots.ts`, which `comparePage` puts in the page.
 */
async function readShot(
  page: Page,
  whole: string,
  boxes: readonly Box[],
  expected: Uint8Array | null,
): Promise<Read> {
  return page.evaluate(
    async ({ whole, boxes, expected, channel }) => {
      const tools = globalThis as unknown as {
        markChanges: typeof markChanges;
        inkBox: typeof inkBox;
        paintedBox: typeof paintedBox;
      };
      const canvasOf = (w: number, h: number) => {
        const canvas = new OffscreenCanvas(w, h);
        const ctx = canvas.getContext("2d", {
          willReadFrequently: true,
        }) as OffscreenCanvasRenderingContext2D;
        return { canvas, ctx };
      };
      const decode = async (data: string) => {
        const blob = await (await fetch(`data:image/png;base64,${data}`)).blob();
        const image = await createImageBitmap(blob);
        const { ctx } = canvasOf(image.width, image.height);
        ctx.drawImage(image, 0, 0);
        return { w: image.width, h: image.height, ctx };
      };
      const encode = async (pixels: ImageData) => {
        const { canvas, ctx } = canvasOf(pixels.width, pixels.height);
        ctx.putImageData(pixels, 0, 0);
        const bytes = new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer());
        let text = "";
        for (const byte of bytes) text += String.fromCharCode(byte);
        return btoa(text);
      };
      const full = await decode(whole);
      const pixels = full.ctx.getImageData(0, 0, full.w, full.h).data;
      const ink = tools.inkBox(pixels, full.w, full.h, channel);
      const box = tools.paintedBox(ink === null ? boxes : [...boxes, ink]);
      // A box can reach off the page; a shot cannot.
      const x = Math.max(0, box.x);
      const y = Math.max(0, box.y);
      const w = Math.min(full.w, box.x + box.width) - x;
      const h = Math.min(full.h, box.y + box.height) - y;
      const shot = full.ctx.getImageData(x, y, w, h);
      if (expected === null) {
        return { png: await encode(shot), changed: 0, total: w * h, sizes: null, diff: null };
      }
      const was = await decode(expected);
      if (was.w !== w || was.h !== h) {
        const sizes = `${w}x${h}, was ${was.w}x${was.h}`;
        return { png: await encode(shot), changed: 0, total: w * h, sizes, diff: null };
      }
      const before = was.ctx.getImageData(0, 0, w, h).data;
      // Nearly every shot is its baseline exactly: whole pixels tell, fast.
      const now32 = new Uint32Array(shot.data.buffer);
      const was32 = new Uint32Array(before.buffer);
      if (now32.every((pixel, i) => pixel === was32[i])) {
        return { png: null, changed: 0, total: w * h, sizes: null, diff: null };
      }
      const marked = new ImageData(w, h);
      const changed = tools.markChanges(shot.data, before, channel, marked.data);
      if (changed === 0) return { png: null, changed, total: w * h, sizes: null, diff: null };
      return {
        png: await encode(shot),
        changed,
        total: w * h,
        sizes: null,
        diff: await encode(marked),
      };
    },
    {
      whole,
      boxes: [...boxes],
      expected: expected === null ? null : b64(expected),
      channel: THRESHOLD.channel,
    },
  );
}

/** A blank page holding what `readShot` uses from `shots.ts`. */
async function comparePage(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  const tools = { markChanges, inkBox, paintedBox };
  await page.addScriptTag({
    content: Object.entries(tools)
      .map(([name, tool]) => `globalThis.${name} = ${tool.toString()};`)
      .join("\n"),
  });
  return page;
}

/** Every `.png` under the baseline folder, relative to it. */
function storedShots(): string[] {
  if (!existsSync(BASELINES)) return [];
  return [...new Bun.Glob("**/*.png").scanSync({ cwd: BASELINES })]
    .map((p) => p.replaceAll("\\", "/"))
    .sort();
}

/** Runs git in the repository, with `input` on stdin; throws with what it printed. */
async function git(args: string[], input = ""): Promise<string> {
  const run = Bun.spawn(["git", ...args], {
    cwd: ROOT,
    stdin: new Blob([input]),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([
    new Response(run.stdout).text(),
    new Response(run.stderr).text(),
    run.exited,
  ]);
  if (code !== 0) throw new Error(`git ${args.join(" ")}: ${err}`);
  return out;
}

/**
 * The baselines git tracks, written to the folder for the subjects given.
 * Fetched in one request: left to itself, git would ask the server for the
 * missing files one by one. Returns every tracked path, fetched or not.
 */
async function fetchBaselines(wanted: readonly Subject[]): Promise<string[]> {
  const folder = `${relative(ROOT, BASELINES)}/`;
  const tracked = (await git(["ls-files", "--stage", "-z", "--", folder]))
    .split("\0")
    .filter((line) => line !== "")
    .map((line) => {
      const [info = "", file = ""] = line.split("\t");
      return { oid: info.split(" ")[1] ?? "", file, path: file.slice(folder.length) };
    });
  const keys = new Set(wanted.map((s) => subjectKey(s)));
  const mine = tracked.filter(({ path }) => keys.has(keyOf(path)));
  if (mine.length > 0) {
    // What git itself runs to fill in a partial clone.
    await git(
      [
        ...["-c", "fetch.negotiationAlgorithm=noop", "fetch", "origin", "--no-tags"],
        ...["--no-write-fetch-head", "--recurse-submodules=no", "--filter=blob:none", "--stdin"],
      ],
      [...new Set(mine.map(({ oid }) => oid))].join("\n"),
    );
    await git(
      ["checkout-index", "--force", "--ignore-skip-worktree-bits", "-z", "--stdin"],
      mine.map(({ file }) => `${file}\0`).join(""),
    );
  }
  return tracked.map(({ path }) => path);
}

function write(path: string, bytes: Uint8Array): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
}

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

/**
 * One browser working through `queue` until it is empty, handing every shot
 * to `done`. Pages are kept: one per width, and one to read shots in.
 */
async function work(
  browser: Browser,
  site: string,
  queue: Iterator<Subject>,
  baseline: (shot: Shot) => Uint8Array | null,
  done: (path: string, read: Read, expected: Uint8Array | null) => void,
): Promise<void> {
  const context = await browser.newContext({ deviceScaleFactor: 1, reducedMotion: "reduce" });
  const reader = await comparePage(context);
  const pages = new Map<Width, { page: Page; cdp: CDPSession }>();
  for (let next = queue.next(); !next.done; next = queue.next()) {
    const subject = next.value;
    let at = pages.get(subject.width);
    if (at === undefined) {
      const page = await context.newPage();
      await page.setViewportSize({ width: WIDTHS[subject.width], height: 1200 });
      at = { page, cdp: await context.newCDPSession(page) };
      pages.set(subject.width, at);
    }
    // A shot is read while the next is taken.
    const reads: Promise<void>[] = [];
    for await (const { pose, boxes, whole } of poses(at.page, at.cdp, site, subject)) {
      const shot: Shot = { ...subject, pose };
      const expected = baseline(shot);
      reads.push(
        readShot(reader, whole, boxes, expected).then((read) =>
          done(shotPath(shot), read, expected),
        ),
      );
    }
    await Promise.all(reads);
  }
}

interface Options {
  update: boolean;
  allLanguages: boolean;
  shard: Shard;
  fetch: boolean;
}

async function main({ update, allLanguages, shard, fetch }: Options): Promise<number> {
  const site = startSite({ port: 0, vars: {}, log: () => {} });
  const browsers: Browser[] = [];
  try {
    const every = subjects(CATALOG, THEMES, LANGUAGES);
    const all = allLanguages ? every : every.filter(hasBaseline);
    const mine = shardOf(all, shard);
    const queue = mine.values();
    // Browsers start while the baselines come.
    const started = Array.from({ length: WORKERS }, async () => {
      const browser = await launch();
      browsers.push(browser);
      return browser;
    });
    const [paths] = await Promise.all([
      fetch
        ? fetchBaselines(mine.map((s) => (hasBaseline(s) ? s : { ...s, lang: BASE_LANGUAGE })))
        : storedShots(),
      ...started,
    ]);
    const stored = new Set(paths);
    const ready = performance.now();
    const outcomes: Outcome[] = [];
    const fresh: { path: string; png: Uint8Array }[] = [];
    rmSync(OUT, { recursive: true, force: true });
    const baseline = (shot: Shot) => {
      const path = baselinePath(shot);
      if (update || !stored.has(path)) return null;
      return new Uint8Array(readFileSync(join(BASELINES, path)));
    };
    const done = (path: string, read: Read, expected: Uint8Array | null) => {
      const { png, changed, total, sizes, diff } = read;
      const ratio = sizes === null ? changed / total : 1;
      const moved = sizes !== null || overThreshold(changed, total);
      if (expected !== null && !moved) {
        outcomes.push({ path, kind: "same" });
        return;
      }
      if (png === null) throw new Error(`no image for ${path}`);
      const bytes = Buffer.from(png, "base64");
      if (update) {
        fresh.push({ path, png: bytes });
        return;
      }
      write(join(OUT, "actual", path), bytes);
      if (expected === null) {
        outcomes.push({ path, kind: "new" });
        return;
      }
      write(join(OUT, "expected", path), expected);
      if (diff !== null) write(join(OUT, "diff", path), Buffer.from(diff, "base64"));
      outcomes.push({ path, kind: "changed", ratio, ...(sizes === null ? {} : { sizes }) });
    };
    await Promise.all(browsers.map((b) => work(b, site.url, queue, baseline, done)));
    const seconds = (ms: number) => (ms / 1000).toFixed(1);
    console.log(
      `ui screenshots: ${WORKERS} browsers, ready in ${seconds(ready)} s, shots in ${seconds(performance.now() - ready)} s`,
    );
    const where = relative(ROOT, BASELINES);
    if (update) {
      rmSync(BASELINES, { recursive: true, force: true });
      for (const { path, png } of fresh) write(join(BASELINES, path), png);
      console.log(`ui screenshots: wrote ${fresh.length} baselines to ${where}`);
      return 0;
    }
    const taken = new Set(outcomes.map((o) => o.path));
    for (const path of gonePaths(stored, taken, all, shard)) outcomes.push({ path, kind: "gone" });
    outcomes.sort((a, b) => (a.path < b.path ? -1 : 1));
    if (stored.size === 0) {
      console.error(
        `ui screenshots: no baselines for ${process.platform} in ${where}. Run \`bun run ui:baseline\` to make them; only the CI job's (linux) are committed.`,
      );
    }
    const failed = outcomes.some(fails);
    console[failed ? "error" : "log"](report(outcomes, where, relative(ROOT, OUT)));
    const languages = outcomes.filter((o) => o.kind === "changed" && !stored.has(o.path));
    if (languages.length > 0) {
      const names = [...new Set(languages.map((o) => componentOf(o.path)))].sort().join(", ");
      console.error(
        `Compared with the English baseline: ${names}. If the English shots match, the page's language changes these: add them to LANGUAGE_DEPENDENT (apps/web/scripts/shots.ts).`,
      );
    }
    return failed ? 1 : 0;
  } finally {
    await Promise.all(browsers.map((browser) => browser.close()));
    await site.stop();
  }
}

const { values } = parseArgs({
  options: {
    update: { type: "boolean", default: false },
    "all-languages": { type: "boolean", default: false },
    shard: { type: "string", default: "1/1" },
    fetch: { type: "boolean", default: false },
  },
});
const options: Options = {
  update: values.update,
  allLanguages: values["all-languages"],
  shard: parseShard(values.shard),
  fetch: values.fetch,
};
if (options.update && (options.allLanguages || options.shard.count > 1 || options.fetch)) {
  throw new Error("--update writes every baseline: no --shard, --all-languages or --fetch");
}
process.exit(await main(options));
