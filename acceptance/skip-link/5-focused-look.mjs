/**
 * The owner's decision on the look: when Tab focuses the skip link, a small
 * paper-coloured label with ink text floats at the top-left of the page,
 * using the site's existing focus ring, and it does not push the layout.
 *
 * On every page in every enabled language (lib.mjs `pagesOf`), at 1280 px
 * in light and dark and at 390 px: press Tab. The focused skip link must be
 * - at the top-left: its box starts within 48 px of the window's left and
 *   top edges, with the page not scrolled;
 * - small: at most 64 px tall and at most half the window wide;
 * - paper with ink: its background colour is the page's (`<html>`'s
 *   background, the paper token) and its text colour is the page's text
 *   colour (the ink token), both opaque;
 * - in the site's focus ring: the same outline style, width, colour and
 *   offset as the next link the keyboard reaches;
 * - not pushing the layout: every other element of the page has the same box
 *   as before Tab.
 */
import { DESKTOP, focusInfo, LANGS, open, PHONE, pagesOf, run } from "./lib.mjs";

const MODES = [
  { width: DESKTOP, scheme: "light" },
  { width: DESKTOP, scheme: "dark" },
  { width: PHONE, scheme: "light" },
];

/** In the page: the box of every element, by its place in the document. */
const boxes = (page) =>
  page.evaluate(() =>
    [...document.body.querySelectorAll("*")].map((e, i) => {
      const r = e.getBoundingClientRect();
      return [
        i,
        e === document.activeElement || e.contains(document.activeElement)
          ? null
          : `${r.x},${r.y},${r.width},${r.height}`,
      ];
    }),
  );

await run(async (env) => {
  const pages = await pagesOf(env);
  const problems = [];
  let checked = 0;
  for (const p of pages) {
    for (const mode of MODES) {
      const where = `${p.label} (${mode.width} px, ${mode.scheme})`;
      const { page, context } = await open(env.browser, p.url, mode);
      const rest = await boxes(page);
      await page.keyboard.press("Tab");
      const f = await focusInfo(page);
      if (!f.isSkip) {
        problems.push(`${where}: the first Tab focuses ${f.what}, not a skip link to <main>`);
        await context.close();
        continue;
      }
      checked += 1;
      const look = await page.evaluate(() => {
        const el = document.activeElement;
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        const root = getComputedStyle(document.documentElement);
        return {
          rect: { left: r.left, top: r.top, width: r.width, height: r.height },
          scrolled: scrollX !== 0 || scrollY !== 0,
          bg: s.backgroundColor,
          fg: s.color,
          paper: root.backgroundColor,
          ink: root.color,
          ring: [s.outlineStyle, s.outlineWidth, s.outlineColor, s.outlineOffset].join(" "),
          vw: innerWidth,
        };
      });
      const focused = await boxes(page);
      const out = [];
      if (look.scrolled) out.push("the page scrolled");
      if (look.rect.left > 48 || look.rect.top > 48 || look.rect.left < 0 || look.rect.top < 0) {
        out.push(
          `it is at ${Math.round(look.rect.left)},${Math.round(look.rect.top)}, not the top-left`,
        );
      }
      if (look.rect.height > 64 || look.rect.width > look.vw / 2) {
        out.push(
          `it is ${Math.round(look.rect.width)}x${Math.round(look.rect.height)} px, not small`,
        );
      }
      if (look.bg !== look.paper)
        out.push(`its background is ${look.bg}, the paper is ${look.paper}`);
      if (/rgba\(.*,\s*0(\.\d+)?\)$/.test(look.bg) || look.bg === "transparent")
        out.push(`its background ${look.bg} is not opaque`);
      if (look.fg !== look.ink) out.push(`its text is ${look.fg}, the ink is ${look.ink}`);
      // The site's ring: the next link the keyboard reaches, focused by Tab.
      let ring = null;
      for (let i = 0; i < 40 && ring === null; i++) {
        await page.keyboard.press("Tab");
        ring = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el.tagName !== "A") return null;
          const s = getComputedStyle(el);
          return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.outlineOffset].join(" ");
        });
      }
      if (ring === null) out.push("no other link to compare the focus ring with");
      else if (ring !== look.ring)
        out.push(`its focus ring is "${look.ring}", the site's is "${ring}"`);
      const moved = rest.filter(
        ([i, box]) => box !== null && focused[i]?.[1] !== null && focused[i]?.[1] !== box,
      );
      if (focused.length !== rest.length)
        out.push(`the page has ${focused.length - rest.length} more elements with focus`);
      else if (moved.length > 0) out.push(`${moved.length} elements move when it takes focus`);
      if (out.length > 0) problems.push(`${where}: ${out.join("; ")}`);
      await context.close();
    }
  }
  if (problems.length > 0) {
    const shown = problems.slice(0, 12).join("\n  ");
    throw new Error(
      `${problems.length} page loads fail:\n  ${shown}${problems.length > 12 ? "\n  ..." : ""}`,
    );
  }
  return `PASS: on ${pages.length} pages (${LANGS.join(", ")}; ${checked} loads at ${DESKTOP} px light and dark and ${PHONE} px) the focused skip link is a small paper label with ink text at the top-left, in the site's focus ring, and nothing else moves`;
});
