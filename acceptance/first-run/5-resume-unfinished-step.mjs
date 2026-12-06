// Criterion: "Closing the page midway and reopening returns to the
// unfinished step."
//
// Real surface: a fresh `bun run local` (fixture sources, the fake model
// driver, outbound connections refused), the desk opened for the first time
// in a browser. Steps 1 and 2 are gone through as a person does (summaries
// skipped), so step 3 is the step in progress, and the page is closed with
// step 3 untouched. In a new browser (no cookies, no history) the desk is
// opened again at /admin: it shows the setup with steps 1 and 2 done, step 3
// in progress ("Step 3 of 4") and step 4 not started; and no scan has
// ended meanwhile.
import {
  browser,
  endedRuns,
  goThrough,
  launch,
  nowLabel,
  openDesk,
  picture,
  S,
  setupProblems,
  stepLooks,
} from "./setup.mjs";

const failures = [];
let shot = null;
let before = null;
const local = await launch({ driver: "fake" });
const b = await browser();
try {
  const first = await openDesk(b, local);
  const problems = await setupProblems(first.page);
  if (problems.length > 0) failures.push(...problems);
  else {
    await goThrough(first.page, local, { until: 3 });
    before = await stepLooks(first.page);
    if (JSON.stringify(before) !== JSON.stringify(["done", "done", "now", "todo"])) {
      failures.push(
        `midway, the steps look ${JSON.stringify(before)}, not done, done, "${nowLabel(3)}", "${S.todo}"`,
      );
    }
  }
  await first.page.close();
  await first.context.close();

  if (failures.length === 0) {
    const b2 = await browser();
    try {
      const again = await openDesk(b2, local);
      const shown = await setupProblems(again.page);
      if (shown.length > 0) failures.push(`reopened: ${shown[0]}`);
      else {
        const looks = await stepLooks(again.page);
        shot = await picture(again.page, "reopened-midway");
        if (JSON.stringify(looks) !== JSON.stringify(["done", "done", "now", "todo"])) {
          failures.push(
            `reopened, the steps look ${JSON.stringify(looks)}, not done, done, "${nowLabel(3)}", "${S.todo}"`,
          );
        }
      }
      await again.context.close();
    } finally {
      await b2.close();
    }
    if ((await endedRuns(local)).length > 0)
      failures.push("a scan ended although the setup stopped at step 3");
  }
} catch (err) {
  failures.push(err instanceof Error ? err.message : String(err));
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: reopening the setup midway:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: closed after step 2 and reopened in a new browser, the desk returns to the setup with steps 1 and 2 done and step 3 in progress ("${nowLabel(3)}"), step 4 "${S.todo}"${shot ? `; picture: ${shot}` : ""}`,
);
