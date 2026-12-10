// Criterion: "The bar covers no content and has no overlay."
//
// Real surface: `bun run local` with Google Analytics turned on in the desk's
// Settings tab; a new visitor at 1440 and at 390 pixels wide, on the front
// page and the about page, with the bar shown:
// - no overlay: no modal (`aria-modal`, an open modal dialog), the page is
//   not made inert, nothing fixed outside the bar covers a quarter of the
//   window or more, and points across the window above the bar hit the page
//   itself, not the bar or a layer over the page;
// - the page still scrolls: scrolling moves it, and its overflow is not
//   hidden;
// - it covers no content: scrolled to the very end, no text or control of
//   the page outside the bar lies under the bar, so every part of the page
//   can be brought into view;
// - the bar takes less than a third of the window's height.
// Pictures of the bar at each width go to $ONUS_PICTURES.
import {
  check,
  configure,
  DESKTOP,
  Fail,
  IDS,
  markBar,
  open,
  PHONE,
  picture,
  visitor,
} from "./site.mjs";

const audit = () => {
  const out = [];
  const barEl = document.querySelector("[data-acc-bar]");
  const br = barEl.getBoundingClientRect();
  const vw = innerWidth;
  const vh = innerHeight;
  if (br.height > vh / 3)
    out.push(`the bar is ${Math.round(br.height)}px high, over a third of the window (${vh}px)`);
  if (document.querySelector("[aria-modal=true]")) out.push("an element is aria-modal");
  try {
    if (document.querySelector(":modal")) out.push("a modal dialog is open");
  } catch {}
  if (document.querySelector("body[inert], main[inert], main [inert]"))
    out.push("the page is made inert");
  for (const el of document.querySelectorAll("body *")) {
    if (barEl.contains(el) || el.contains(barEl)) continue;
    const st = getComputedStyle(el);
    if (
      st.position !== "fixed" ||
      st.display === "none" ||
      st.visibility === "hidden" ||
      Number(st.opacity) === 0
    )
      continue;
    const r = el.getBoundingClientRect();
    const w = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
    const h = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
    if (w * h >= (vw * vh) / 4)
      out.push(`a fixed layer covers ${Math.round((100 * w * h) / (vw * vh))}% of the window`);
  }
  const top = Math.min(br.top, vh);
  for (const fy of [0.25, 0.5, 0.75]) {
    for (const fx of [0.25, 0.5, 0.75]) {
      const y = top * fy;
      const x = vw * fx;
      const hit = document.elementFromPoint(x, y);
      if (!hit) continue;
      if (barEl.contains(hit))
        out.push(`point (${Math.round(x)}, ${Math.round(y)}) above the bar hits the bar`);
      for (let e = hit; e && e !== document.body; e = e.parentElement) {
        const st = getComputedStyle(e);
        const r = e.getBoundingClientRect();
        if (st.position === "fixed" && r.width * r.height >= (vw * vh) / 4) {
          out.push(`point (${Math.round(x)}, ${Math.round(y)}) hits a layer over the page`);
          break;
        }
      }
    }
  }
  const ov = [
    getComputedStyle(document.documentElement).overflowY,
    getComputedStyle(document.body).overflowY,
  ];
  if (ov.includes("hidden") || ov.includes("clip"))
    out.push(`the page's overflow is ${ov.join("/")}`);
  return out;
};

const underBar = () => {
  const barEl = document.querySelector("[data-acc-bar]");
  const br = barEl.getBoundingClientRect();
  const out = [];
  for (const el of document.querySelectorAll("body *")) {
    if (barEl.contains(el) || el.contains(barEl)) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() !== "");
    const control = el.matches("a, button, input, select, textarea");
    if (!own && !control) continue;
    const st = getComputedStyle(el);
    if (st.visibility !== "visible" || st.display === "none") continue;
    if (el.closest("[hidden], [aria-hidden=true]")) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const x = Math.max(0, Math.min(r.right, br.right) - Math.max(r.left, br.left));
    const y = Math.max(0, Math.min(r.bottom, br.bottom) - Math.max(r.top, br.top));
    if (x > 1 && y > 1)
      out.push((el.innerText || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 30));
  }
  return out;
};

await check("the bar covering content or laying an overlay", async (local, b) => {
  await configure(b, local, { ga: IDS.ga });
  const problems = [];
  const pictures = [];
  for (const [wname, viewport] of [
    ["desktop", DESKTOP],
    ["phone", PHONE],
  ]) {
    for (const path of ["/", "/about"]) {
      const v = await visitor(b, local, { viewport });
      await open(v.page, local, path);
      const found = await markBar(v.page);
      const where = `${wname}, ${path}`;
      if (!found) {
        problems.push(`${where}: no choice bar with Allow and No thanks`);
        await v.context.close();
        continue;
      }
      if (path === "/") {
        const shot = await picture(v.page, `bar-${wname}`);
        if (shot) pictures.push(shot);
      }
      problems.push(...(await v.page.evaluate(audit)).map((m) => `${where}: ${m}`));
      const before = await v.page.evaluate(() => scrollY);
      await v.page.mouse.wheel(0, 400);
      await v.page.waitForTimeout(300);
      const after = await v.page.evaluate(() => scrollY);
      const tall = await v.page.evaluate(
        () => document.documentElement.scrollHeight > innerHeight + 10,
      );
      if (tall && after === before)
        problems.push(`${where}: the page does not scroll with the bar shown`);
      await v.page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await v.page.waitForTimeout(300);
      const hidden = await v.page.evaluate(underBar);
      if (hidden.length > 0) {
        problems.push(
          `${where}: scrolled to the end, ${hidden.length} items lie under the bar, e.g. ${hidden.slice(0, 4).join(" | ")}`,
        );
      }
      await v.context.close();
    }
  }
  if (problems.length > 0) throw new Fail(problems.join("; "));
  return `at 1440 and 390 pixels on two pages the bar has no overlay or modal, leaves the page clickable and scrolling, hides nothing at the end of the page and is under a third of the window high${pictures.length ? `; pictures: ${pictures.join(", ")}` : ""}`;
});
