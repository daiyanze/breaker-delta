// Criterion: "Correct in light and dark themes."
//
// Real surface: `bun run local` with all three tools turned on in the desk's
// Settings tab; the browser set to light and then dark (the site follows the
// system's theme), at 1440 and 390 pixels. In each theme:
// - the public page turns light or dark, and the bar's own background
//   follows it;
// - every visible text in the bar, and the footer's "Cookie choice" link,
//   reads against what is behind it with WCAG AA contrast (4.5:1, 3:1 for
//   large text);
// - each of the bar's buttons can be seen: its frame or its fill differs
//   from the bar by at least 3:1 (WCAG 1.4.11);
// - in the desk's Settings tab, each tool's row: texts at AA, and its ID
//   field and switch stand out from what is behind them by 3:1.
// Pictures of the bar and the Settings tab in both themes go to
// $ONUS_PICTURES for a person.
import {
  COLOUR_HELPERS,
  check,
  configure,
  DESKTOP,
  Fail,
  footerLink,
  IDS,
  markBar,
  markTools,
  open,
  openSettings,
  PHONE,
  picture,
  TOOLS,
  visitor,
} from "./site.mjs";

const audit = new Function(
  "root",
  `${COLOUR_HELPERS}
  const out = { page: lum(behind(document.body)), own: lum(behind(root)), low: [], unseen: [] };
  const all = [root, ...root.querySelectorAll("*")];
  for (const el of all) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() !== "");
    const field = el.matches("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea");
    const control = field || el.matches("button, input[type=checkbox], input[type=radio], [role=switch]");
    if (!own && !control) continue;
    if (el.closest("[hidden], svg")) continue;
    const st = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const box = el.matches("input[type=checkbox]") && r.width < 2 && el.closest("label") ? el.closest("label") : el;
    const br = box.getBoundingClientRect();
    if (st.visibility !== "visible" || Number(st.opacity) < 0.1 || br.width < 1 || br.height < 1) continue;
    const what = (el.innerText || el.value || el.name || el.tagName).trim().replace(/\\s+/g, " ").slice(0, 40);
    if (own || field) {
      const fg = rgba(st.color);
      if (fg) {
        const size = parseFloat(st.fontSize);
        const large = size >= 24 || (size >= 18.66 && Number(st.fontWeight) >= 700);
        const ratio = contrast(fg, behind(el));
        if (ratio < (large ? 3 : 4.5)) out.low.push(what + " (" + ratio.toFixed(2) + ":1)");
      }
    }
    if (control) {
      const bs = getComputedStyle(box);
      const around = behind(box.parentElement);
      const fill = rgba(bs.backgroundColor);
      const border = rgba(bs.borderTopColor);
      const bw = parseFloat(bs.borderTopWidth) || 0;
      const accent = rgba(st.accentColor);
      const seen =
        (bw > 0 && border && contrast(border, around) >= 3) ||
        (fill && fill[3] > 0.5 && contrast(fill, around) >= 3) ||
        (el.matches("input[type=checkbox], input[type=radio]") && st.appearance !== "none" && r.width >= 2 &&
          (!accent || contrast(accent, around) >= 3)) ||
        [...box.querySelectorAll("*")].some((c) => {
          const cs = getComputedStyle(c);
          const cf = rgba(cs.backgroundColor);
          const cb = rgba(cs.borderTopColor);
          return (cf && cf[3] > 0.5 && contrast(cf, around) >= 3) ||
            ((parseFloat(cs.borderTopWidth) || 0) > 0 && cb && contrast(cb, around) >= 3);
        });
      if (!seen) out.unseen.push(what);
    }
  }
  return out;`,
);

await check(
  "the bar, the footer link and the Settings rows in light and dark themes",
  async (local, b) => {
    await configure(b, local, { umami: IDS.umami, plausible: IDS.plausible, ga: IDS.ga });
    const problems = [];
    const pictures = [];
    const keep = (p) => p && pictures.push(p);
    const judge = (where, theme, r, ownToo) => {
      if (theme === "light" ? r.page < 0.5 : r.page > 0.1)
        problems.push(`${where}: the page is not ${theme} (luminance ${r.page.toFixed(2)})`);
      if (ownToo && (theme === "light" ? r.own < 0.4 : r.own > 0.15))
        problems.push(`${where}: its background is not ${theme} (luminance ${r.own.toFixed(2)})`);
      if (r.low.length > 0)
        problems.push(
          `${where}: ${r.low.length} texts below AA contrast, e.g. ${r.low.slice(0, 3).join("; ")}`,
        );
      if (r.unseen.length > 0)
        problems.push(
          `${where}: ${r.unseen.length} controls cannot be told from what is behind them, e.g. ${r.unseen.slice(0, 3).join("; ")}`,
        );
    };
    for (const theme of ["light", "dark"]) {
      for (const [wname, viewport] of [
        ["desktop", DESKTOP],
        ["phone", PHONE],
      ]) {
        const v = await visitor(b, local, { viewport, colorScheme: theme });
        await open(v.page, local, "/");
        const found = await markBar(v.page);
        if (!found) {
          problems.push(`${theme}, ${wname}: no choice bar with Allow and No thanks`);
        } else {
          keep(await picture(v.page, `theme-bar-${theme}-${wname}`));
          judge(`${theme}, ${wname}, the bar`, theme, await found.box.evaluate(audit), true);
        }
        const link = await footerLink(v.page);
        if (!link) problems.push(`${theme}, ${wname}: the footer has no "Cookie choice" link`);
        else judge(`${theme}, ${wname}, the footer link`, theme, await link.evaluate(audit), false);
        await v.context.close();

        const desk = await openSettings(b, local, { viewport, colorScheme: theme });
        const tools = await markTools(desk.page);
        for (const tool of TOOLS) {
          if (!tools[tool.key].switch || !tools[tool.key].field) {
            problems.push(`${theme}, ${wname}, Settings: no ID field and switch for ${tool.name}`);
            continue;
          }
          const row = desk.page.locator(`[data-acc-row=${tool.key}]`);
          judge(
            `${theme}, ${wname}, Settings, ${tool.name}`,
            theme,
            await row.evaluate(audit),
            false,
          );
        }
        const ga = desk.page.locator("[data-acc-row=ga]");
        if ((await ga.count()) > 0) await ga.scrollIntoViewIfNeeded();
        keep(await picture(desk.page, `theme-settings-${theme}-${wname}`));
        await desk.context.close();
      }
    }
    if (problems.length > 0) throw new Fail(problems.join("; "));
    return `in light and dark themes at 1440 and 390 pixels the page and the bar follow the theme, the bar's and footer link's texts meet AA, its buttons stand out 3:1, and the Settings rows for the three tools meet AA with fields and switches at 3:1${pictures.length ? `; pictures: ${pictures.join(", ")}` : ""}`;
  },
);
