/**
 * Criterion: without focus, no screenshot changes.
 *
 * Two sites run side by side over the same fixtures: this checkout's, and
 * the checkout where this branch left develop (lib.mjs `baseCheckout`,
 * unpacked into a temporary folder and removed after). On every page a
 * reader can open (lib.mjs `pagesOf`), at 1280 px in light and dark and at
 * 390 px, a full-page screenshot with nothing focused must be the same,
 * byte for byte, on both. On this checkout, the page after Tab focuses the
 * skip link and focus then leaves it must look as it did before. The skip
 * link must be there (the first Tab focuses a link to `<main>`), so a page
 * without one cannot pass.
 */
import { DESKTOP, focusInfo, LANGS, open, PHONE, pagesOf, run } from "./lib.mjs";

const MODES = [
  { width: DESKTOP, scheme: "light" },
  { width: DESKTOP, scheme: "dark" },
  { width: PHONE, scheme: "light" },
];

async function shot(browser, href, mode) {
  const { page, context, html } = await open(browser, href, mode);
  return { page, context, html, png: html ? await page.screenshot({ fullPage: true }) : null };
}

await run(
  async (env) => {
    const pages = await pagesOf(env);
    const changed = [];
    const missing = [];
    let compared = 0;
    for (const p of pages) {
      const baseHref = (p.placeholder ? env.baseSite.placeholder : env.baseSite.url) + p.path;
      for (const mode of MODES) {
        const where = `${p.label} (${mode.width} px, ${mode.scheme})`;
        const before = await shot(env.browser, baseHref, mode);
        await before.context.close();
        const now = await shot(env.browser, p.url, mode);
        if (!now.html || !before.html) {
          changed.push(`${where}: not an HTML page on ${now.html ? "the base" : "this checkout"}`);
          await now.context.close();
          continue;
        }
        compared += 1;
        if (!now.png.equals(before.png))
          changed.push(`${where}: differs from develop with nothing focused`);
        await now.page.keyboard.press("Tab");
        const f = await focusInfo(now.page);
        if (!f.isSkip) {
          missing.push(`${where}: the first Tab focuses ${f.what}, not a skip link to <main>`);
        } else {
          await now.page.evaluate(() => document.activeElement.blur());
          await now.page.mouse.click(1, 1).catch(() => {});
          await now.page.evaluate(() => document.activeElement?.blur?.());
          const left = await now.page.screenshot({ fullPage: true });
          if (!left.equals(now.png))
            changed.push(`${where}: differs after focus leaves the skip link`);
        }
        await now.context.close();
      }
    }
    const problems = [...changed, ...missing];
    if (problems.length > 0) {
      const shown = problems.slice(0, 14).join("\n  ");
      throw new Error(
        `${changed.length} screenshots change and ${missing.length} have no skip link, of ${compared}:\n  ${shown}${problems.length > 14 ? "\n  ..." : ""}`,
      );
    }
    return `PASS: ${compared} full-page screenshots of ${pages.length} pages (${LANGS.join(", ")}; ${DESKTOP} px light and dark, ${PHONE} px) with nothing focused equal develop's (${env.base.base.slice(0, 8)}) byte for byte, also after focus leaves the skip link`;
  },
  { withBase: true },
);
