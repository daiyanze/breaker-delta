/**
 * Criterion: the assets are complete (screenshots), drafted from the local
 * site.
 *
 * The gallery is every PNG under `docs/launch/`. There must be at least two,
 * each 1270x760 (Product Hunt's recommended gallery size, decoded from the
 * PNG itself), and each must show the real site: somewhere in a fresh
 * full-page render of this checkout's local site over the fixtures
 * (`READ_SOURCE=fixtures`, so no fetched article text), in headless Chromium
 * at a 1270x760 viewport, light or dark, of the front page or a page it
 * links to (any fixture set), once its one-off animations have finished.
 *
 * Matching: the scroll offset is the one where most pixel rows of the
 * picture equal rows of the render. At that offset (or at the top of the
 * render, for a sticky header) the picture is cut into 10x10 tiles; at
 * least 70% of the tiles that are not one flat colour must equal the render
 * (under 1% of their pixels off by more than 16 in a channel). Looping
 * animations (the masthead, the echo stacks) and a capture taken before a
 * chart finished drawing may differ in some tiles; a
 * mock-up, a frame around the page, an edited picture or an old build does
 * not match.
 * Each gallery picture and the render it matched go to $ONUS_PICTURES.
 */
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
import { launchFiles, pngSize, ROOT, startSite } from "./launch.mjs";

const W = 1270;
const H = 760;
const MAX_PATHS = 40;
const NEED = 0.7;

const pngs = launchFiles(/\.png$/i);
const problems = [];
const gallery = [];
for (const file of pngs) {
  const buffer = readFileSync(join(ROOT, file));
  const size = pngSize(buffer);
  if (!size) problems.push(`${file} is not a PNG`);
  else if (size.width !== W || size.height !== H)
    problems.push(`${file} is ${size.width}x${size.height}, not ${W}x${H}`);
  else gallery.push({ file, buffer });
}
if (pngs.length < 2)
  problems.unshift(`docs/launch/ holds ${pngs.length} PNG screenshot(s), wants at least 2`);
if (problems.length > 0) {
  console.log(`FAIL: ${problems.join("; ")}`);
  process.exit(1);
}

/** In the tool page: decode a PNG (base64) and keep it under `name`. */
async function load([name, b64]) {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  const hashes = new Uint32Array(height);
  const blank = new Uint8Array(height);
  for (let y = 0; y < height; y++) {
    let h = 0x811c9dc5;
    let one = 1;
    const o = y * width * 4;
    for (let x = 0; x < width * 4; x += 4) {
      for (let c = 0; c < 3; c++) {
        const v = data[o + x + c];
        if (v !== data[o + c]) one = 0;
        h = Math.imul(h ^ v, 0x01000193) >>> 0;
      }
    }
    hashes[y] = h;
    blank[y] = one;
  }
  globalThis.images ??= {};
  globalThis.images[name] = { data, width, height, hashes, blank };
  return { width, height, content: height - blank.reduce((a, b) => a + b, 0) };
}

/** In the tool page: how well picture `a` is found inside render `b`. */
function compare([a, b]) {
  const img = globalThis.images[a];
  const page = globalThis.images[b];
  const where = new Map();
  page.hashes.forEach((h, y) => {
    if (page.blank[y]) return;
    if (!where.has(h)) where.set(h, []);
    where.get(h).push(y);
  });
  const votes = new Map();
  img.hashes.forEach((h, y) => {
    if (img.blank[y]) return;
    for (const py of where.get(h) ?? []) {
      const off = py - y;
      if (off >= 0 && off + img.height <= page.height) votes.set(off, (votes.get(off) ?? 0) + 1);
    }
  });
  let offset = 0;
  let most = -1;
  for (const [off, n] of votes) if (n > most) [offset, most] = [off, n];
  if (offset + img.height > page.height || img.width !== page.width)
    return { offset, share: 0, tiles: 0 };
  const T = 10;
  const tw = Math.ceil(img.width / T);
  const th = Math.ceil(img.height / T);
  const tileOk = (tx, ty, off) => {
    let bad = 0;
    let n = 0;
    for (let y = ty * th; y < Math.min(img.height, (ty + 1) * th); y++) {
      for (let x = tx * tw; x < Math.min(img.width, (tx + 1) * tw); x++) {
        const i = (y * img.width + x) * 4;
        const j = ((y + off) * page.width + x) * 4;
        n += 1;
        for (let c = 0; c < 3; c++) {
          if (Math.abs(img.data[i + c] - page.data[j + c]) > 16) {
            bad += 1;
            break;
          }
        }
      }
    }
    return bad <= n * 0.01;
  };
  const tileFlat = (tx, ty) => {
    const i0 = (ty * th * img.width + tx * tw) * 4;
    for (let y = ty * th; y < Math.min(img.height, (ty + 1) * th); y++) {
      for (let x = tx * tw; x < Math.min(img.width, (tx + 1) * tw); x++) {
        const i = (y * img.width + x) * 4;
        for (let c = 0; c < 3; c++) if (img.data[i + c] !== img.data[i0 + c]) return false;
      }
    }
    return true;
  };
  let tiles = 0;
  let good = 0;
  for (let ty = 0; ty < T; ty++) {
    for (let tx = 0; tx < T; tx++) {
      if (tileFlat(tx, ty)) continue;
      tiles += 1;
      if (tileOk(tx, ty, offset) || tileOk(tx, ty, 0)) good += 1;
    }
  }
  return { offset, share: tiles ? good / tiles : 0, tiles };
}

/** In a site page: show every part once, then wait for one-off animations to end. */
async function settle() {
  await document.fonts.ready;
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight / 2) {
    scrollTo(0, y);
    await frames();
  }
  scrollTo(0, 0);
  const once = document
    .getAnimations()
    .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity));
  await Promise.race([
    Promise.all(once.map((a) => a.finished.catch(() => {}))),
    new Promise((r) => setTimeout(r, 5000)),
  ]);
  await frames();
}

let site;
let browser;
try {
  const require = createRequire(join(ROOT, "apps/web/package.json"));
  const { chromium } = require("playwright-core");
  site = await startSite();
  browser = await chromium.launch();
} catch (error) {
  site?.stop();
  console.log(`SETUP ERROR: ${error.message}`);
  process.exit(2);
}

const pictures = process.env.ONUS_PICTURES || null;
if (pictures) mkdirSync(pictures, { recursive: true });

const results = new Map();
let renders = 0;
try {
  const tool = await browser.newPage();
  for (const [k, g] of gallery.entries()) {
    g.name = `g${k}`;
    const info = await tool.evaluate(load, [g.name, g.buffer.toString("base64")]);
    if (info.content < 100) problems.push(`${g.file} is almost blank`);
  }
  const sets = [site.base, ...site.sets.filter((s) => s !== site.base)];
  outer: for (const set of sets) {
    const q = set === site.base ? "" : `?set=${set}`;
    const crawl = await browser.newPage();
    await crawl.goto(`${site.url}/${q}`, { waitUntil: "networkidle" });
    const links = await crawl.evaluate(() =>
      [...document.querySelectorAll("a[href]")]
        .map((a) => new URL(a.getAttribute("href"), location.href))
        .filter((u) => u.origin === location.origin)
        .map((u) => u.pathname),
    );
    await crawl.close();
    const paths = [...new Set(["/", ...links])].slice(0, MAX_PATHS);
    for (const scheme of ["light", "dark"]) {
      for (const path of paths) {
        if (gallery.every((g) => results.has(g.file))) break outer;
        const context = await browser.newContext({
          viewport: { width: W, height: H },
          deviceScaleFactor: 1,
          colorScheme: scheme,
          locale: "en-US",
        });
        const page = await context.newPage();
        const response = await page.goto(`${site.url}${path}${q}`, { waitUntil: "networkidle" });
        if ((response?.status() ?? 0) !== 200) {
          await context.close();
          continue;
        }
        await page.evaluate(settle);
        const shot = await page.screenshot({ fullPage: true });
        renders += 1;
        await tool.evaluate(load, ["render", shot.toString("base64")]);
        for (const g of gallery) {
          if (results.has(g.file)) continue;
          const m = await tool.evaluate(compare, [g.name, "render"]);
          const found = { path: path + q, scheme, ...m };
          if (m.share >= NEED) {
            results.set(g.file, found);
            if (pictures) {
              const name = basename(g.file, ".png");
              copyFileSync(join(ROOT, g.file), join(pictures, `gallery-${name}.png`));
              await page.screenshot({
                path: join(pictures, `gallery-${name}.render.png`),
                fullPage: true,
                clip: { x: 0, y: m.offset, width: W, height: H },
              });
            }
          } else if (!g.best || m.share > g.best.share) g.best = found;
        }
        await context.close();
      }
    }
  }
  await tool.close();
} catch (error) {
  problems.push(error.message);
}
await browser.close().catch(() => {});
site.stop();

const pct = (x) => `${Math.round(x * 100)}%`;
for (const g of gallery) {
  if (results.has(g.file)) continue;
  const b = g.best;
  problems.push(
    `${g.file} is not found in any of ${renders} fresh renders of the local site (closest: ${b ? `${pct(b.share)} of tiles on ${b.path}, ${b.scheme}` : "none"}; wants ${pct(NEED)})`,
  );
}
if (problems.length > 0) {
  console.log(`FAIL: ${problems.join("; ")}`);
  process.exit(1);
}
const shown = [...results].map(
  ([f, r]) => `${basename(f)} = ${r.path} ${r.scheme} at y=${r.offset} (${pct(r.share)} of tiles)`,
);
console.log(
  `PASS: ${gallery.length} gallery PNGs, each ${W}x${H}, each found in a fresh render of the local fixture site: ${shown.join("; ")}`,
);
process.exit(0);
