// Criterion: "All four choices can be changed later in Settings."
//
// Real surface: a fresh `bun run local` (fixture sources, the fake model
// driver, outbound connections refused, the desk open to this machine), the
// whole setup gone through as a person does (summaries skipped, the starter
// groups kept, the first scan run). Then the desk's Settings tab, as a
// person opens it, must offer each of the four choices:
// 1. who can open the desk: the control "Who can open the desk", showing
//    the method in use ("Only this machine, no sign-in");
// 2. who writes the summaries: under "Who writes the summaries", a control
//    to change it (a provider choice, or "Add a provider" / "Edit");
// 3. which sources to read: a switch for every source group; one is
//    switched off and "Save settings" pressed, and the content database
//    then has that group off;
// 4. the scans: "Scan every"; another interval is picked and saved, and the
//    settings then hold it.
import {
  browser,
  goThrough,
  launch,
  openDesk,
  picture,
  reopen,
  S,
  SHELL,
  setupProblems,
  setupShown,
  sql,
  textOf,
} from "./setup.mjs";

const D = SHELL.en;
const failures = [];
let shot = null;
const local = await launch({ driver: "fake" });
const b = await browser();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Clicks "Save settings"; if a preview step shows, sends it on once more. */
async function save(page, done) {
  for (let i = 0; i < 2; i++) {
    const button = page.getByRole("button", { name: D.save }).last();
    if ((await button.count()) === 0) return false;
    await Promise.all([page.waitForLoadState("networkidle"), button.click()]);
    await page.waitForTimeout(300);
    if (await done()) return true;
  }
  return false;
}

try {
  const { context, page } = await openDesk(b, local);
  const problems = await setupProblems(page);
  if (problems.length > 0) failures.push(...problems);
  else {
    await goThrough(page, local, { provider: "none" });
    await reopen(page, local);
    if (await setupShown(page))
      failures.push("after the setup ended the desk still shows the setup");
    const settingsTab = page.getByRole("tab", { name: new RegExp(`^${esc(D.t1)}`) });
    if ((await settingsTab.count()) > 0) {
      await Promise.all([page.waitForLoadState("networkidle"), settingsTab.first().click()]);
    }
    shot = await picture(page, "settings-after-setup");
    const text = await textOf(page.locator("main"));

    // 1. Who can open the desk.
    const access = page.getByLabel(D.acL, { exact: true });
    const accessGroup = page
      .getByRole("radiogroup", { name: D.acL })
      .or(page.getByRole("group", { name: D.acL }));
    if (
      (await access.count()) > 0 &&
      (await access.first().evaluate((e) => e.tagName)) === "SELECT"
    ) {
      const picked = await access.first().evaluate((e) => e.options[e.selectedIndex]?.text ?? "");
      if (!picked.includes(D.ac1)) failures.push(`"${D.acL}" shows "${picked}", not "${D.ac1}"`);
    } else if ((await accessGroup.count()) > 0) {
      const checked = accessGroup.first().getByRole("radio", { checked: true });
      const name =
        (await checked.count()) > 0 ? await textOf(checked.first().locator("xpath=..")) : "";
      if (!name.includes(D.ac1)) failures.push(`"${D.acL}" does not have "${D.ac1}" picked`);
    } else failures.push(`Settings has no control "${D.acL}"`);

    // 2. Who writes the summaries.
    if (!text.includes(D.pvT)) failures.push(`Settings has no "${D.pvT}"`);
    else {
      const ways = await page.evaluate(
        ({ none, loc, add, edit }) => {
          const norm = (t) => (t || "").replace(/\s+/g, " ").trim();
          const shown = (e) => e.getClientRects().length > 0 && !e.disabled;
          const named = (e) =>
            norm(
              e.innerText ||
                e.value ||
                e.getAttribute("aria-label") ||
                [...(e.labels ?? [])].map((l) => l.innerText).join(" "),
            );
          const main = document.querySelector("main");
          const out = [];
          for (const e of main.querySelectorAll("button, a, input[type=submit], [role=button]")) {
            if (shown(e) && [add, edit].includes(named(e))) out.push(named(e));
          }
          for (const e of main.querySelectorAll("input[type=radio], option")) {
            const n = e.tagName === "OPTION" ? norm(e.text) : named(e);
            if ((e.tagName === "OPTION" || shown(e)) && (n.includes(none) || n.includes(loc)))
              out.push(n);
          }
          return out;
        },
        { none: S.none, loc: S.loc, add: D.add, edit: D.edit },
      );
      if (ways.length === 0) {
        failures.push(
          `under "${D.pvT}" Settings offers no way to change it (no provider choice, "${D.add}" or "${D.edit}")`,
        );
      }
    }

    // 3. Which sources to read: switch one group off and save.
    const groups = await sql(local, "SELECT id, name, enabled FROM source_groups ORDER BY id");
    const on = groups.filter((g) => g.enabled === 1 || g.enabled === true);
    if (groups.length === 0) failures.push("the content database has no source groups");
    const switches = [];
    for (const g of groups) {
      const s = page
        .getByRole("checkbox", { name: new RegExp(esc(g.name)) })
        .or(page.getByRole("switch", { name: new RegExp(esc(g.name)) }));
      if ((await s.count()) === 0)
        failures.push(`Settings has no switch for the group "${g.name}"`);
      else switches.push([g, s.first()]);
    }
    const target = switches.find(([g]) => on.includes(g));
    if (target) {
      const [g, s] = target;
      await s.uncheck();
      const off = async () =>
        (await sql(local, "SELECT enabled FROM source_groups WHERE id = ?", g.id))[0]?.enabled ===
        0;
      if (!(await save(page, off)))
        failures.push(`switching "${g.name}" off in Settings and saving did not store it`);
    } else if (switches.length > 0) failures.push("no source group was on after the setup");

    // 4. Scans: pick another interval and save.
    await reopen(page, local);
    const interval = page.getByLabel(D.ivL, { exact: false });
    if ((await interval.count()) === 0) failures.push(`Settings has no "${D.ivL}"`);
    else {
      const read = async () =>
        JSON.parse((await sql(local, "SELECT json FROM settings LIMIT 1"))[0]?.json ?? "{}")
          .runIntervalMinutes;
      const old = await read();
      const field = interval.first();
      if ((await field.evaluate((e) => e.tagName)) === "SELECT") {
        const values = await field.evaluate((e) => [...e.options].map((o) => o.value));
        await field.selectOption(
          values.find((v) => v !== "" && v !== String(old)) ?? values.at(-1),
        );
      } else await field.fill(String(old === 30 ? 120 : 30));
      if (!(await save(page, async () => (await read()) !== old))) {
        failures.push(`changing "${D.ivL}" in Settings and saving did not store it`);
      }
    }
  }
  await context.close();
} catch (err) {
  failures.push(err instanceof Error ? err.message : String(err));
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: changing the setup's choices in Settings:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: after the setup, Settings shows "${D.acL}" with the method in use, offers a way to change "${D.pvT}", switched a source group off and changed "${D.ivL}", both read back from the database${shot ? `; picture: ${shot}` : ""}`,
);
