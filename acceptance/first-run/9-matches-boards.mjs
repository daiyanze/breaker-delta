// Criterion: "Matches the boards at desktop and phone widths."
//
// Board 46 (design/boards/DeskSetup2.dc.html) on the real surface: a fresh
// `bun run local` (fixture sources, the fake model driver, outbound
// connections refused), the setup gone through to step 2 with a hosted
// provider picked, in a light browser at 1440 and at 390 pixels wide. What
// can be measured is checked; the rest is for a person, from the pictures
// saved in $ONUS_PICTURES (both widths).
// - The four steps are shown in order, top to bottom, each fully on screen.
// - Delta the cat is drawn (a labelled picture, role img) beside its line;
//   at 1440 it stands left of the steps, at 390 above them.
// - Every field, choice and button of the setup is fully on screen and at
//   least 44px high (a radio choice by its label).
// - "Save and continue" is filled dark.
import {
  browser,
  COLOUR_HELPERS,
  chooseProvider,
  DESKTOP,
  goThrough,
  HEADINGS,
  launch,
  openDesk,
  PHONE,
  picture,
  S,
  setupProblems,
} from "./setup.mjs";

const failures = [];
const pictures = [];
const local = await launch({ driver: "fake" });
const b = await browser();
try {
  let first = true;
  for (const [label, viewport] of [
    ["desktop", DESKTOP],
    ["phone", PHONE],
  ]) {
    const fail = (m) => failures.push(`${label} (${viewport.width}px): ${m}`);
    const { context, page } = await openDesk(b, local, { viewport });
    const problems = await setupProblems(page);
    if (problems.length > 0) {
      fail(problems[0]);
      await context.close();
      break;
    }
    if (first) await goThrough(page, local, { until: 2 });
    first = false;
    await chooseProvider(page, "hosted");
    const shot = await picture(page, `board-${label}`);
    if (shot) pictures.push(shot);
    const m = await page.evaluate(
      ({ headings, cat, save, width, helpers }) =>
        new Function(
          "headings",
          "cat",
          "save",
          "width",
          `${helpers}
          const norm = (s) => (s || "").replace(/\\s+/g, " ").trim();
          const shown = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
          const out = { problems: [] };
          const boxes = headings.map((h) => [...document.querySelectorAll("main *")].find((e) => shown(e) && norm(e.innerText) === h));
          boxes.forEach((e, i) => {
            if (!e) return out.problems.push("step " + (i + 1) + " is not shown");
            const r = e.getBoundingClientRect();
            if (r.left < -0.5 || r.right > width + 0.5) out.problems.push("step " + (i + 1) + "'s name is not fully on screen");
            if (i > 0 && boxes[i - 1] && boxes[i - 1].getBoundingClientRect().top >= r.top) out.problems.push("step " + (i + 1) + " is not below step " + i);
          });
          const line = [...document.querySelectorAll("main *")].find((e) => shown(e) && norm(e.innerText) === cat);
          const pics = [...document.querySelectorAll("main [role=img], main img[alt]")].filter((e) => shown(e) && (e.getAttribute("aria-label") || e.getAttribute("alt") || "").length > 0);
          if (!line) out.problems.push("the cat's line is not shown");
          else if (pics.length === 0) out.problems.push("no labelled picture of the cat");
          else {
            const l = line.getBoundingClientRect();
            const near = pics.map((p) => p.getBoundingClientRect()).filter((p) => Math.abs(p.top - l.top) < 600);
            if (near.length === 0) out.problems.push("no picture near the cat's line");
            else if (boxes[0]) {
              const s1 = boxes[0].getBoundingClientRect();
              const p = near[0];
              if (width >= 1000 && !(p.right <= s1.left + 1)) out.problems.push("at desktop the cat is not left of the steps");
              if (width < 600 && (!(p.bottom <= s1.top + 1) || p.right <= s1.left + 1)) out.problems.push("at phone width the cat is not above the steps");
            }
          }
          for (const c of document.querySelectorAll("main button, main select, main textarea, main input:not([type=hidden]):not([type=checkbox]):not([type=radio]), main [role=switch], main label:has(input[type=radio])")) {
            if (c.closest("form[action$='/admin/language']")) continue;
            const r = c.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            const what = norm(c.innerText || c.getAttribute("aria-label") || c.name || c.tagName).slice(0, 30);
            if (r.left < -0.5 || r.right > width + 0.5) out.problems.push('"' + what + '" is not fully on screen');
            if (r.height < 43.5) out.problems.push('"' + what + '" is ' + Math.round(r.height) + "px high");
          }
          const button = [...document.querySelectorAll("main button, main input[type=submit]")].find((e) => shown(e) && norm(e.innerText || e.value) === save);
          if (!button) out.problems.push('no "' + save + '" button');
          else {
            const c = rgba(getComputedStyle(button).backgroundColor);
            if (!c || c[3] < 0.5 || lum(c) >= 0.2) out.problems.push('"' + save + '" is not filled dark');
          }
          return out;`,
        )(headings, cat, save, width),
      {
        headings: HEADINGS("en"),
        cat: S.cat,
        save: S.save,
        width: viewport.width,
        helpers: COLOUR_HELPERS,
      },
    );
    for (const p of m.problems.slice(0, 8)) fail(p);
    await context.close();
  }
} catch (err) {
  failures.push(err instanceof Error ? err.message : String(err));
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: the setup against board 46:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: at 1440 and 390 pixels the setup shows its four steps in order on screen, the cat drawn beside its line (left of the steps, then above them), every control at least 44px high and on screen, "${S.save}" filled dark${pictures.length ? `; pictures: ${pictures.join(", ")}` : ""}`,
);
