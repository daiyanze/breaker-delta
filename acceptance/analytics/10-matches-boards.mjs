// Criterion: "Matches the boards at desktop and phone widths."
//
// Real surface: `bun run local` with all three tools turned on in the desk's
// Settings tab; a new visitor at 1440 and 390 pixels wide. What board 48
// (Consent2) draws and can be measured:
// - the bar is a region announced as "Cookie choice" holding both buttons,
//   at the bottom of the window (its bottom edge on the window's), across
//   the full width, with a rule along its top;
// - Allow and No thanks are side by side, the same size (to a pixel) and
//   the same style (fill, text colour, frame, type size and weight), at
//   least 44 pixels high;
// - the bar links to the privacy page;
// - from the top of the page, the bar is the next stop after the skip link
//   when tabbing;
// - the footer's "Cookie choice" link names the current answer: its text
//   differs between not asked, allowed and declined.
// Board 24 (Admin2) as far as this request goes: at both widths the
// Settings tab shows each tool's name, ID field and switch inside the
// window. The rest of the likeness is for a person: pictures of the bar,
// the footer and the Settings tab at both widths go to $ONUS_PICTURES.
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
  PHONE,
  picture,
  TOOLS,
  visitor,
} from "./site.mjs";

const measure = () => {
  const out = [];
  const barEl = document.querySelector("[data-acc-bar]");
  const a = document.querySelector("[data-acc-allow]");
  const n = document.querySelector("[data-acc-no]");
  const vw = document.documentElement.clientWidth;
  const vh = innerHeight;
  const region = a.closest(
    "[role=region], section[aria-label], section[aria-labelledby], aside[aria-label], aside[aria-labelledby], [role=dialog]",
  );
  const label = region
    ? region.getAttribute("aria-label") ||
      (region.getAttribute("aria-labelledby") || "")
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.innerText || "")
        .join(" ")
    : "";
  if (!region || !region.contains(n) || !/cookie choice/i.test(label))
    out.push(
      `the bar is not a region announced as "Cookie choice" (found: ${region ? `"${label}"` : "none"})`,
    );
  const br = barEl.getBoundingClientRect();
  if (Math.abs(br.bottom - vh) > 2)
    out.push(
      `the bar's bottom is at ${Math.round(br.bottom)}px, not the window's bottom (${vh}px)`,
    );
  if (br.left > 1 || br.right < vw - 1)
    out.push(
      `the bar spans ${Math.round(br.left)}-${Math.round(br.right)}px, not the window's width (${vw}px)`,
    );
  const tops = [barEl, ...barEl.querySelectorAll("*")].filter((e) => {
    const r = e.getBoundingClientRect();
    return Math.abs(r.top - br.top) < 2 && r.width >= br.width * 0.9;
  });
  if (
    !tops.some(
      (e) =>
        parseFloat(getComputedStyle(e).borderTopWidth) >= 2 &&
        getComputedStyle(e).borderTopStyle !== "none",
    )
  ) {
    out.push("the bar has no rule along its top");
  }
  const ra = a.getBoundingClientRect();
  const rn = n.getBoundingClientRect();
  if (Math.abs(ra.width - rn.width) > 1 || Math.abs(ra.height - rn.height) > 1) {
    out.push(
      `the buttons differ in size: Allow ${Math.round(ra.width)}x${Math.round(ra.height)}, No thanks ${Math.round(rn.width)}x${Math.round(rn.height)}`,
    );
  }
  if (Math.abs(ra.top - rn.top) > 2) out.push("the buttons are not side by side");
  if (Math.min(ra.height, rn.height) < 44)
    out.push(`the buttons are ${Math.round(Math.min(ra.height, rn.height))}px high, under 44`);
  const sa = getComputedStyle(a);
  const sn = getComputedStyle(n);
  for (const p of [
    "backgroundColor",
    "color",
    "borderTopColor",
    "borderTopWidth",
    "borderTopStyle",
    "fontSize",
    "fontWeight",
    "fontFamily",
  ]) {
    if (sa[p] !== sn[p]) out.push(`the buttons differ in ${p}: ${sa[p]} / ${sn[p]}`);
  }
  if (
    ![...barEl.querySelectorAll("a[href]")].some((l) =>
      new URL(l.href).pathname.replace(/\/$/, "").endsWith("/privacy"),
    )
  ) {
    out.push("the bar has no link to the privacy page");
  }
  return out;
};

await check(
  "the bar, the footer link and the Settings rows against the boards",
  async (local, b) => {
    await configure(b, local, { umami: IDS.umami, plausible: IDS.plausible, ga: IDS.ga });
    const problems = [];
    const pictures = [];
    const keep = (p) => p && pictures.push(p);
    for (const [wname, viewport] of [
      ["desktop", DESKTOP],
      ["phone", PHONE],
    ]) {
      const v = await visitor(b, local, { viewport });
      await open(v.page, local, "/");
      const found = await markBar(v.page);
      if (!found) {
        problems.push(`${wname}: no choice bar with Allow and No thanks`);
      } else {
        keep(await picture(v.page, `boards-bar-${wname}`));
        problems.push(...(await v.page.evaluate(measure)).map((m) => `${wname}: ${m}`));
        await v.page.evaluate(() => {
          document.activeElement?.blur();
          scrollTo(0, 0);
        });
        await v.page.keyboard.press("Tab");
        const first = await v.page.evaluate(() => {
          const el = document.activeElement;
          const href = el?.getAttribute("href") || "";
          return href.startsWith("#") && !el.closest("[data-acc-bar]");
        });
        await v.page.keyboard.press("Tab");
        const second = await v.page.evaluate(() =>
          Boolean(document.activeElement?.closest("[data-acc-bar]")),
        );
        if (!first || !second)
          problems.push(
            `${wname}: tabbing from the top does not reach the bar right after the skip link`,
          );
      }
      const texts = [];
      const link0 = await footerLink(v.page);
      if (!link0) {
        problems.push(`${wname}: the footer has no "Cookie choice" link`);
      } else {
        texts.push((await link0.innerText()).trim());
        for (const which of ["allow", "no"]) {
          if (!(await markBar(v.page))) {
            const l = await footerLink(v.page);
            if (l) await l.click();
            await v.page.waitForTimeout(400);
          }
          if (!(await markBar(v.page))) {
            problems.push(`${wname}: the footer link does not bring the bar back`);
            break;
          }
          await answer(v.page, which);
          await open(v.page, local, "/about");
          const l = await footerLink(v.page);
          texts.push(l ? (await l.innerText()).trim() : "");
          if (which === "allow" && l) {
            await l.scrollIntoViewIfNeeded();
            keep(await picture(v.page, `boards-footer-${wname}`));
          }
        }
        if (new Set(texts).size < 3)
          problems.push(
            `${wname}: the footer link does not name the current answer (texts: ${texts.map((t) => `"${t}"`).join(", ")})`,
          );
      }
      await v.context.close();

      const desk = await openSettings(b, local, { viewport });
      const tools = await markTools(desk.page);
      for (const tool of TOOLS) {
        if (!tools[tool.key].switch || !tools[tool.key].field) {
          problems.push(`${wname}, Settings: no ID field and switch for ${tool.name}`);
          continue;
        }
        const inside = await desk.page.evaluate((key) => {
          const vw = document.documentElement.clientWidth;
          return ["switch", "field"].every((k) => {
            const el = document.querySelector(`[data-acc-${k}=${key}]`);
            const r = (
              el.closest("label") && el.getBoundingClientRect().width < 2 ? el.closest("label") : el
            ).getBoundingClientRect();
            return r.left >= 0 && r.right <= vw + 0.5;
          });
        }, tool.key);
        if (!inside)
          problems.push(
            `${wname}, Settings: ${tool.name}'s field or switch reaches outside the window`,
          );
      }
      const row = desk.page.locator("[data-acc-row=ga]");
      if ((await row.count()) > 0) await row.scrollIntoViewIfNeeded();
      keep(await picture(desk.page, `boards-settings-${wname}`));
      await desk.context.close();
    }
    if (problems.length > 0) throw new Fail(problems.join("; "));
    return `at 1440 and 390 pixels the bar is a full-width "Cookie choice" region at the window's bottom with a top rule, two equal buttons of one style, a privacy link and the place after the skip link; the footer link names the answer; Settings shows each tool's field and switch${pictures.length ? `; pictures: ${pictures.join(", ")}` : ""}`;
  },
);
