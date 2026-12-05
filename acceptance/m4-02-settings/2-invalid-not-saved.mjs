// Criterion: "An invalid value cannot be saved."
//
// Real surface, on `bun run local`: the desk's Settings form (found from
// /admin) is submitted over HTTP the way a browser sends it, so the
// browser's own field checks (min, required) are not there to help; the
// server must refuse. For each invalid value the settings `@bd/contracts`
// refuses, the stored settings and their history must stay exactly as they
// were, and a fresh load of the Settings page must still show the old
// value. Last, a valid change through the same form must be stored, so the
// refusals are not just a form that saves nothing.
import { fieldFor, findSettingsForm, launch, shownValue, stored, submit } from "./desk.mjs";

const local = await launch();
const failures = [];
let proved = null;
try {
  const { form, visited } = await findSettingsForm(local.site);
  if (!form) {
    failures.push(
      `no Settings form in the desk: no POST form under /admin with fields for runIntervalMinutes and waveThreshold (pages seen: ${visited.join(", ")})`,
    );
  } else {
    const invalid = [
      ["waveThreshold", "1"],
      ["waveThreshold", "-3"],
      ["waveThreshold", "2.5"],
      ["waveThreshold", "three"],
      ["waveThreshold", ""],
      ["runIntervalMinutes", "5"],
      ["runIntervalMinutes", "0"],
    ];
    const optional = [
      ["heightScale", "5000"],
      ["siteName", "   "],
      ["timeZone", "Mars/Olympus_Mons"],
      ["mailSendTime", "25:99"],
      ["summariesPerRun", "-1"],
    ];
    for (const pair of optional) if (fieldFor(form, pair[0])) invalid.push(pair);

    for (const [key, value] of invalid) {
      const before = await stored(local.dataDir);
      const res = await submit(form, local.site, { [key]: value });
      const after = await stored(local.dataDir);
      if (JSON.stringify(after.settings) !== JSON.stringify(before.settings)) {
        failures.push(
          `${key} = ${JSON.stringify(value)} changed the stored settings (HTTP ${res.firstStatus}): ${key} is now ${JSON.stringify(after.settings?.[key])}`,
        );
      } else if (after.history !== before.history) {
        failures.push(`${key} = ${JSON.stringify(value)} added a history row`);
      }
      const shown = await shownValue(local.site, key);
      if (String(shown) !== String(before.settings?.[key])) {
        failures.push(
          `after ${key} = ${JSON.stringify(value)}, the Settings page shows ${JSON.stringify(shown)}, not the stored ${JSON.stringify(before.settings?.[key])}`,
        );
      }
    }

    const before = await stored(local.dataDir);
    const valid = (before.settings?.waveThreshold ?? 3) + 1;
    const res = await submit(form, local.site, { waveThreshold: valid });
    const after = await stored(local.dataDir);
    if (after.settings?.waveThreshold !== valid || after.history !== before.history + 1) {
      failures.push(
        `a valid change (waveThreshold = ${valid}) through the same form was not stored (HTTP ${res.firstStatus}; stored ${after.settings?.waveThreshold}), so the refusals prove nothing`,
      );
    }
    proved = `${invalid.length} invalid values sent through the desk's Settings form (${invalid.map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(", ")}) left the stored settings, their history and the page unchanged, while a valid change through the same form was stored`;
  }
} catch (err) {
  failures.push(`setup: ${err instanceof Error ? err.message : String(err)}`);
} finally {
  await local.stop();
}
if (failures.length > 0) {
  console.error(
    `FAIL: an invalid setting can be saved, or the check could not run:\n- ${failures.join("\n- ")}`,
  );
  process.exit(1);
}
console.log(`PASS: ${proved}`);
