/**
 * Criterion: the first Tab on every page focuses the skip link, and it is
 * visible then.
 *
 * On every page a reader can open (lib.mjs `pagesOf`: every route in every
 * enabled language, the other fixture sets' front pages, the placeholder),
 * at 1280 px in light and dark and at 390 px: load it, press Tab once. What
 * has focus must be a link whose `#target` is the id of the page's one
 * `<main>`. It must then be seen: at least 20x12 px, inside the window, not
 * transparent, hidden or clipped, nothing drawn over it, showing text, and
 * the pixels where it is must change when it takes focus. Pictures of the
 * focused link on the front page go to $ONUS_PICTURES.
 */
import { join } from "node:path";
import {
  DESKTOP,
  focusInfo,
  LANGS,
  open,
  PHONE,
  pagesOf,
  picturesDir,
  run,
  slug,
  visibility,
} from "./lib.mjs";

const MODES = [
  { width: DESKTOP, scheme: "light" },
  { width: DESKTOP, scheme: "dark" },
  { width: PHONE, scheme: "light" },
];

await run(async (env) => {
  const pages = await pagesOf(env);
  const pictures = picturesDir();
  const problems = [];
  let checked = 0;
  for (const p of pages) {
    for (const mode of MODES) {
      const where = `${p.label} (${mode.width} px, ${mode.scheme})`;
      const { page, context, html } = await open(env.browser, p.url, mode);
      if (!html) {
        problems.push(`${where}: not an HTML page`);
        await context.close();
        continue;
      }
      checked += 1;
      const before = await page.screenshot();
      await page.keyboard.press("Tab");
      const f = await focusInfo(page);
      if (!f.isSkip) {
        problems.push(
          `${where}: the first Tab focuses ${f.what}, not a link to <main>${f.mainId ? ` id="${f.mainId}"` : " (main has no id)"} (${f.mains} <main>)`,
        );
        await context.close();
        continue;
      }
      const v = await visibility(page);
      const after = await page.screenshot();
      if (before.equals(after)) v.problems.push("the page looks the same as before it had focus");
      if (v.problems.length > 0)
        problems.push(`${where}: the skip link is not visible: ${v.problems.join("; ")}`);
      const front = p.path === "/" || LANGS.some((l) => p.path === `/${l}/`);
      if (pictures && front && !p.placeholder) {
        await page.screenshot({
          path: join(pictures, `skip-link-focused-${p.lang}-${mode.width}-${mode.scheme}.png`),
          clip: { x: 0, y: 0, width: Math.min(mode.width, 640), height: 240 },
        });
        if (p.lang === "en" && mode.scheme === "light") {
          await page.screenshot({
            path: join(pictures, `skip-link-focused-${slug(p.path)}-${mode.width}-full-window.png`),
          });
        }
      }
      await context.close();
    }
  }
  if (problems.length > 0) {
    const shown = problems.slice(0, 12).join("\n  ");
    throw new Error(
      `${problems.length} of ${checked} page loads fail:\n  ${shown}${problems.length > 12 ? "\n  ..." : ""}`,
    );
  }
  return `PASS: on ${pages.length} pages (${LANGS.join(", ")}; ${checked} loads at ${DESKTOP} px light and dark and ${PHONE} px) the first Tab focuses a visible link to the page's <main>`;
});
