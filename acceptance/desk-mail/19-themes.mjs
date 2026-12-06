// Criterion: "Correct in light and dark themes."
//
// Real surface: local mode with SMTP on and the list and sends of seed.mjs,
// the desk in a browser with the system set to light and then dark (the
// site follows the system's theme), at 1440 pixels, the Mail tab opened by
// clicking it; then again with the Correction template chosen and a person
// found, so more of the tab shows. The six blocks must be there. Then:
// - the page turns light or dark with the theme;
// - every piece of visible text of the tab, the text in fields and buttons
//   included, reads against what is behind it with WCAG AA contrast (4.5:1,
//   or 3:1 for large text); the email preview is judged on its own paper;
// - every field and choice can be seen: its frame, or its fill, differs
//   from what is behind it by at least 3:1 (WCAG 1.4.11);
// - the email preview stays light in the dark theme (emails are light
//   only, EmailTemplate README).
// Pictures of the tab in both themes go to $ONUS_PICTURES for a person.
import {
  browser,
  button,
  COLOUR_HELPERS,
  choose,
  fail,
  field,
  launch,
  main,
  markBlocks,
  openDesk,
  openMail,
  picture,
  preview,
  previewLuminance,
  S,
  settle,
} from "./desk.mjs";
import { seedMail } from "./seed.mjs";

const audit = new Function(
  "unused",
  `${COLOUR_HELPERS}
  const out = { page: lum(behind(document.body)), low: [], unseen: [] };
  for (const el of document.querySelectorAll("[data-bd-in], [data-bd-in] *")) {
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

await main(async () => {
  const local = await launch();
  const { readers } = seedMail(local);
  const b = await browser();
  const failures = [];
  const pictures = [];
  for (const theme of ["light", "dark"]) {
    const { context, page } = await openDesk(b, local, { colorScheme: theme });
    await openMail(page);
    for (const state of ["default", "more"]) {
      if (state === "more") {
        await choose(page, "wr", S.tpl, S.tp2).catch((e) =>
          failures.push(`${theme}: ${e.message}`),
        );
        const find = await field(page, "sb", S.fd);
        if ((await find.count()) > 0) {
          await find.fill(readers[0]);
          const go = await button(page, "sb", S.fdb);
          if ((await go.count()) > 0) await go.click();
          await settle(page, 400);
        }
      }
      const shot = await picture(page, `${theme}-${state}`);
      if (shot) pictures.push(shot);
      const heads = await markBlocks(page);
      if (heads.length < 6) {
        failures.push(`${theme}, ${state}: only ${heads.length} of the six blocks`);
        continue;
      }
      const r = await page.evaluate(audit);
      if (theme === "light" ? r.page < 0.5 : r.page > 0.1) {
        failures.push(
          `${theme}, ${state}: the page is not ${theme} (luminance ${r.page.toFixed(2)})`,
        );
      }
      if (r.low.length > 0) {
        failures.push(
          `${theme}, ${state}: ${r.low.length} texts below AA contrast, e.g. ${r.low.slice(0, 4).join("; ")}`,
        );
      }
      if (r.unseen.length > 0) {
        failures.push(
          `${theme}, ${state}: ${r.unseen.length} fields cannot be told from the page, e.g. ${r.unseen.slice(0, 4).join("; ")}`,
        );
      }
      const pv = await preview(page).catch(() => null);
      const light = pv ? await previewLuminance(pv) : null;
      if (light === null) failures.push(`${theme}, ${state}: no email preview with its masthead`);
      else if (light < 0.5) failures.push(`${theme}, ${state}: the email preview is not light`);
    }
    await context.close();
  }
  if (failures.length > 0)
    fail(`the Mail tab in light and dark themes:\n- ${failures.join("\n- ")}`);
  return `PASS: in light and dark themes the Mail tab follows the theme, every text meets AA contrast, every field stands out 3:1 and the email preview stays light${pictures.length ? `; pictures: ${pictures.join(", ")}` : ""}`;
});
