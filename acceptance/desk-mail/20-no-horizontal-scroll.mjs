// Criterion: "No horizontal scrollbar."
//
// Real surface: local mode with SMTP on and the list and sends of seed.mjs,
// the desk in a browser, the Mail tab opened by clicking it. In English,
// Chinese and Japanese (picked with the desk's own language form), at 320,
// 390, 768, 1024 and 1440 pixels wide, and in two states (as it opens; with
// the Correction template chosen and a person found): the page is no wider
// than the window, and nothing inside the tab scrolls sideways (no element
// with a sideways scrollbar). The six blocks must be there first, so an
// empty tab does not pass.
import {
  browser,
  button,
  choose,
  fail,
  field,
  launch,
  main,
  markBlocks,
  openDesk,
  openMail,
  STRINGS,
  settle,
} from "./desk.mjs";
import { seedMail } from "./seed.mjs";

const WIDTHS = [320, 390, 768, 1024, 1440];

await main(async () => {
  const local = await launch();
  const { readers } = seedMail(local);
  const b = await browser();
  const failures = [];
  for (const lang of ["en", "zh", "ja"]) {
    const s = STRINGS[lang];
    const { context, page } = await openDesk(b, local, { lang });
    for (const state of ["default", "more"]) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${local.site}/admin`, { waitUntil: "networkidle" });
      await openMail(page, s);
      const heads = await markBlocks(page, s);
      if (heads.length < 6) {
        failures.push(`${lang}: only ${heads.length} of the six blocks`);
        break;
      }
      if (state === "more") {
        await choose(page, "wr", s.tpl, s.tp2, s).catch((e) =>
          failures.push(`${lang}: ${e.message}`),
        );
        const find = await field(page, "sb", s.fd, s);
        if ((await find.count()) > 0) {
          await find.fill(readers[0]);
          const go = await button(page, "sb", s.fdb, s);
          if ((await go.count()) > 0) await go.click();
          await settle(page, 400);
        }
      }
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.waitForTimeout(150);
        const over = await page.evaluate(() => {
          const d = document.documentElement;
          window.scrollTo(10000, window.scrollY);
          const scrolled = window.scrollX;
          window.scrollTo(0, window.scrollY);
          const inner = [];
          for (const el of document.querySelectorAll("body *")) {
            const ox = getComputedStyle(el).overflowX;
            if ((ox === "auto" || ox === "scroll") && el.scrollWidth > el.clientWidth + 1) {
              inner.push(`${el.tagName.toLowerCase()}.${[...el.classList].join(".")}`);
            }
          }
          return {
            scroll: Math.max(d.scrollWidth, document.body.scrollWidth),
            client: d.clientWidth,
            scrolled,
            inner,
          };
        });
        if (over.scroll > over.client || over.scrolled > 0) {
          failures.push(
            `${lang}, ${state}, ${width}px: the page is ${over.scroll}px wide in a ${over.client}px window`,
          );
        }
        if (over.inner.length > 0) {
          failures.push(
            `${lang}, ${state}, ${width}px: scrolls sideways inside ${over.inner.slice(0, 3).join(", ")}`,
          );
        }
      }
    }
    await context.close();
  }
  if (failures.length > 0) fail(`the Mail tab scrolls sideways:\n- ${failures.join("\n- ")}`);
  return "PASS: the Mail tab, with its content, in en, zh and ja, as it opens and with more shown, at 320, 390, 768, 1024 and 1440 pixels, never scrolls sideways, the page or anything in it";
});
