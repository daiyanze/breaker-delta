// Criterion: "A provider key is never stored in the settings table or
// written to logs (#42). Locally the key goes to the local config file; on
// Cloudflare the step names the secret to set and tests it."
//
// Real surface, local mode only: a fresh `bun run local` (fixture sources,
// the fake model driver, outbound connections refused), run in an empty
// folder that is also its home, XDG and data folder. In the desk's first-run
// setup, step 2: a hosted provider is picked, a made-up key typed, the key
// tested ("Test the key again" when the step has it) and "Save and
// continue" pressed; then the desk is reopened. Then:
// - the key is in no row of `settings` or `settings_history`;
// - the key is in none of the launcher's output (the site's and the
//   pipeline's logs);
// - when the step accepted the key (it went on to step 3), the key is kept
//   in a file of the instance that is not the content database (the local
//   config file), and the settings name the provider; when the step did not
//   accept it (the key test cannot reach the provider), only the first two
//   points can be seen, and the line says which files hold the key.
import { randomBytes } from "node:crypto";
import {
  browser,
  chooseProvider,
  goOn,
  goThrough,
  launch,
  openDesk,
  reopen,
  S,
  setupProblems,
  sql,
  stepLocator,
  stepLooks,
} from "./setup.mjs";

const failures = [];
let outcome = "";
const key = `sk-made-up-${randomBytes(20).toString("hex")}`;
const local = await launch({ driver: "fake" });
const b = await browser();
try {
  const { context, page } = await openDesk(b, local);
  const problems = await setupProblems(page);
  if (problems.length > 0) failures.push(...problems);
  else {
    await goThrough(page, local, { until: 2 });
    await chooseProvider(page, "hosted");
    const box = await stepLocator(page, 2);
    const field = box.getByLabel(S.key);
    if ((await field.count()) === 0) failures.push(`step 2 has no field labelled "${S.key}"`);
    else {
      await field.first().fill(key);
      const tested = await goOn(page, 2, "en", [S.test]);
      const looks = await stepLooks(page);
      if (!tested || looks[1] !== "done") await goOn(page, 2, "en", [S.save]);
      await reopen(page, local);
      const accepted = (await stepLooks(page))[1] === "done";

      const stored = await sql(
        local,
        "SELECT json FROM settings UNION ALL SELECT json FROM settings_history",
      );
      if (stored.length === 0) failures.push("the content database has no settings to read back");
      if (stored.some((r) => String(r.json).includes(key)))
        failures.push("the settings table holds the key");
      if (local.output().includes(key)) failures.push("the launcher's logs hold the key");
      const holders = local
        .files()
        .filter((f) => f.text.includes(key))
        .map((f) => f.path);
      const outside = holders.filter((p) => !/(^|\/)content\.db(-wal|-shm|-journal)?$/.test(p));
      if (accepted) {
        if (outside.length === 0)
          failures.push("the key was accepted but no local config file keeps it");
        const now = JSON.parse(
          (await sql(local, "SELECT json FROM settings LIMIT 1"))[0]?.json ?? "{}",
        );
        if ((now.summarizeProviders ?? []).length === 0)
          failures.push("the key was accepted but the settings name no summary provider");
        outcome = `the key was accepted and is kept only in ${outside.join(", ")}`;
      } else {
        outcome = `the key test could not reach the provider, so the step did not accept the key (files holding it: ${holders.length === 0 ? "none" : holders.join(", ")})`;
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
  console.error(`FAIL: the provider key:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: a made-up provider key typed into setup step 2 is in no settings or settings history row and in none of the launcher's logs; ${outcome}`,
);
