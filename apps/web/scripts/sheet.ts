import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CATALOG, THEMES } from "@bd/ui/catalog";
import { type Browser, chromium } from "playwright-core";
import { catalogHref, LANGUAGES } from "../src/local/catalog.tsx";
import { startSite } from "../src/local/index.ts";
import { hasBaseline, inkBox, markChanges, overThreshold, paintedBox, shotPath, subjects, WIDTHS, type Subject } from "./shots.ts";
const BASE = join(import.meta.dir, "..", "screenshots", process.platform);
const PER = Number(process.env.PER ?? 12), W = Number(process.env.WORKERS ?? 4), STRICT = process.env.STRICT === "1";
const FOCUSABLE = "a[href], button, input, select, textarea, summary, [tabindex]";
const t0 = performance.now();
const site = startSite({ port: 0, vars: {}, log: () => {} });
const all = subjects(CATALOG, THEMES, LANGUAGES).filter(hasBaseline);
const groups = new Map<string, Subject[][]>();
for (const s of all) { const k = `${s.component}.${s.width}.${s.theme}.${s.lang}`; const g = groups.get(k) ?? [[]]; if ((g.at(-1) as Subject[]).length >= PER) g.push([]); (g.at(-1) as Subject[]).push(s); groups.set(k, g); }
const sheets = [...groups.values()].flat().sort((a, b) => b.length - a.length);
const T: Record<string, number> = {}; const add = (k: string, t: number) => { T[k] = Math.round((T[k] ?? 0) + performance.now() - t); };
const base = Bun.serve({ port: 0, fetch: (r) => { const p = join(BASE, decodeURIComponent(new URL(r.url).pathname)); return existsSync(p) ? new Response(Bun.file(p), { headers: { "access-control-allow-origin": "*" } }) : new Response(null, { status: 404, headers: { "access-control-allow-origin": "*" } }); } });
const res: Record<string, number> = {}; const bad: string[] = []; let n = 0, i = 0, pixels = 0;
const hashes: Record<string, string> = {};
async function worker() {
  const browser: Browser = await chromium.launch(); const ctx = await browser.newContext({ deviceScaleFactor: 1, reducedMotion: "reduce" });
  const reader = await ctx.newPage(); await reader.addScriptTag({ content: Object.entries({ markChanges, inkBox, paintedBox }).map(([k, f]) => `globalThis.${k}=${f}`).join(";") });
  const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page); await cdp.send("DOM.enable"); await cdp.send("CSS.enable"); let warm = false;
  for (let k = i++; k < sheets.length; k = i++) {
    const sheet = sheets[k] as Subject[]; const s0 = sheet[0] as Subject;
    let t = performance.now();
    await page.setViewportSize({ width: WIDTHS[s0.width], height: 1200 });
    // Build one document from the states' own pages.
    const docs = await Promise.all(sheet.map(async (s) => (await fetch(`${site.url}${catalogHref(s.theme, s.lang, `${s.component}/${s.state}`)}`)).text()));
    const first = docs[0] as string; const bodyOf = (d: string) => d.slice(d.indexOf("<body>") + 6, d.lastIndexOf("</body>"));
    const html = `${first.slice(0, first.indexOf("<body>") + 6)}${docs.map((d) => `<div data-cell style="display:flow-root;padding-top:48px">${bodyOf(d)}</div>`).join("")}</body></html>`;
    await page.route("**/__sheet", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: html }));
    const go = () => page.goto(`${site.url}/__sheet`, { waitUntil: "load" });
    await go(); if (!warm) { await page.evaluate(() => Promise.all([...document.fonts].map((f) => f.load()))); await go(); warm = true; }
    await page.unroute("**/__sheet"); add("open", t); t = performance.now();
    await page.evaluate(async () => {
      const f = () => new Promise((d) => requestAnimationFrame(d)); const end = performance.now() + 10000;
      while ([...document.querySelectorAll("bd-island")].some((e) => !("__k" in e)) && performance.now() < end) await new Promise((d) => setTimeout(d, 2));
      await f(); await f(); await new Promise((d) => setTimeout(d, 0)); await f();
      await Promise.all([...document.images].map((x) => x.decode().catch(() => {}))); await document.fonts.ready;
      const st = new CSSStyleSheet(); st.replaceSync("*{caret-color:transparent!important}"); document.adoptedStyleSheets.push(st);
      for (const c of document.querySelectorAll<HTMLElement>("[data-cell]")) { // whole-pixel cells with room for what paints outside
        let bottom = c.getBoundingClientRect().top + c.scrollHeight; for (const e of c.querySelectorAll("*")) if (e.checkVisibility({ visibilityProperty: true })) bottom = Math.max(bottom, e.getBoundingClientRect().bottom);
        c.style.height = `${Math.ceil(bottom - c.getBoundingClientRect().top) + 48}px`; c.style.boxSizing = "border-box"; }
    });
    const targets: boolean[] = await page.evaluate((q) => [...document.querySelectorAll("[data-cell]")].map((c) => { const t = c.querySelector(`[data-shot] :is(${q})`); t?.setAttribute("data-target", ""); return t !== null; }), FOCUSABLE);
    add("ready", t);
    const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
    const ids = async (q: string) => (await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: q })).nodeIds;
    const tgt = await ids("[data-target]"); const anc = await ids("[data-cell] :has([data-target])");
    for (const pose of ["rest", "hover", "focus"] as const) {
      if (pose !== "rest" && !targets.some(Boolean)) continue;
      t = performance.now();
      const force = (nodeIds: number[], c: string[]) => Promise.all(nodeIds.map((nodeId) => cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: c })));
      await force(tgt, pose === "hover" ? ["hover"] : pose === "focus" ? ["focus", "focus-visible", "focus-within"] : []);
      await force(anc, pose === "hover" ? ["hover"] : pose === "focus" ? ["focus-within"] : []);
      add("force", t); t = performance.now();
      const { cells, size } = await page.evaluate(() => { const y0 = scrollY;
        const cells = [...document.querySelectorAll("[data-cell]")].map((c) => { const r = c.getBoundingClientRect(); const root = c.querySelector("[data-shot]") as Element;
          return { top: r.top + y0, height: r.height, boxes: [root, ...root.querySelectorAll("*")].map((e) => { const b = e.getBoundingClientRect(); const d = e === root || e.checkVisibility({ visibilityProperty: true }); return { x: b.x, y: b.y + y0 - (r.top + y0), width: d ? b.width : 0, height: d ? b.height : 0 }; }) }; });
        return { cells, size: { width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight } }; });
      const { data } = await cdp.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true, captureBeyondViewport: true, clip: { x: 0, y: 0, ...size, scale: 1 } });
      hashes[`${s0.component}.${s0.width}.${s0.theme}.${s0.lang}.${k === -1 ? "" : sheet[0]!.state}.${pose}`] = Bun.hash(data).toString(36);
      pixels += size.width * size.height; add("shot", t); t = performance.now();
      if (process.env.HASH) { n += targets.filter((x) => pose === "rest" || x).length; continue; }
      const jobs = cells.map((c, j) => ({ ...c, path: shotPath({ ...(sheet[j] as Subject), pose }), skip: pose !== "rest" && !targets[j] }));
      const out: string[] = await reader.evaluate(async ({ data, jobs, base, channel }) => {
        const g = globalThis as any; const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
        return Promise.all(jobs.map(async (j) => { if (j.skip) return "skip";
          const h = Math.round(j.height); const c = new OffscreenCanvas(im.width, h); const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(im, 0, -Math.round(j.top));
          const full = x.getImageData(0, 0, im.width, h); const ink = g.inkBox(full.data, im.width, h, 8); const b = g.paintedBox(ink ? [...j.boxes, ink] : j.boxes);
          const X = Math.max(0, b.x), Y = Math.max(48, b.y), w = Math.min(im.width, b.x + b.width) - X, H = Math.min(h, b.y + b.height) - Y;
          const a = await fetch(base + j.path); if (!a.ok) return "new"; const e = await createImageBitmap(await a.blob());
          if (e.width !== w || e.height !== H) return `size ${w}x${H} was ${e.width}x${e.height}`;
          const c2 = new OffscreenCanvas(w, H); const x2 = c2.getContext("2d", { willReadFrequently: true })!; x2.drawImage(e, 0, 0);
          const A = x.getImageData(X, Y, w, H).data, E = x2.getImageData(0, 0, w, H).data; const p = new Uint32Array(A.buffer), q = new Uint32Array(E.buffer);
          if (p.every((v, k) => v === q[k])) return "identical"; const ch = g.markChanges(A, E, channel, {}); return ch / (w * H) > 0.0001 ? `changed ${ch}/${w * H}` : "within"; }));
      }, { data, jobs, base: base.url.href, channel: 8 });
      add("read", t);
      out.forEach((r, j) => { if (r === "skip") return; n++; const key = r.split(" ")[0] as string; res[key] = (res[key] ?? 0) + 1; if (key !== "identical" && key !== "within") bad.push(`${(jobs[j] as any).path} ${r}`); });
    }
  }
  await browser.close();
}
await Promise.all(Array.from({ length: W }, worker));
if (process.env.HASH) await Bun.write(process.env.HASH, JSON.stringify(hashes));
console.log({ PER, W, sheets: sheets.length, shots: n, wall: +((performance.now() - t0) / 1000).toFixed(1), gigapixels: +(pixels / 1e9).toFixed(2), res, T });
const by: Record<string, number> = {}; for (const b of bad) { const c = b.split("/")[0] as string; by[c] = (by[c] ?? 0) + 1; }
console.log(by); console.log(bad.filter((_, k) => k % Math.max(1, Math.floor(bad.length / 14)) === 0).join("\n"));
process.exit(0);
