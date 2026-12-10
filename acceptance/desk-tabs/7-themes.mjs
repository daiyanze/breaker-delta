// Criterion: "Correct in light and dark themes."
//
// Real surface: `bun run local` with fixture sources, the review run's state
// and a summary provider seeded, the desk in a browser with the system set
// to light and then dark (the site follows the system's theme), at 1440
// pixels, each tab opened by clicking it. Each tab must first hold its
// content (`contentProblems` in desk.mjs). Then, in the tab's panel:
// - the page turns light or dark with the theme;
// - every piece of visible text, the text in fields and buttons included,
//   reads against what is behind it with WCAG AA contrast (4.5:1, or 3:1
//   for large text);
// - every field and choice can be seen: its frame, or its fill, differs
//   from what is behind it by at least 3:1 (WCAG 1.4.11).
// Pictures of each tab in both themes go to $ONUS_PICTURES for a person.
import {
  browser,
  COLOUR_HELPERS,
  contentProblems,
  launch,
  openDesk,
  openTab,
  panel,
  picture,
  seed,
  TABS,
} from "./desk.mjs";

const audit = new Function(
  "root",
  `${COLOUR_HELPERS}
  const out = { page: lum(behind(document.body)), low: [], unseen: [] };
  for (const el of root.querySelectorAll("*")) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() !== "");
    const field = el.matches("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea");
    const control = field || el.matches("input[type=checkbox], input[type=radio], [role=switch]");
    if (!own && !control) continue;
    if (el.closest("[disabled], [aria-disabled=true], [hidden], svg")) continue;
    const st = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (st.visibility !== "visible" || Number(st.opacity) < 0.1 || r.width < 1 || r.height < 1) continue;
    const what = (el.innerText || el.value || el.name || el.tagName).trim().replace(/\\s+/g, " ").slice(0, 40);
    if (own || field) {
      const fg = rgba(st.color);
      if (fg) {
        const bg = behind(el);
        const size = parseFloat(st.fontSize);
        const large = size >= 24 || (size >= 18.66 && Number(st.fontWeight) >= 700);
        const ratio = contrast(fg, bg);
        if (ratio < (large ? 3 : 4.5)) out.low.push(what + " (" + ratio.toFixed(2) + ":1)");
      }
    }
    if (control) {
      const around = behind(el.parentElement);
      const fill = rgba(st.backgroundColor);
      const border = rgba(st.borderTopColor);
      const bw = parseFloat(st.borderTopWidth) || 0;
      const accent = rgba(st.accentColor);
      const seen =
        (bw > 0 && border && contrast(border, around) >= 3) ||
        (fill && fill[3] > 0.5 && contrast(fill, around) >= 3) ||
        (el.matches("input[type=checkbox], input[type=radio]") && st.appearance !== "none" &&
          (!accent || contrast(accent, around) >= 3));
      if (!seen) out.unseen.push(what);
    }
  }
  return out;`,
);

const failures = [];
const pictures = [];
const local = await launch("local");
const b = await browser();
try {
  const seeded = await seed(local);
  for (const theme of ["light", "dark"]) {
    const { context, page } = await openDesk(b, local, { colorScheme: theme });
    for (let i = 0; i < 5; i++) {
      const name = TABS[i].name;
      await openTab(page, i);
      const shot = await picture(page, `${theme}-${name.toLowerCase()}`);
      if (shot) pictures.push(shot);
      const missing = await contentProblems(page, i, local, seeded);
      if (missing.length > 0) {
        failures.push(...missing.map((m) => `${theme}, ${m}`));
        continue;
      }
      const result = await panel(page).evaluate(audit);
      if (theme === "light" ? result.page < 0.5 : result.page > 0.1) {
        failures.push(
          `${theme}, ${name}: the page is not ${theme} (luminance ${result.page.toFixed(2)})`,
        );
      }
      if (result.low.length > 0) {
        failures.push(
          `${theme}, ${name}: ${result.low.length} texts below AA contrast, e.g. ${result.low.slice(0, 4).join("; ")}`,
        );
      }
      if (result.unseen.length > 0) {
        failures.push(
          `${theme}, ${name}: ${result.unseen.length} fields cannot be told from the page, e.g. ${result.unseen.slice(0, 4).join("; ")}`,
        );
      }
    }
    await context.close();
  }
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: the desk's tabs in light and dark themes:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: in light and dark themes all five tabs hold their content, the page follows the theme, every text meets AA contrast and every field stands out 3:1${pictures.length ? `; pictures: ${pictures.join(", ")}` : ""}`,
);
