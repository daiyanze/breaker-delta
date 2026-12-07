// Criterion (#156): "Correct in light and dark themes." Here: the
// "Subscribers" block with a paused reader found and "Resume sending"
// showing.
//
// Real surface: local mode (desk.mjs), one reader paused after 3 bounces.
// The desk in a browser with the system set to light and then dark (the
// site follows the system's theme), at 1440 and at 390 pixels, the Mail tab
// opened by clicking it, the reader found with "Find". Then:
// - "Resume sending" is there and can be seen (not hidden, not transparent,
//   inside the window's width);
// - the page turns light or dark with the theme;
// - every piece of visible text of "Subscribers", the button's included,
//   reads against what is behind it with WCAG AA contrast (4.5:1, or 3:1
//   for large text);
// - the button can be told from the page: its frame or its fill differs
//   from what is around it by at least 3:1, or it is a text button whose
//   words meet AA (WCAG 1.4.11).
// Pictures of the tab in both themes go to $ONUS_PICTURES for a person to
// judge.
import {
  address,
  browser,
  COLOUR_HELPERS,
  DESKTOP,
  fail,
  findPerson,
  launch,
  main,
  markBlocks,
  openDesk,
  openMail,
  PHONE,
  pause,
  picture,
  RESUME,
  resumeButton,
} from "./desk.mjs";

const audit = new Function(
  "unused",
  `${COLOUR_HELPERS}
  const out = { page: lum(behind(document.body)), low: [] };
  for (const el of document.querySelectorAll('[data-bd-in="sb"], [data-bd-in="sb"] *')) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() !== "");
    if (!own) continue;
    if (el.closest("[disabled], [aria-disabled=true], [hidden], svg")) continue;
    const st = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (st.visibility !== "visible" || Number(st.opacity) < 0.1 || r.width < 1 || r.height < 1) continue;
    const fg = rgba(st.color);
    if (!fg) continue;
    const size = parseFloat(st.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(st.fontWeight) >= 700);
    const ratio = contrast(fg, behind(el));
    if (ratio < (large ? 3 : 4.5)) {
      out.low.push((el.innerText || "").trim().replace(/\\s+/g, " ").slice(0, 40) + " (" + ratio.toFixed(2) + ":1)");
    }
  }
  return out;`,
);

const seen = new Function(
  "el",
  `${COLOUR_HELPERS}
  const st = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  if (st.visibility !== "visible" || Number(st.opacity) < 0.5 || r.width < 1 || r.height < 1) return "hidden";
  if (r.left < 0 || r.right > document.documentElement.clientWidth) return "outside the window";
  const around = behind(el.parentElement);
  const fill = rgba(st.backgroundColor);
  const border = rgba(st.borderTopColor);
  const bw = parseFloat(st.borderTopWidth) || 0;
  const fg = rgba(st.color);
  const framed = (bw > 0 && border && contrast(border, around) >= 3) ||
    (fill && fill[3] > 0.5 && contrast(fill, around) >= 3);
  const words = fg && contrast(fg, behind(el)) >= 4.5;
  return framed || words ? "" : "cannot be told from the page";`,
);

await main(async () => {
  const local = await launch();
  const reader = address("themes");
  pause(local, local.addSubscriber(reader));
  const b = await browser();
  const failures = [];
  const pictures = [];
  for (const theme of ["light", "dark"]) {
    for (const [size, viewport] of [
      ["desktop", DESKTOP],
      ["phone", PHONE],
    ]) {
      const where = `${theme}, ${size}`;
      const { context, page } = await openDesk(b, local, { colorScheme: theme, viewport });
      await openMail(page);
      await findPerson(page, reader);
      const resume = await resumeButton(page);
      if ((await resume.count()) > 0) await resume.scrollIntoViewIfNeeded();
      const shot = await picture(page, `${theme}-${size}`);
      if (shot) pictures.push(shot);
      if ((await resume.count()) === 0) {
        failures.push(`${where}: no "${RESUME.en}" button`);
        await context.close();
        continue;
      }
      const why = await resume.evaluate(seen);
      if (why !== "") failures.push(`${where}: "${RESUME.en}" ${why}`);
      await markBlocks(page);
      const r = await page.evaluate(audit);
      if (theme === "light" ? r.page < 0.5 : r.page > 0.1)
        failures.push(`${where}: the page is not ${theme} (luminance ${r.page.toFixed(2)})`);
      if (r.low.length > 0)
        failures.push(
          `${where}: ${r.low.length} texts below AA contrast, e.g. ${r.low.slice(0, 4).join("; ")}`,
        );
      await context.close();
    }
  }
  if (failures.length > 0)
    fail(`"${RESUME.en}" in light and dark themes:\n- ${failures.join("\n- ")}`);
  return `PASS: in light and dark themes, at 1440 and 390 pixels, "${RESUME.en}" shows and stands out, the page follows the theme and every text of "Subscribers" meets AA contrast${pictures.length ? `; pictures: ${pictures.join(", ")}` : ""}`;
});
