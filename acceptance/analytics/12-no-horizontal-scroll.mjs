// Criterion: "No horizontal scrollbar."
//
// Real surface: `bun run local` with all three tools turned on in the desk's
// Settings tab. At 320, 390 and 1440 pixels wide: three public pages with
// the choice bar shown (a new visitor), the same pages after the footer's
// "Cookie choice" link brings it back, and the desk's Settings tab. The
// bar must be shown where expected, and on every one the document must not
// be wider than the window (`scrollWidth` <= `clientWidth`), nor any
// element of the bar reach past the window's right edge.
import {
  answer,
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
  PAGES,
  PHONE,
  SMALL,
  TOOLS,
  visitor,
} from "./site.mjs";

const wide = () => {
  const d = document.documentElement;
  const vw = d.clientWidth;
  const out = [];
  if (d.scrollWidth > vw) out.push(`the page is ${d.scrollWidth}px wide in a ${vw}px window`);
  const barEl = document.querySelector("[data-acc-bar]");
  if (barEl) {
    for (const el of [barEl, ...barEl.querySelectorAll("*")]) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > vw + 0.5) {
        out.push(`the bar's ${el.tagName.toLowerCase()} reaches ${Math.round(r.right)}px`);
        break;
      }
    }
  }
  return out;
};

await check("a horizontal scrollbar with the bar or the Settings rows", async (local, b) => {
  await configure(b, local, { umami: IDS.umami, plausible: IDS.plausible, ga: IDS.ga });
  const problems = [];
  for (const [wname, viewport] of [
    ["320", SMALL],
    ["390", PHONE],
    ["1440", DESKTOP],
  ]) {
    const v = await visitor(b, local, { viewport });
    for (const path of PAGES) {
      await open(v.page, local, path);
      if (!(await markBar(v.page)))
        problems.push(`${wname}px, ${path}: no choice bar with Allow and No thanks`);
      problems.push(...(await v.page.evaluate(wide)).map((m) => `${wname}px, ${path}: ${m}`));
    }
    if (await markBar(v.page)) {
      await answer(v.page, "no");
      const link = await footerLink(v.page);
      if (!link) {
        problems.push(`${wname}px: the footer has no "Cookie choice" link`);
      } else {
        await link.click();
        await v.page.waitForTimeout(400);
        if (!(await markBar(v.page)))
          problems.push(`${wname}px: the footer link does not bring the bar back`);
        problems.push(
          ...(await v.page.evaluate(wide)).map((m) => `${wname}px, bar brought back: ${m}`),
        );
      }
    }
    await v.context.close();
    const desk = await openSettings(b, local, { viewport });
    const tools = await markTools(desk.page);
    for (const tool of TOOLS) {
      if (!tools[tool.key].switch || !tools[tool.key].field)
        problems.push(`${wname}px, Settings: no ID field and switch for ${tool.name}`);
    }
    problems.push(...(await desk.page.evaluate(wide)).map((m) => `${wname}px, Settings: ${m}`));
    await desk.context.close();
  }
  if (problems.length > 0) throw new Fail(problems.join("; "));
  return `at 320, 390 and 1440 pixels, ${PAGES.length} public pages with the choice bar (shown and brought back) and the desk's Settings tab are no wider than the window`;
});
