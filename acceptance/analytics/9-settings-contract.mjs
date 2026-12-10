// Criterion: "The switches and IDs are settings validated by the settings
// contract (ADR 0008)."
//
// Real surface, then the contract itself:
// - `bun run local`; in the desk's Settings tab Google Analytics is turned
//   on with an ID that is markup, not an ID (browser-side checks removed, so
//   the server judges it). The change must be refused: the stored settings
//   (the `settings` row) do not change, and a new visitor sees no choice
//   bar.
// - All three are then turned on with valid IDs through the tab. The stored
//   settings must now hold each ID, and the switches that changed must be
//   stored there too (values that went from false to true).
// - Those stored settings, read back, must pass `SettingsSchema` from
//   `@bd/contracts`; the same with the Google Analytics ID replaced by
//   markup, or with a stored switch replaced by the text "yes", must not;
//   and the schema's defaults (`SettingsSchema.parse({})`) must have every
//   one of those switches false.
import {
  bar,
  bunEval,
  check,
  configure,
  Fail,
  IDS,
  open,
  openSettings,
  storedSettings,
  submitTools,
  visitor,
} from "./site.mjs";

const BAD = '"><script>alert(155)</script>';

/** Every leaf of a JSON value, as [path, value]. */
function leaves(value, path = []) {
  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => leaves(v, [...path, k]));
  }
  return [[path, value]];
}

await check("the visit counters as settings under the settings contract", async (local, b) => {
  const before = await storedSettings(local);

  const desk = await openSettings(b, local);
  const status = await submitTools(desk.page, { ga: BAD }, { serverOnly: true });
  await desk.context.close();
  const afterBad = await storedSettings(local);
  if (JSON.stringify(afterBad) !== JSON.stringify(before)) {
    throw new Fail(`a Google Analytics ID of markup was stored (answer ${status})`);
  }
  const v = await visitor(b, local);
  await open(v.page, local, "/");
  if (await bar(v.page))
    throw new Fail("after a refused change, the public site shows the choice bar");
  await v.context.close();

  await configure(b, local, { umami: IDS.umami, plausible: IDS.plausible, ga: IDS.ga });
  const after = await storedSettings(local);
  const was = new Map(leaves(before).map(([p, val]) => [p.join("."), val]));
  const now = leaves(after);
  const idPaths = {};
  for (const [key, id] of Object.entries(IDS)) {
    const hit = now.find(([, val]) => typeof val === "string" && val.includes(id));
    if (!hit) throw new Fail(`the stored settings do not hold the ${key} ID typed in the desk`);
    idPaths[key] = hit[0];
  }
  const switches = now
    .filter(([p, val]) => val === true && was.get(p.join(".")) !== true)
    .map(([p]) => p);
  if (switches.length < 3) {
    throw new Fail(
      `the stored settings hold ${switches.length} switches turned on, not one for each of the three tools`,
    );
  }

  const r = bunEval(`
    const { SettingsSchema } = await import("./packages/contracts/src/index.ts");
    const stored = ${JSON.stringify(after)};
    const idPath = ${JSON.stringify(idPaths.ga)};
    const switches = ${JSON.stringify(switches)};
    const set = (obj, path, value) => {
      const copy = structuredClone(obj);
      let o = copy;
      for (const k of path.slice(0, -1)) o = o[k];
      o[path.at(-1)] = value;
      return copy;
    };
    const get = (obj, path) => path.reduce((o, k) => (o == null ? undefined : o[k]), obj);
    const out = [];
    if (!SettingsSchema.safeParse(stored).success) out.push("the stored settings do not pass SettingsSchema");
    if (SettingsSchema.safeParse(set(stored, idPath, ${JSON.stringify(BAD)})).success) out.push("SettingsSchema takes markup as the Google Analytics ID");
    const defaults = SettingsSchema.parse({});
    for (const p of switches) {
      if (SettingsSchema.safeParse(set(stored, p, "yes")).success) out.push("SettingsSchema takes \\"yes\\" for the switch " + p.join("."));
      if (get(defaults, p) !== false) out.push("the default of " + p.join(".") + " is " + JSON.stringify(get(defaults, p)) + ", not false");
    }
    console.log(JSON.stringify(out));
  `);
  let found;
  try {
    found = JSON.parse(r.out.trim().split("\n").at(-1));
  } catch {
    throw new Error(`setup: the contract test did not run (${r.status}): ${r.out}`);
  }
  if (found.length > 0) throw new Fail(found.join("; "));
  return `a markup ID is refused and stores nothing; valid IDs and the three switches are stored in the settings row, pass SettingsSchema, which refuses a bad ID or a non-boolean switch and defaults every switch to false`;
});
