// Criterion: "Rows in one settings group have the same content height (44px)."
//
// Real surface: `bun run local` with fixture sources, the desk in a browser
// at 1440 pixels, the Settings tab opened by clicking it. The tab must first
// hold its rows (`contentProblems` in desk.mjs): scan frequency, the summary
// provider, and a switch and a minimum interval for every source group.
//
// A row is found from each control a person can set (a field, a choice, a
// switch; not a button): the nearest element around the control that also
// holds the control's name (its label, or what labels it), a label element
// itself not counted. A row inside another row counts as part of it. A group
// is the rows that share a parent. Content height is the row's height less
// its padding and border. Every row in every group must be 44px high (within
// 1px), so the rows of one group have the same content height.
import { browser, contentProblems, launch, openDesk, openTab, picture, seed } from "./desk.mjs";

const measure = (panelEl) => {
  const controls = [
    ...panelEl.querySelectorAll(
      "input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=image]), select, textarea, [role=switch], [role=combobox]",
    ),
  ].filter((c) => c.getClientRects().length > 0);
  const names = (c) => {
    const out = [...(c.labels ?? [])];
    for (const id of (c.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean)) {
      const el = document.getElementById(id);
      if (el) out.push(el);
    }
    return out;
  };
  const rows = new Set();
  let unnamed = 0;
  for (const c of controls) {
    const ns = names(c);
    if (ns.length === 0) {
      unnamed += 1;
      continue;
    }
    let a = c.parentElement;
    while (a && a !== panelEl && (a.tagName === "LABEL" || !ns.every((n) => a.contains(n)))) {
      a = a.parentElement;
    }
    if (a && a !== panelEl) rows.add(a);
  }
  const outer = [...rows].filter((r) => ![...rows].some((o) => o !== r && o.contains(r)));
  const groups = new Map();
  for (const r of outer) {
    const st = getComputedStyle(r);
    const px = (v) => Number.parseFloat(v) || 0;
    const h =
      r.getBoundingClientRect().height -
      px(st.paddingTop) -
      px(st.paddingBottom) -
      px(st.borderTopWidth) -
      px(st.borderBottomWidth);
    const name = (r.innerText || "").replace(/\s+/g, " ").trim().slice(0, 40);
    const g = r.parentElement;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push({ name, h: Math.round(h * 10) / 10 });
  }
  return { rows: outer.length, unnamed, groups: [...groups.values()] };
};

const failures = [];
let summary = "";
let shot = null;
const local = await launch("local");
const b = await browser();
try {
  const seeded = await seed(local);
  const { context, page } = await openDesk(b, local);
  const p = await openTab(page, 0);
  shot = await picture(page, "settings-rows");
  const missing = await contentProblems(page, 0, local, seeded);
  if (missing.length > 0) {
    failures.push(...missing);
  } else {
    const m = await p.evaluate(measure);
    if (m.rows < 3) failures.push(`only ${m.rows} settings rows found`);
    if (m.unnamed > 0) failures.push(`${m.unnamed} controls have no name, so no row`);
    let checked = 0;
    for (const rows of m.groups) {
      const off = rows.filter((r) => Math.abs(r.h - 44) > 1);
      checked += rows.length;
      if (off.length > 0) {
        failures.push(
          `a group of ${rows.length} rows has ${off.length} not 44px high: ${off
            .slice(0, 4)
            .map((r) => `"${r.name}" ${r.h}px`)
            .join(", ")}`,
        );
      }
    }
    summary = `${checked} rows in ${m.groups.length} groups`;
  }
  await context.close();
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(
    `FAIL: settings rows of one group are not all 44px high:\n- ${failures.join("\n- ")}`,
  );
  process.exit(1);
}
console.log(
  `PASS: on the desk's Settings tab at 1440px, ${summary} (scan frequency, the summary provider, every source group's switch and minimum interval) each have a 44px content height${shot ? `; picture: ${shot}` : ""}`,
);
