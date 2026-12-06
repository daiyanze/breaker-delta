// Criterion: "When the key test fails, setup stays on that step and says why."
//
// Real surface: a fresh `bun run local` (fixture sources, no fake model
// driver, every outbound connection refused by a dead proxy, so a hosted
// provider never answers), the desk opened for the first time in a browser.
// Step 1 is gone through as configured; on step 2 ("Who writes the
// summaries") a hosted provider is picked and a made-up key typed, then the
// key is tested ("Test the key again" when the step has it) and "Save and
// continue" is pressed. After that, and again after reopening the desk:
// - step 2 is still the step in progress ("Step 2 of 4") and steps 3 and 4
//   are not done;
// - the step does not say the key works (the approved "ok" sentence);
// - the step shows a sentence it did not show before the test (the reason),
//   which is neither the made-up key nor any approved text the step showed
//   before.
import { randomBytes } from "node:crypto";
import {
  browser,
  chooseProvider,
  goOn,
  goThrough,
  launch,
  nowLabel,
  openDesk,
  picture,
  reopen,
  S,
  setupProblems,
  stepLocator,
  stepLooks,
  textOf,
} from "./setup.mjs";

const failures = [];
let shot = null;
let reason = "";
const key = `sk-ant-made-up-${randomBytes(16).toString("hex")}`;
const local = await launch({ driver: null });
const b = await browser();
try {
  const { context, page } = await openDesk(b, local);
  const problems = await setupProblems(page);
  if (problems.length > 0) failures.push(...problems);
  else {
    await goThrough(page, local, { until: 2 });
    let box = await stepLocator(page, 2);
    await chooseProvider(page, "hosted");
    box = await stepLocator(page, 2);
    const field = box.getByLabel(S.key);
    if ((await field.count()) === 0) failures.push(`step 2 has no field labelled "${S.key}"`);
    else {
      await field.first().fill(key);
      const before = await textOf(box);
      // Test the key: its own button when the step has one, else saving tests it.
      const tested = await goOn(page, 2, "en", [S.test]);
      if (!tested) await goOn(page, 2, "en", [S.save]);
      shot = await picture(page, "key-test-failed");
      box = await stepLocator(page, 2);
      const after = box === null ? "" : await textOf(box);
      const looks = await stepLooks(page);
      if (looks[1] !== "now") {
        failures.push(
          `after the failed key test step 2 does not show "${nowLabel(2)}" (looks: ${JSON.stringify(looks)})`,
        );
      }
      if (looks[2] === "done" || looks[3] === "done") failures.push("a later step shows done");
      if (after.includes(S.ok)) failures.push(`the step says the key works ("${S.ok}")`);
      // The reason: text the step did not show before, other than the key.
      // Approved texts (buttons, labels) are not a reason, even when new.
      let rest = after;
      for (const v of Object.values(S).sort((x, y) => y.length - x.length)) {
        if (v.trim() !== "") rest = rest.split(v.trim()).join(" ");
      }
      const fresh = rest
        .split(/(?<=[.!?。！？])\s*/)
        .map((x) => x.trim())
        .filter((x) => x.length >= 8 && !before.includes(x) && !x.includes(key));
      if (fresh.length === 0)
        failures.push("the step shows no new sentence saying why the test failed");
      else reason = fresh.join(" ").slice(0, 120);
      if (tested && box !== null) {
        // Pressing on anyway must not leave the step either.
        await goOn(page, 2, "en", [S.save]);
        const again = await stepLooks(page);
        if (again[1] !== "now")
          failures.push(
            `"${S.save}" with the failed key left step 2 (looks: ${JSON.stringify(again)})`,
          );
      }
      await reopen(page, local);
      const reopened = await stepLooks(page);
      if (reopened[1] !== "now" || reopened[2] === "done") {
        failures.push(`reopened, the desk is not on step 2 (looks: ${JSON.stringify(reopened)})`);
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
  console.error(`FAIL: a failed key test:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: with a hosted provider that cannot be reached and a made-up key, setup stays on step 2 ("${nowLabel(2)}", also after reopening), never says the key works, and says why: "${reason}"${shot ? `; picture: ${shot}` : ""}`,
);
