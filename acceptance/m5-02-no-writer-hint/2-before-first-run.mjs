// Criterion: before the first run, the front-page hint falls back to the
// settings (owner's comment of 2026-12-06: "falling back to the settings
// before the first run").
//
// Builds two local installations with a settings row and no run yet
// (world.ts): `emptyNone`, whose settings name no summarize chain, and
// `emptyNamed`, whose settings name one. Starts the real local site over each
// and GETs the front page in every site language. Proves, per language, that
// the first-run front page shows (status 200) and that the `emptyNone` page
// has text the `emptyNamed` page lacks (text that changes between two reads
// left out): a hint that is there because no summary writer is configured,
// whatever its words. Saves pictures of the `emptyNone` front page into
// $ONUS_PICTURES when set.
import { extra, get, inLang, pictures, startWorld } from "./site.mjs";

const world = await startWorld();
const failures = [];
const hints = {};
let files = [];
try {
  const { emptyNone, emptyNamed } = world.installs;
  for (const [name, inst] of Object.entries({ emptyNone, emptyNamed })) {
    if (inst.slot !== null) failures.push(`${name}: has a finished run ${inst.slot}`);
  }
  for (const lang of emptyNone.languages) {
    const path = inLang("/", lang, emptyNone.languages);
    const pNone = await get(emptyNone.url, path);
    const pNamed = await get(emptyNamed.url, path);
    const pNamed2 = await get(emptyNamed.url, path);
    if (pNone.status !== 200 || pNamed.status !== 200) {
      failures.push(`${path}: status ${pNone.status} / ${pNamed.status}`);
      continue;
    }
    const hint = extra(pNone.html, pNamed.html, pNamed2.html);
    if (hint.length === 0) {
      failures.push(`${path}: no hint before the first run with no summarize chain`);
      continue;
    }
    hints[lang] = hint;
  }
  if (failures.length === 0) {
    files = await pictures(
      emptyNone.languages.map((lang) => ({
        name: `2-first-run-no-writer.${lang}`,
        url: emptyNone.url + inLang("/", lang, emptyNone.languages),
      })),
    );
  }
} finally {
  await world.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: ${failures.join(" | ")}`);
  process.exit(1);
}
const sample = Object.entries(hints)
  .map(([lang, h]) => `${lang} "${h.join(" ").slice(0, 60)}"`)
  .join(", ");
console.log(
  `PASS: before the first run the front page shows a hint when settings name no summarize chain and not when they name one (${sample}; ${files.length} pictures)`,
);
