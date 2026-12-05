/**
 * Criterion: following the skip link puts focus at the start of `<main>`.
 *
 * On every page a reader can open (lib.mjs `pagesOf`), at 1280 px: press
 * Tab (the skip link must have focus), then Enter, as a keyboard user
 * follows a link. Focus must then be on `<main>` itself, or on an element
 * inside it with no tabbable element of `<main>` before it; and the next Tab
 * must reach the first tabbable element of `<main>`, not the masthead.
 */
import { focusInfo, LANGS, open, pagesOf, run, tabbablesInMain } from "./lib.mjs";

await run(async (env) => {
  const pages = await pagesOf(env);
  const problems = [];
  let followed = 0;
  for (const p of pages) {
    const { page, context, html } = await open(env.browser, p.url);
    if (!html) {
      problems.push(`${p.label}: not an HTML page`);
      await context.close();
      continue;
    }
    const order = await tabbablesInMain(page);
    await page.keyboard.press("Tab");
    const f = await focusInfo(page);
    if (!f.isSkip) {
      problems.push(`${p.label}: the first Tab focuses ${f.what}, not a skip link to <main>`);
      await context.close();
      continue;
    }
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    const at = await page.evaluate(() => {
      const main = document.querySelector("main");
      const el = document.activeElement;
      if (!main || !el) return { ok: false, what: "nothing" };
      const what = `<${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? ` class="${el.className}"` : ""}>`;
      if (el === main) return { ok: true, what };
      if (!main.contains(el)) return { ok: false, what: `${what}, outside <main>` };
      return { ok: true, what, inside: el.dataset.skipCheck ?? null };
    });
    if (!at.ok) {
      problems.push(`${p.label}: after following the skip link, focus is on ${at.what}`);
      await context.close();
      continue;
    }
    if (at.inside && order.indexOf(at.inside) > 0) {
      problems.push(
        `${p.label}: focus lands on ${at.what}, after other tabbable elements of <main>`,
      );
    } else if (order.length > 0) {
      const want = at.inside && order[0] === at.inside ? order[1] : order[0];
      if (want !== undefined) {
        await page.keyboard.press("Tab");
        const next = await page.evaluate(() => {
          const el = document.activeElement;
          return {
            id: el?.dataset?.skipCheck ?? null,
            what: `<${el?.tagName.toLowerCase()}> "${(el?.innerText ?? "").trim().slice(0, 30)}"${document.querySelector("main")?.contains(el) ? "" : " outside <main>"}`,
          };
        });
        if (next.id !== want) {
          problems.push(
            `${p.label}: the Tab after following the skip link reaches ${next.what}, not the first control of <main>`,
          );
        }
      }
    }
    followed += 1;
    await context.close();
  }
  if (problems.length > 0) {
    const shown = problems.slice(0, 12).join("\n  ");
    throw new Error(
      `${problems.length} of ${pages.length} pages fail:\n  ${shown}${problems.length > 12 ? "\n  ..." : ""}`,
    );
  }
  return `PASS: on ${followed} pages (${LANGS.join(", ")}, 1280 px) Tab then Enter on the skip link puts focus at the start of <main>, and the next Tab reaches main's first control`;
});
