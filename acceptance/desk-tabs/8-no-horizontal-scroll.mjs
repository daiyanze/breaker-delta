// Criterion: "No horizontal scrollbar."
//
// Real surface: `bun run local` with fixture sources, the review run's state
// and a summary provider seeded, the desk in a browser. In English, then in
// Chinese and Japanese (picked with the desk's own language form), at 320,
// 390, 768, 1024 and 1440 pixels wide, on each of the five tabs opened by
// clicking it: the page is no wider than the window, and nothing inside the
// tab scrolls sideways (no element with a sideways scrollbar). In English
// each tab must first hold its content (`contentProblems` in desk.mjs), so
// an empty tab does not pass.
import { browser, contentProblems, launch, openDesk, openTab, seed, TABS, tabs } from "./desk.mjs";

const WIDTHS = [320, 390, 768, 1024, 1440];
const failures = [];
const local = await launch("local");
const b = await browser();
try {
  const seeded = await seed(local);
  const { context, page } = await openDesk(b, local);
  outer: for (const lang of ["en", "zh", "ja"]) {
    if (lang !== "en") {
      // The desk's language form, posted from the desk page itself.
      await Promise.all([
        page.waitForNavigation({ waitUntil: "networkidle" }),
        page.evaluate((l) => {
          const f = document.createElement("form");
          f.method = "post";
          f.action = "/admin/language";
          const i = document.createElement("input");
          i.name = "lang";
          i.value = l;
          f.append(i);
          document.body.append(f);
          f.submit();
        }, lang),
      ]);
      if ((await page.locator("html").getAttribute("lang")) !== lang) {
        failures.push(`${lang}: the desk did not switch to ${lang}`);
        continue;
      }
    }
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      for (let i = 0; i < 5; i++) {
        const name = TABS[i].name;
        if (lang === "en") {
          await openTab(page, i);
          const missing = await contentProblems(page, i, local, seeded);
          if (missing.length > 0) {
            failures.push(...missing.map((m) => `${width}px, ${m}`));
            break outer;
          }
        } else {
          const tab = (await tabs(page))[i];
          await Promise.all([page.waitForLoadState("networkidle"), tab.click()]);
          await page.waitForTimeout(100);
        }
        const over = await page.evaluate(() => {
          const d = document.documentElement;
          window.scrollTo(10000, window.scrollY);
          const scrolled = window.scrollX;
          window.scrollTo(0, window.scrollY);
          const inner = [];
          for (const el of document.querySelectorAll("main *")) {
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
            `${lang} at ${width}px, ${name}: the page is ${over.scroll}px wide in a ${over.client}px window`,
          );
        }
        if (over.inner.length > 0) {
          failures.push(
            `${lang} at ${width}px, ${name}: scrolls sideways inside ${over.inner.slice(0, 3).join(", ")}`,
          );
        }
      }
    }
  }
  await context.close();
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: the desk's tabs scroll sideways:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  "PASS: the desk's five tabs, with their content, in en, zh and ja, at 320, 390, 768, 1024 and 1440 pixels, never scroll sideways, the page or anything in it",
);
