/**
 * Check 1 (run by 1-text-contrast.mjs): "Text contrast is at least 4.5:1."
 *
 * Real surface: local mode (site.ts) in headless Chromium. Every page of
 * site.ts (public pages in en, zh and ja, the mail pages, the desk's tabs
 * and pages in en, zh and ja), light and dark, at 1440 and 390 px wide.
 * Every visible text (an element with its own text, HTML or SVG) is
 * measured against what is behind it: its colour (`fill` for SVG text) over
 * the stack of background colours of its ancestors, opacity included; for
 * SVG text, the filled shape drawn under it comes on top of that stack. The
 * ratio must be at least 4.5:1 for every text, large or small, as the
 * request says (no 3:1 exception for large text). Animations and
 * transitions are stopped first so a fading text is judged at rest.
 * Text over a background image, and text hidden from everyone (1 px
 * screen-reader text, aria-hidden), is not judged.
 *
 * With $ONUS_PICTURES set, it saves a full-page picture of every view, for
 * a person to compare each page with its board.
 */
import { check, confirmOpened, context, fail, open, picture, summary } from "./site.ts";

const QUIET = "*,*::before,*::after{transition:none!important;animation:none!important}";
const NEED = 4.5;

await check(async (site, browser) => {
  const failures: string[] = [];
  let texts = 0;
  let views = 0;
  for (const scheme of ["light", "dark"] as const) {
    for (const width of [1440, 390]) {
      const pages = [...site.pages.filter((p) => p.kind !== "mail"), ...(await site.mailPages())];
      for (const p of pages) {
        const ctx = await context(browser, p, { width, scheme });
        const page = await ctx.newPage();
        const res = await open(page, site.url + p.path);
        await confirmOpened(page, p, res?.status());
        await page.addStyleTag({ content: QUIET });
        const shot = picture(`${p.kind}-${p.name}-${p.lang}-${scheme}-${width}.png`);
        if (shot) await page.screenshot({ path: shot, fullPage: true });
        const r = await page.evaluate(contrastFailures, NEED);
        texts += r.checked;
        views += 1;
        if (r.checked === 0)
          fail(`${p.name} (${p.lang}, ${scheme}, ${width}px): no text was judged`);
        for (const f of r.failures)
          failures.push(`${p.name} (${p.lang}, ${scheme}, ${width}px): ${f}`);
        await ctx.close();
      }
    }
  }
  if (failures.length > 0) {
    fail(`${failures.length} text(s) under ${NEED}:1: ${summary(failures, 40)}`);
  }
  return `all ${texts} texts on ${views} page views (every public page in en/zh/ja, the mail pages, the desk in en/zh/ja; light and dark; 1440 and 390 px) have a contrast of at least ${NEED}:1`;
});

/** Runs in the page: texts under `need`:1 against what is behind them, and how many were judged. */
function contrastFailures(need: number) {
  type Rgba = [number, number, number, number];
  const parse = (c: string): Rgba | null => {
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) return null;
    const p = (m[1] as string)
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map((v) => (v.endsWith("%") ? Number.parseFloat(v) / 100 : Number(v)));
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
  for (const el of document.body.querySelectorAll<Element>("*")) {
    if (["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "OPTION"].includes(el.tagName)) continue;
    const own = [...el.childNodes].some(
      (n) => n.nodeType === 3 && (n.textContent ?? "").trim().length > 0,
    );
    if (!own) continue;
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) continue;
    if (el.closest('[aria-hidden="true"]')) continue;
    const cs = getComputedStyle(el);
    if (cs.clip === "rect(0px, 0px, 0px, 0px)" || cs.clipPath === "inset(50%)") continue;
    const svg = el instanceof SVGElement;
    let fg = parse(svg ? cs.fill : cs.color);
    if (fg === null) continue;
    const layers: Rgba[] = [];
    let image = false;
    let opacity = 1;
    // SVG text sits on the drawing's shapes, not on a box's background: the
    // first filled shape painted under the text's middle goes on top of the
    // ancestors' backgrounds.
    let shape: Rgba | null = null;
    if (svg) {
      el.scrollIntoView({ block: "center", inline: "center" });
      const box = el.getBoundingClientRect();
      const under = document.elementsFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      for (const u of under.slice(under.indexOf(el) + 1)) {
        if (!(u instanceof SVGGeometryElement) || u instanceof SVGTextContentElement) continue;
        const f = parse(getComputedStyle(u).fill);
        if (f && f[3] > 0) {
          shape = [f[0], f[1], f[2], f[3] * Number(getComputedStyle(u).fillOpacity)];
          break;
        }
      }
    }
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
    const dark =
      matchMedia("(prefers-color-scheme: dark)").matches &&
      getComputedStyle(document.documentElement).colorScheme.includes("dark");
    let bg: Rgba = dark ? [18, 18, 18, 1] : [255, 255, 255, 1];
    for (const l of layers.reverse()) bg = over(l, bg);
    if (shape) bg = over(shape, bg);
    if (fg[3] < 1) fg = over(fg, bg);
    if (opacity < 1) fg = over([fg[0], fg[1], fg[2], opacity], bg);
    const a = lum(fg);
    const b = lum(bg);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    checked += 1;
    if (ratio < need) {
      const text = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
      const cls = (el.getAttribute("class") ?? el.tagName).split(" ")[0];
      failures.push(
        `"${text}" (${cls}) is ${ratio.toFixed(2)}:1 (rgb(${fg.slice(0, 3).map(Math.round).join(", ")}) on rgb(${bg.slice(0, 3).map(Math.round).join(", ")}))`,
      );
    }
  }
  return { checked, failures };
}
