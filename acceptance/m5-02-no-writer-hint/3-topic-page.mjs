// Criterion: the topic page's "no summary writer" state is read from the
// last finished run, not from the settings alone (owner's comment of
// 2026-12-06: `summariesEnabled` and the topic page's `no_writer` can no
// longer be read from the settings alone; a keyless installation would say
// summaries are pending).
//
// Builds three local installations with one real pipeline run each
// (world.ts; see 1-board-hint.mjs for `none`, `named` and `down`). Starts the
// real local site over each and GETs every wave's topic page in every site
// language. Proves, per page:
//   - control: the `none` page (no chain, step skipped) differs from the
//     `down` page (a writer exists, its summary is not written yet), so the
//     two states read differently on the page;
//   - the `named` page (settings name a chain, the last run's summarize step
//     was skipped) reads the same as the `none` page, text that changes
//     between two reads left out: it says there is no writer, not that a
//     summary is pending.
import { extra, get, inLang, startWorld } from "./site.mjs";

const world = await startWorld();
const failures = [];
let pages = 0;
try {
  const { none, named, down } = world.installs;
  if (none.waves.length === 0) failures.push("the run formed no wave");
  for (const lang of none.languages) {
    for (const slug of none.waves) {
      const path = inLang(`/topic/${slug}`, lang, none.languages);
      const pNone = await get(none.url, path);
      const pNone2 = await get(none.url, path);
      const pNamed = await get(named.url, path);
      const pDown = await get(down.url, path);
      const pDown2 = await get(down.url, path);
      if ([pNone, pNamed, pDown].some((p) => p.status !== 200)) {
        failures.push(`${path}: status ${pNone.status} / ${pNamed.status} / ${pDown.status}`);
        continue;
      }
      pages += 1;
      if (extra(pNone.html, pDown.html, pDown2.html).length === 0) {
        failures.push(`${path}: control: no-writer page reads like the writer-down page`);
      }
      const more = extra(pNamed.html, pNone.html, pNone2.html);
      const pNamed2 = await get(named.url, path);
      const less = extra(pNone.html, pNamed.html, pNamed2.html);
      if (more.length > 0 || less.length > 0) {
        failures.push(
          `${path}: named-but-skipped page differs from no-writer page (shows "${more[0] ?? ""}", lacks "${less[0] ?? ""}")`,
        );
      }
    }
  }
} finally {
  await world.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: ${failures.slice(0, 12).join(" | ")}`);
  process.exit(1);
}
console.log(
  `PASS: ${pages} topic pages read as "no summary writer" when the last run skipped summarize, even with a summarize chain in settings, and differ from a writer whose summary is pending`,
);
