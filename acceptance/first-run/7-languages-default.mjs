// Criterion: "Output languages keep the default (English, Chinese,
// Japanese) and are changed in Settings; setup has no language step."
//
// Real surface: a fresh `bun run local` (fixture sources, the fake model
// driver, outbound connections refused), the desk opened for the first
// time. While the setup is shown it has exactly four steps (four looks:
// done, "Step n of 4", not yet), and no choice of the site's languages (no
// "Site languages", and no field or switch named Chinese or Japanese other
// than the desk's own language menu). The setup is gone through (summaries
// skipped); the settings then hold the languages en, zh and ja. In the
// desk's Settings tab, "Site languages" offers 中文 and 日本語, both on;
// 日本語 is switched off and "Save settings" pressed, and the settings then
// hold en and zh.
import {
  browser,
  goThrough,
  launch,
  openDesk,
  reopen,
  S,
  SHELL,
  setupProblems,
  sql,
  stepLooks,
  textOf,
} from "./setup.mjs";

const D = SHELL.en;
const failures = [];
const local = await launch({ driver: "fake" });
const b = await browser();
const languages = async () =>
  JSON.parse((await sql(local, "SELECT json FROM settings LIMIT 1"))[0]?.json ?? "{}").languages;

try {
  const { context, page } = await openDesk(b, local);
  const problems = await setupProblems(page);
  if (problems.length > 0) failures.push(...problems);
  else {
    const looks = await stepLooks(page);
    const count = await page.evaluate(
      ({ done, todo, now }) => {
        const t = (document.querySelector("main") ?? document.body).innerText;
        const n = (s) => t.split(s).length - 1;
        return (
          n(done) +
          n(todo) +
          [1, 2, 3, 4, 5, 6].filter((k) => t.includes(now.replace("2", String(k)))).length
        );
      },
      { done: S.done, todo: S.todo, now: S.now },
    );
    if (looks.some((l) => l === null) || count !== 4) {
      failures.push(
        `the setup does not show exactly four steps (looks ${JSON.stringify(looks)}, ${count} step labels)`,
      );
    }
    const text = await textOf(page.locator("main"));
    if (text.includes(D.lgL)) failures.push(`the setup shows "${D.lgL}"`);
    const languageFields = await page.evaluate(() => {
      const out = [];
      const main = document.querySelector("main") ?? document.body;
      for (const e of main.querySelectorAll("input, select, [role=switch], [role=checkbox]")) {
        if (e.closest("form")?.getAttribute("action")?.endsWith("/admin/language")) continue;
        if (e.getClientRects().length === 0) continue;
        const name =
          [...(e.labels ?? [])].map((l) => l.innerText).join(" ") +
          (e.getAttribute("aria-label") ?? "");
        const options = e.tagName === "SELECT" ? [...e.options].map((o) => o.text).join(" ") : "";
        if (
          /中文|日本語|Chinese|Japanese/.test(name + options) &&
          !/English.*中文.*日本語/.test(options)
        ) {
          out.push(name || options);
        }
      }
      return out;
    });
    if (languageFields.length > 0)
      failures.push(`the setup has a language choice: ${languageFields.join(", ")}`);

    await goThrough(page, local, { provider: "none" });
    const after = await languages();
    if (JSON.stringify(after) !== JSON.stringify(["en", "zh", "ja"])) {
      failures.push(`after the setup the languages are ${JSON.stringify(after)}, not en, zh, ja`);
    }

    await reopen(page, local);
    const zh = page.getByRole("checkbox", { name: "中文" });
    const ja = page.getByRole("checkbox", { name: "日本語" });
    if (
      !(await textOf(page.locator("main"))).includes(D.lgL) ||
      (await ja.count()) === 0 ||
      (await zh.count()) === 0
    ) {
      failures.push(`the desk's Settings has no "${D.lgL}" with 中文 and 日本語`);
    } else {
      if (!(await zh.first().isChecked()) || !(await ja.first().isChecked())) {
        failures.push(`"${D.lgL}" does not show 中文 and 日本語 on`);
      }
      await ja.first().uncheck();
      const button = page.getByRole("button", { name: D.save }).last();
      await Promise.all([page.waitForLoadState("networkidle"), button.click()]);
      await page.waitForTimeout(300);
      const changed = await languages();
      if (JSON.stringify(changed) !== JSON.stringify(["en", "zh"])) {
        failures.push(
          `switching 日本語 off in Settings left the languages ${JSON.stringify(changed)}`,
        );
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
  console.error(`FAIL: the output languages:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: the setup has four steps and no language choice; after it the languages are en, zh, ja; switching 日本語 off under "${D.lgL}" in Settings stored en, zh`,
);
