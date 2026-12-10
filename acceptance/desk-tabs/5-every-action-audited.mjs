// Criterion: "Every action writes an audit record; writes go to
// `apps/pipeline` through the internal call (#74)."
//
// Real surface: `bun run local` (the site calls the pipeline's desk actions
// in process, the internal call of local mode), fixture sources, the fake
// model, the review run's state seeded. In a browser, signed in, one action
// of each kind the tabs offer is done the way a person does it, going
// through a preview step where there is one:
// - Settings: change "Scan every" and save;
// - Settings: switch a source group off and save;
// - Verdicts: confirm the proposed verdict;
// - Topics: find a topic by its slug, rename it;
// - Corrections: correct a summary with a note and publish it.
// For each, read back from the content database: the change is stored, and
// the pipeline's audit log (`desk_audit`, written only by the pipeline's desk
// actions) gained a row for it, made after the action began, naming the
// editor.
import {
  browser,
  contentProblems,
  launch,
  openDesk,
  openTab,
  panel,
  S,
  seed,
  sql,
  submitThrough,
} from "./desk.mjs";

const SEND = "button:not([type=button]):not([type=reset]), input[type=submit]";
const failures = [];
const done = [];
const local = await launch("local");
const b = await browser();
try {
  const seeded = await seed(local);
  const audits = async () => await sql(local, "SELECT * FROM desk_audit ORDER BY id");
  const settingsNow = async () =>
    JSON.parse((await sql(local, "SELECT json FROM settings LIMIT 1"))[0].json);
  const { context, page } = await openDesk(b, local);

  /** Runs one action: `run` does it and returns whether it was stored. */
  async function action(name, tab, run) {
    await page.goto(`${local.site}/admin`, { waitUntil: "networkidle" });
    await openTab(page, tab);
    const missing = await contentProblems(page, tab, local, seeded);
    if (missing.length > 0) {
      failures.push(...missing.map((m) => `${name}: ${m}`));
      return;
    }
    const before = (await audits()).length;
    const started = Date.now() - 1000;
    let stored;
    try {
      stored = await run(panel(page));
    } catch (err) {
      failures.push(`${name}: ${err.message.split("\n")[0]}`);
      return;
    }
    if (!stored) {
      failures.push(`${name}: nothing was stored`);
      return;
    }
    const added = (await audits()).slice(before);
    if (added.length === 0) failures.push(`${name}: stored with no audit record`);
    else if (!added.every((a) => a.at >= started && a.editor && a.action)) {
      failures.push(`${name}: its audit record has no time, editor or action`);
    } else done.push(`${name} (${added.map((a) => a.action).join(", ")})`);
  }

  await action("change a setting", 0, async (p) => {
    const old = (await settingsNow()).runIntervalMinutes;
    const interval = p.getByLabel(S.ivL).first();
    if ((await interval.evaluate((e) => e.tagName)) === "SELECT") {
      const values = await interval.evaluate((e) => [...e.options].map((o) => o.value));
      await interval.selectOption(values.find((v) => v !== "" && v !== String(old)) ?? values[0]);
    } else await interval.fill(String(old === 30 ? 120 : 30));
    const save = p
      .locator("form")
      .filter({ has: interval })
      .locator(SEND)
      .filter({ hasText: S.save });
    if ((await save.count()) === 0) throw new Error(`no "${S.save}" button`);
    return (
      (await submitThrough(
        page,
        save.first(),
        async () => (await settingsNow()).runIntervalMinutes !== old,
      )) !== null
    );
  });

  await action("switch a source group off", 0, async (p) => {
    const group = (
      await sql(local, "SELECT id, name, enabled FROM source_groups WHERE enabled = 1 ORDER BY id")
    )[0];
    const changed = async () =>
      (await sql(local, "SELECT enabled FROM source_groups WHERE id = ?", group.id))[0].enabled !==
      group.enabled;
    const marked = await p.evaluate((el, gname) => {
      const sw = (r) => r.querySelector("input[type=checkbox], [role=switch]");
      const rows = [...el.querySelectorAll("*")].filter(
        (r) => r.innerText?.includes(gname) && sw(r),
      );
      const row = rows.find((r) => !rows.some((o) => o !== r && r.contains(o)));
      if (!row) return false;
      sw(row).setAttribute("data-desk-tabs-switch", "1");
      return true;
    }, group.name);
    if (!marked) throw new Error(`no switch for the group "${group.name}"`);
    const sw = p.locator("[data-desk-tabs-switch]");
    await Promise.all([page.waitForLoadState("networkidle"), sw.click()]);
    await page.waitForTimeout(300);
    if (await changed()) return true;
    const form = page.locator("form").filter({ has: sw });
    const send = form.locator(SEND);
    if ((await send.count()) === 0) throw new Error("the switch has no button that saves it");
    const save =
      (await send.filter({ hasText: S.save }).count()) > 0
        ? send.filter({ hasText: S.save })
        : send;
    return (await submitThrough(page, save.first(), changed)) !== null;
  });

  await action("confirm a verdict", 1, async (p) => {
    const confirm = p.getByRole("button", { name: /confirm/i }).first();
    const confirmed = async () =>
      (await sql(local, "SELECT count(*) AS n FROM verdicts WHERE status = 'confirmed'"))[0].n > 0;
    return (await submitThrough(page, confirm, confirmed)) !== null;
  });

  await action("rename a topic", 2, async (p) => {
    const count = async () => (await sql(local, "SELECT count(*) AS n FROM topic_edits"))[0].n;
    const before = await count();
    const find = p.locator("input[type=search], [role=searchbox], input[type=text]").first();
    await find.fill(seeded.test.slug);
    await Promise.all([page.waitForLoadState("networkidle"), find.press("Enter")]);
    await page.waitForTimeout(300);
    const rename = panel(page)
      .getByRole("button", { name: S.tp3, exact: true })
      .or(panel(page).getByRole("link", { name: S.tp3, exact: true }));
    if ((await rename.count()) === 0)
      throw new Error(`no "${S.tp3}" for the topic found by its slug`);
    const fieldsBefore = await panel(page).locator("input[type=text]:visible").count();
    await Promise.all([page.waitForLoadState("networkidle"), rename.first().click()]);
    await page.waitForTimeout(300);
    const fields = panel(page).locator("input[type=text]:visible, textarea:visible");
    const n = await fields.count();
    if (n === 0 || n < fieldsBefore) throw new Error("renaming offers no field for the new name");
    const NAME = `Desk-tabs acceptance name ${Date.now()}`;
    const field = fields.last();
    await field.fill(NAME);
    const send = page.locator("form").filter({ has: field }).locator(SEND);
    if ((await send.count()) === 0) throw new Error("the new name has no button that sends it");
    return (
      (await submitThrough(page, send.last(), async () => (await count()) > before, NAME)) !== null
    );
  });

  await action("publish a correction", 3, async (p) => {
    const count = async () => (await sql(local, "SELECT count(*) AS n FROM corrections"))[0].n;
    const before = await count();
    await p.getByLabel(S.fxA1).check();
    const NOTE = `Desk-tabs acceptance audit note ${Date.now()}.`;
    const area = p.locator("textarea:visible").first();
    await area.fill(NOTE);
    const send = p.locator("form").filter({ has: area }).locator(SEND);
    if ((await send.count()) === 0) throw new Error("the note has no button that publishes it");
    return (
      (await submitThrough(page, send.last(), async () => (await count()) > before, NOTE)) !== null
    );
  });
  await context.close();
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: desk actions and their audit records:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: each action done on the desk's tabs was stored by the pipeline with a new audit record: ${done.join("; ")}`,
);
