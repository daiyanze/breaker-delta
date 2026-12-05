// Criterion: "Correct in light and dark themes."
//
// Real surface: `bun run local`, the desk in a browser with the system set
// to light and then dark (the site follows the system's theme), at desktop
// width, on each of the five tabs:
// - the page itself turns light or dark with the theme;
// - the top bar stays dark behind light text in both, as on board 24;
// - every piece of visible text, buttons and fields included, reads
//   against what is behind it with WCAG AA contrast (4.5:1, or 3:1 for
//   large text), so nothing keeps a light-theme colour on a dark page.
// Pictures of the Settings tab in both themes go to $ONUS_PICTURES for a
// person to judge the rest.
import {
  browser,
  COLOUR_HELPERS,
  openDesk,
  picture,
  shellProblems,
  tabs,
  topBar,
} from "./desk.mjs";
import { launch } from "./launch.mjs";

const audit = new Function(
  `${COLOUR_HELPERS}
  const out = { page: lum(behind(document.body)), low: [] };
  for (const el of document.body.querySelectorAll("*")) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() !== "");
    const field = el.matches("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea");
    if (!own && !field) continue;
    if (el.closest("[disabled], [aria-disabled=true], [hidden], svg")) continue;
    const st = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (st.visibility !== "visible" || Number(st.opacity) < 0.1 || r.width < 1 || r.height < 1) continue;
    const fg = rgba(st.color);
    if (!fg) continue;
    const bg = behind(el);
    const size = parseFloat(st.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(st.fontWeight) >= 700);
    const ratio = contrast(fg, bg);
    if (ratio < (large ? 3 : 4.5)) {
      const text = (el.innerText || el.value || "").trim().replace(/\\s+/g, " ").slice(0, 40);
      out.low.push(text + " (" + ratio.toFixed(2) + ":1)");
    }
  }
  return out;`,
);

const failures = [];
const pictures = [];
const site = await launch("local");
const b = await browser();
try {
  for (const theme of ["light", "dark"]) {
    const { context, page } = await openDesk(b, site, { colorScheme: theme });
    const shot = await picture(page, `${theme}-settings`);
    if (shot) pictures.push(shot);
    const shell = await shellProblems(page, "en");
    if (shell.length > 0) {
      failures.push(...shell.map((p) => `${theme}: ${p}`));
      await context.close();
      continue;
    }
    const bar = await topBar(page).evaluate(
      new Function(
        "el",
        `${COLOUR_HELPERS}
        const bg = behind(el); const fg = rgba(getComputedStyle(el).color);
        return { bg: lum(bg), ratio: fg ? contrast(fg, bg) : 0 };`,
      ),
    );
    if (!(bar.bg < 0.1 && bar.ratio >= 4.5)) {
      failures.push(`${theme}: the top bar is not dark with light text (${JSON.stringify(bar)})`);
    }
    const count = (await tabs(page)).length;
    for (let i = 0; i < Math.min(count, 5); i++) {
      const tab = (await tabs(page))[i];
      await tab.locator.click();
      await page.waitForTimeout(150);
      const result = await page.evaluate(audit);
      if (theme === "light" ? result.page < 0.5 : result.page > 0.1) {
        failures.push(
          `${theme}, ${tab.name}: the page is not ${theme} (luminance ${result.page.toFixed(2)})`,
        );
      }
      if (result.low.length > 0) {
        failures.push(
          `${theme}, ${tab.name}: ${result.low.length} texts below AA contrast, e.g. ${result.low.slice(0, 4).join("; ")}`,
        );
      }
    }
    await context.close();
  }
} finally {
  await b.close();
  await site.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: the desk in light and dark themes:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: in light and dark themes the desk's page follows the theme, its top bar stays dark, and every visible text on all five tabs meets AA contrast${pictures.length ? `; pictures: ${pictures.join(", ")}` : ""}`,
);
