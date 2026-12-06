// Criterion: "It works with no model configured: the board shows without
// summaries, with a hint" (owner's decision: no model means no summary
// writer; the hint shows on the front page when no summary is written).
//
// Builds three local installations with one real pipeline run each (world.ts):
// assign has a model so waves form; the summary writer differs.
//   none:  settings name no summarize chain, the summarize step was skipped.
//   named: settings name a summarize chain, but the last finished run's
//          summarize step was skipped (`run_steps.output` has "skipped": true).
//   down:  settings name the chain and the step ran (calls failed): a writer
//          exists, its summaries are just not written yet.
// Starts the real local site over each and GETs the front page in every site
// language. Proves, per language:
//   - the board shows: status 200 and a link to every wave of the run, while
//     the database holds no summary and the summarize step was skipped;
//   - a hint: the `none` front page has text the `down` front page lacks
//     (text that changes between two reads of `down` left out), so it is
//     there because no summary is written, whatever its words;
//   - the same hint shows on the `named` front page, so the writer is read
//     from the last run, not from the settings alone.
// Saves pictures of the `none` front page into $ONUS_PICTURES when set.
import { extra, get, inLang, links, pictures, startWorld } from "./site.mjs";

const world = await startWorld();
const failures = [];
const hints = {};
let files = [];
try {
  const { none, named, down } = world.installs;
  for (const [name, inst] of Object.entries({ none, named })) {
    if (inst.waves.length === 0) failures.push(`${name}: the run formed no wave`);
    if (inst.summaries !== 0) failures.push(`${name}: ${inst.summaries} summaries stored`);
    if (!JSON.parse(inst.summarizeOutput ?? "{}").skipped) {
      failures.push(`${name}: summarize step not skipped (${inst.summarizeOutput})`);
    }
  }
  if (JSON.parse(down.summarizeOutput ?? "{}").skipped) failures.push("down: summarize skipped");
  for (const lang of none.languages) {
    const path = inLang("/", lang, none.languages);
    const pNone = await get(none.url, path);
    const pDown = await get(down.url, path);
    const pNamed = await get(named.url, path);
    const pDown2 = await get(down.url, path);
    for (const [name, p] of Object.entries({ none: pNone, named: pNamed, down: pDown })) {
      if (p.status !== 200) {
        failures.push(`${name} ${path}: status ${p.status}`);
        continue;
      }
      const hrefs = links(p.html);
      for (const slug of none.waves) {
        if (!hrefs.some((h) => h.includes(`/topic/${slug}`))) {
          failures.push(`${name} ${path}: no link to wave ${slug}`);
        }
      }
    }
    const hint = extra(pNone.html, pDown.html, pDown2.html);
    if (hint.length === 0) {
      failures.push(`${path}: no hint (front page with no writer = front page with one)`);
      continue;
    }
    hints[lang] = hint;
    const namedLines = new Set(extra(pNamed.html, pDown.html, pDown2.html));
    const missing = hint.filter((l) => !namedLines.has(l));
    if (missing.length > 0) {
      failures.push(`${path}: named chain but skipped run lacks the hint "${missing[0]}"`);
    }
  }
  if (failures.length === 0) {
    files = await pictures(
      none.languages.map((lang) => ({
        name: `1-board-no-writer.${lang}`,
        url: none.url + inLang("/", lang, none.languages),
      })),
    );
  }
} finally {
  await world.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: ${failures.slice(0, 12).join(" | ")}`);
  process.exit(1);
}
const sample = Object.entries(hints)
  .map(([lang, h]) => `${lang} "${h.join(" ").slice(0, 60)}"`)
  .join(", ");
console.log(
  `PASS: with no summary writer the front page shows every wave, no summary, and a hint absent when a writer exists, also when settings name a chain the last run skipped (${sample}; ${files.length} pictures)`,
);
