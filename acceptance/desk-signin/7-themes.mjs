// Criterion: "Correct in light and dark themes."
//
// Real surface: `bun run local` with each sign-in method, the sign-in page
// in a browser with the system set to light and then dark (the site follows
// the system's theme), at desktop width, in every state of board 45:
// - the page itself turns light or dark with the theme;
// - the top bar stays dark behind light text in both;
// - every visible text, fields and buttons included, the red failure
//   messages too, reads against what is behind it with WCAG AA contrast
//   (4.5:1, or 3:1 for large text);
// - the cat stands out from the page behind it (its largest filled shape
//   at least 1.5:1), so it does not vanish into the night background; a cat
//   with no drawn shapes to measure fails.
// Pictures of every state in both themes go to $ONUS_PICTURES for a person
// to judge the rest.
import { COLOUR_HELPERS, cat, DESKTOP, eachState, picture } from "./signin.mjs";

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

/** The contrast of the cat's largest filled shape with what is behind the drawing. */
const catContrast = new Function(
  "svg",
  `${COLOUR_HELPERS}
  let best = null, area = 0;
  for (const shape of svg.querySelectorAll("path, ellipse, circle, rect, polygon")) {
    const fill = rgba(getComputedStyle(shape).fill);
    if (!fill || fill[3] < 0.5) continue;
    const b = shape.getBoundingClientRect();
    if (b.width * b.height > area) { area = b.width * b.height; best = fill; }
  }
  return best ? contrast(best, behind(svg)) : null;`,
);

const pictures = [];
const problems = await eachState(
  {
    contexts: [
      { label: "light", colorScheme: "light", viewport: DESKTOP },
      { label: "dark", colorScheme: "dark", viewport: DESKTOP },
    ],
    first: async (page, { state, label }) => {
      const shot = await picture(page, `${state}-${label}`);
      if (shot) pictures.push(shot);
    },
  },
  async (page, { label }) => {
    const out = [];
    const result = await page.evaluate(audit);
    if (label === "light" ? result.page < 0.5 : result.page > 0.1) {
      out.push(`the page is not ${label} (luminance ${result.page.toFixed(2)})`);
    }
    if (result.low.length > 0) {
      out.push(
        `${result.low.length} texts below AA contrast, e.g. ${result.low.slice(0, 4).join("; ")}`,
      );
    }
    const bar = page.locator("header, [role=banner]").first();
    if ((await bar.count()) === 0) {
      out.push("no top bar");
    } else {
      const c = await bar.evaluate(
        new Function(
          "el",
          `${COLOUR_HELPERS} const bg = behind(el); const fg = rgba(getComputedStyle(el).color);
          return { bg: lum(bg), ratio: fg ? contrast(fg, bg) : 0 };`,
        ),
      );
      if (!(c.bg < 0.1 && c.ratio >= 4.5)) out.push("the top bar is not dark with light text");
    }
    const theCat = await cat(page);
    if (theCat === null) {
      out.push("no cat");
    } else {
      const ratio = await theCat.evaluate(catContrast);
      if (ratio === null) out.push("the cat has no drawn shapes to measure");
      else if (ratio < 1.5) out.push(`the cat fades into the page (${ratio.toFixed(2)}:1)`);
    }
    return out;
  },
);

if (problems.length > 0) {
  console.error(`FAIL: the sign-in page in light and dark themes:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: in light and dark themes every state of the sign-in page follows the theme, keeps its top bar dark, meets AA contrast and shows the cat${pictures.length ? `; pictures: ${pictures.join(", ")}` : ""}`,
);
