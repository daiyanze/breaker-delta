// Criterion: "No horizontal scrollbar."
//
// Real surface: a fresh `bun run local` (fixture sources, the fake model
// driver, outbound connections refused), the setup gone through to step 2
// with a hosted provider picked (its key field shown), then at step 3 after
// step 2 is saved with summaries skipped. In English, Chinese and Japanese
// (picked with the desk's own language form), at 320, 390, 768, 1024 and
// 1440 pixels wide, each time with the setup shown (its title and four
// steps): the page is no wider than the window, and nothing in it scrolls
// sideways (no element with a sideways scrollbar).
import {
  browser,
  chooseProvider,
  deskLanguage,
  goOn,
  goThrough,
  LANGS,
  launch,
  openDesk,
  setupProblems,
} from "./setup.mjs";

const WIDTHS = [320, 390, 768, 1024, 1440];
const failures = [];
let measured = 0;
const local = await launch({ driver: "fake" });
const b = await browser();

async function measure(page, where) {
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
  measured++;
  if (over.scroll > over.client || over.scrolled > 0) {
    failures.push(`${where}: the page is ${over.scroll}px wide in a ${over.client}px window`);
  }
  if (over.inner.length > 0)
    failures.push(`${where}: scrolls sideways inside ${over.inner.slice(0, 3).join(", ")}`);
}

try {
  const { context, page } = await openDesk(b, local);
  const problems = await setupProblems(page);
  if (problems.length > 0) failures.push(...problems);
  else {
    await goThrough(page, local, { until: 2 });
    for (const stage of ["step 2", "step 3"]) {
      if (stage === "step 3") {
        await deskLanguage(page, local, "en");
        await chooseProvider(page, "none");
        await goOn(page, 2);
        await goThrough(page, local, { until: 3 });
      }
      for (const lang of LANGS) {
        if (!(await deskLanguage(page, local, lang))) {
          failures.push(`${lang}: the desk did not switch to ${lang}`);
          continue;
        }
        if (stage === "step 2") await chooseProvider(page, "hosted", lang);
        const shown = await setupProblems(page, lang);
        if (shown.length > 0) {
          failures.push(`${lang}, ${stage}: ${shown[0]}`);
          continue;
        }
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          await page.waitForTimeout(100);
          await measure(page, `${lang} at ${width}px, ${stage}`);
        }
        await page.setViewportSize({ width: 1440, height: 1000 });
      }
    }
  }
  await context.close();
} catch (err) {
  failures.push(err instanceof Error ? err.message : String(err));
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: the setup scrolls sideways:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: the setup at step 2 (key field shown) and step 3, in en, zh and ja, at 320, 390, 768, 1024 and 1440 pixels (${measured} views), never scrolls sideways, the page or anything in it`,
);
