// Criterion: "A change takes effect from the next run."
//
// Real surface, on `bun run local` (fixture sources, fake model):
// 1. The launcher's first run finishes on the default 60-minute interval.
// 2. On the desk's Settings form (found from /admin), the editor changes
//    "scan every" (`runIntervalMinutes`) to a value whose run slot differs
//    from the 60-minute one right now, and saves, as a browser submits it.
// 3. The stored settings hold the new value, and a fresh load of the
//    Settings page shows it.
// 4. Without a restart, the next run (`/__tick`) starts, in the slot the new
//    interval gives. With the old interval it would answer "slot already
//    ran", so the run itself proves it used the saved value.
import {
  fieldFor,
  findSettingsForm,
  launch,
  PROBE_TOKEN,
  shownValue,
  stored,
  submit,
} from "./desk.mjs";

/** `packages/core` slotId: the start of the interval `now` falls in, UTC. */
function slotId(nowMs, intervalMinutes) {
  const ms = Math.max(1, Math.floor(intervalMinutes)) * 60000;
  const d = new Date(Math.floor(nowMs / ms) * ms);
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return `${p(d.getUTCFullYear(), 4)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
}

/** Values the field offers (a select's options, or a number input's range). */
function candidates(field) {
  const all = [15, 20, 30, 45, 90, 120, 180, 240, 360, 720, 1440];
  if (field.kind === "select" || field.kind === "radio") {
    return field.options.map(Number).filter((n) => Number.isInteger(n) && n >= 15);
  }
  const min = Number(field.attrs.min ?? 15);
  const max = Number(field.attrs.max ?? Number.POSITIVE_INFINITY);
  const step = Number(field.attrs.step ?? 1);
  return all.filter((n) => n >= min && n <= max && (Number.isNaN(step) || (n - min) % step === 0));
}

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

const local = await launch();
let failure = null;
let proved = null;
try {
  const before = await stored(local.dataDir);
  if (!before.settings) throw new Error("no settings row after the first run");
  const health = await (await fetch(`${local.pipeline}/health`)).json();
  const firstSlot = health.lastRun?.slot;
  if (!firstSlot) throw new Error(`the first run left no slot: ${JSON.stringify(health)}`);

  const { form, visited } = await findSettingsForm(local.site);
  if (!form) {
    failure = `no Settings form in the desk: no POST form under /admin with fields for runIntervalMinutes and waveThreshold (pages seen: ${visited.join(", ")})`;
  } else {
    const field = fieldFor(form, "runIntervalMinutes");
    const now = Date.now();
    const choice = candidates(field).find(
      (n) =>
        n !== before.settings.runIntervalMinutes &&
        slotId(now, n) !== firstSlot &&
        slotId(now + 60000, n) === slotId(now, n),
    );
    if (choice === undefined) {
      failure = `no value the "scan every" field offers (${candidates(field).join(", ")}) gives a new run slot right now; run again in a few minutes`;
    } else {
      const res = await submit(form, local.site, { runIntervalMinutes: choice });
      const after = await stored(local.dataDir);
      const shown = await shownValue(local.site, "runIntervalMinutes");
      if (after.settings?.runIntervalMinutes !== choice) {
        failure = `saving "scan every" = ${choice} on the desk (HTTP ${res.firstStatus}) did not store it: stored ${after.settings?.runIntervalMinutes}`;
      } else if (after.history !== before.history + 1) {
        failure = `the change was stored without one new history row (${before.history} -> ${after.history})`;
      } else if (String(shown) !== String(choice)) {
        failure = `the Settings page shows ${shown} after saving ${choice}`;
      } else {
        const tick = await (
          await fetch(`${local.pipeline}/__tick`, {
            headers: { authorization: `Bearer ${PROBE_TOKEN}` },
          })
        ).json();
        const expected = slotId(Date.now(), choice);
        if (!tick.started || tick.slot !== expected) {
          failure = `the next run did not use the saved interval ${choice}: /__tick answered ${JSON.stringify(tick)}, expected a run in slot ${expected} (first run: ${firstSlot})`;
        } else {
          proved = `saving "scan every" = ${choice} minutes on the desk's Settings page stored it, showed it, and the next run (no restart) ran in slot ${tick.slot} that interval gives, after the first run's ${firstSlot}`;
        }
      }
    }
  }
} catch (err) {
  failure = `setup: ${err instanceof Error ? err.message : String(err)}`;
} finally {
  await local.stop();
}
if (failure) fail(failure);
console.log(`PASS: ${proved}`);
