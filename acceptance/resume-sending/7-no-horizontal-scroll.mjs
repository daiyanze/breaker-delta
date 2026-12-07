// Criterion (#156): "No horizontal scrollbar." Here: the Mail tab with a
// paused reader found and "Resume sending" showing.
//
// Real surface: local mode (desk.mjs), one reader paused after 3 bounces.
// The desk in English, Chinese and Japanese (picked with the desk's own
// language form), the Mail tab opened by clicking it, the reader found with
// "Find". "Resume sending" in that language must be there first, so a tab
// without it does not pass. Then at 320, 390, 768, 1024 and 1440 pixels
// wide: the page is no wider than the window, nothing inside it scrolls
// sideways (no element with a sideways scrollbar), and the button lies
// inside the window.
import {
  address,
  browser,
  fail,
  findPerson,
  launch,
  main,
  openDesk,
  openMail,
  pause,
  RESUME,
  resumeButton,
  STRINGS,
} from "./desk.mjs";

const WIDTHS = [320, 390, 768, 1024, 1440];

await main(async () => {
  const local = await launch();
  const reader = address("scroll");
  pause(local, local.addSubscriber(reader));
  const b = await browser();
  const failures = [];
  for (const lang of ["en", "zh", "ja"]) {
    const s = STRINGS[lang];
    const { context, page } = await openDesk(b, local, { lang });
    await openMail(page, s);
    await findPerson(page, reader, s);
    const resume = await resumeButton(page, lang);
    if ((await resume.count()) === 0) {
      failures.push(`${lang}: no "${RESUME[lang]}" button`);
      await context.close();
      continue;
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
      if (over.scroll > over.client || over.scrolled > 0)
        failures.push(
          `${lang}, ${width}px: the page is ${over.scroll}px wide in a ${over.client}px window`,
        );
      if (over.inner.length > 0)
        failures.push(
          `${lang}, ${width}px: scrolls sideways inside ${over.inner.slice(0, 3).join(", ")}`,
        );
      const box = await resume.boundingBox();
      if (!box || box.x < 0 || box.x + box.width > over.client + 0.5)
        failures.push(`${lang}, ${width}px: "${RESUME[lang]}" lies outside the window`);
    }
    await context.close();
  }
  if (failures.length > 0)
    fail(
      `with "Resume sending" showing, the Mail tab scrolls sideways:\n- ${failures.join("\n- ")}`,
    );
  return `PASS: with a paused reader found and "${RESUME.en}" showing, in en, zh and ja, at 320, 390, 768, 1024 and 1440 pixels, the Mail tab never scrolls sideways and the button stays inside the window`;
});
