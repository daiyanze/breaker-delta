// Criterion: "Matches the boards at desktop and phone widths."
//
// Board 24 (design/boards/Admin2.dc.html) and the README of DeskTabs and
// TicketStub, on the real surface: `bun run local` with fixture sources, the
// review run's state and a summary provider seeded, the desk in a browser at
// 1440 and at 390 pixels wide, each tab opened by clicking it. Each tab must
// first hold its content (`contentProblems` in desk.mjs). What can be
// measured is checked; the rest is for a person, from the pictures saved in
// $ONUS_PICTURES (each tab at both widths).
// - Every tab: each field, choice and button is fully on screen and at
//   least 44px high.
// - Settings: at 1440, in each group of rows the controls are right-aligned
//   (their right edges within 2px) and right of the setting's name; the
//   "Save settings" button is filled dark.
// - Verdicts: the waiting test sits in a ticket stub, a 2px dashed frame,
//   and its text is in italics.
// - Topics: the field is labelled "Find a topic".
// - Corrections: the "Publish the correction" button is filled dark.
// - Scans: the first scan's "Done" is a badge with a frame.
import {
  browser,
  COLOUR_HELPERS,
  contentProblems,
  DESKTOP,
  launch,
  openDesk,
  openTab,
  PHONE,
  picture,
  S,
  seed,
  TABS,
} from "./desk.mjs";

const filledDark = new Function(
  "el",
  `${COLOUR_HELPERS} const c = rgba(getComputedStyle(el).backgroundColor); return !!c && c[3] > 0.5 && lum(c) < 0.2;`,
);

const failures = [];
const pictures = [];
const local = await launch("local");
const b = await browser();
try {
  const seeded = await seed(local);
  for (const [label, viewport] of [
    ["desktop", DESKTOP],
    ["phone", PHONE],
  ]) {
    const { context, page } = await openDesk(b, local, { viewport });
    for (let i = 0; i < 5; i++) {
      const name = TABS[i].name;
      const fail = (m) => failures.push(`${label} (${viewport.width}px), ${name}: ${m}`);
      const p = await openTab(page, i);
      const shot = await picture(page, `${label}-${name.toLowerCase()}`);
      if (shot) pictures.push(shot);
      const missing = await contentProblems(page, i, local, seeded);
      if (missing.length > 0) {
        for (const m of missing) fail(m.replace(`${name}: `, ""));
        continue;
      }
      const controls = await p.evaluate((el, width) => {
        const out = [];
        for (const c of el.querySelectorAll(
          "button, select, textarea, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), a.Button, [role=switch]",
        )) {
          const r = c.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const what = (c.innerText || c.getAttribute("aria-label") || c.name || c.tagName)
            .trim()
            .slice(0, 30);
          if (r.left < -0.5 || r.right > width + 0.5) out.push(`"${what}" is not fully on screen`);
          if (r.height < 43.5) out.push(`"${what}" is ${Math.round(r.height)}px high`);
        }
        return out;
      }, viewport.width);
      for (const m of controls.slice(0, 5)) fail(m);

      if (i === 0) {
        const save = p.getByRole("button", { name: S.save });
        if ((await save.count()) === 0 || !(await save.first().evaluate(filledDark))) {
          fail(`no "${S.save}" button filled dark`);
        }
        if (label === "desktop") {
          const off = await p.evaluate((el) => {
            const groups = new Map();
            for (const c of el.querySelectorAll("select, input[type=number], input[type=text]")) {
              const name = c.labels?.[0];
              if (!name || c.getClientRects().length === 0) continue;
              let row = c.parentElement;
              while (row && row !== el && (row.tagName === "LABEL" || !row.contains(name))) {
                row = row.parentElement;
              }
              if (!row || row === el) continue;
              const r = c.getBoundingClientRect();
              const n = name.getBoundingClientRect();
              const g = row.parentElement;
              if (!groups.has(g)) groups.set(g, []);
              groups.get(g).push({
                right: r.right,
                left: r.left,
                nameLeft: n.left,
                text: name.innerText.trim().slice(0, 30),
              });
            }
            const out = [];
            for (const rows of groups.values()) {
              const max = Math.max(...rows.map((r) => r.right));
              for (const r of rows) {
                if (max - r.right > 2) out.push(`"${r.text}"'s control is not right-aligned`);
                if (r.left <= r.nameLeft)
                  out.push(`"${r.text}"'s control is not right of its name`);
              }
            }
            return out;
          });
          for (const m of off.slice(0, 5)) fail(m);
        }
      } else if (i === 1) {
        const stub = await p.evaluate(
          (el, test) => {
            const hit = [...el.querySelectorAll("*")].filter((e) =>
              (e.innerText || "").includes(test),
            );
            const t = hit.find((e) => !hit.some((o) => o !== e && e.contains(o)));
            if (!t) return "the test is not shown";
            const italic = getComputedStyle(t).fontStyle === "italic";
            let framed = false;
            for (let e = t; e && e !== el.parentElement; e = e.parentElement) {
              const s = getComputedStyle(e);
              if (
                s.borderTopStyle === "dashed" &&
                Math.round(Number.parseFloat(s.borderTopWidth)) === 2
              ) {
                framed = true;
              }
            }
            return [
              italic ? null : "the test is not in italics",
              framed ? null : "the test is not in a 2px dashed ticket stub",
            ]
              .filter(Boolean)
              .join("; ");
          },
          seeded.test.criterion.trim().slice(0, 40),
        );
        if (stub) fail(stub);
      } else if (i === 2) {
        if ((await p.getByLabel(S.tpF).count()) === 0) fail(`no field labelled "${S.tpF}"`);
      } else if (i === 3) {
        const publish = p.getByRole("button", { name: S.fxB });
        if ((await publish.count()) === 0 || !(await publish.first().evaluate(filledDark))) {
          fail(`no "${S.fxB}" button filled dark`);
        }
      } else if (i === 4) {
        const badge = await p.evaluate((el, word) => {
          const hit = [...el.querySelectorAll("*")].filter(
            (e) => (e.innerText || "").trim() === word,
          );
          return hit.some((e) => Number.parseFloat(getComputedStyle(e).borderTopWidth) >= 1);
        }, S.rnD);
        if (!badge) fail(`"${S.rnD}" is not a framed badge`);
      }
    }
    await context.close();
  }
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: the desk's tabs do not match board 24:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: at 1440 and 390 pixels all five tabs hold board 24's content: 44px controls on screen, right-aligned settings, dark Save and Publish, the test in a dashed italic ticket stub, a labelled topic search, framed scan badges${pictures.length ? `; pictures: ${pictures.join(", ")}` : ""}`,
);
