// Criterion: "The page contains no model-written text."
// Starts the real local site over every fixture set and GETs the Echoes page
// (/echoes) in every site language. Each page's words (text, document title,
// text-bearing attributes, JSON data) are read with every source-written text
// (echo titles, source headlines, group names) masked out first, since a
// model's short title may repeat a source's words. What is left must hold
// none of the model-written texts in the fixtures: topic headlines and short
// titles, summary titles and bodies, summary versions and prediction
// criteria. So the page is not passing by being empty, each page must also
// list every echo not yet in a wave by its original title, linked to its own
// URL.
import { links, pageWords, startSite } from "./site.mjs";

const fold = (s) => s.replace(/\s+/g, " ").trim();

const site = await startSite();
const failures = [];
let pages = 0;
let checkedTexts = 0;
try {
  for (const [name, set] of Object.entries(site.sets)) {
    const originals = set.original.map(fold).sort((a, b) => b.length - a.length);
    const model = [...new Set(set.model.map(fold))].filter((t) => t.length > 0);
    checkedTexts += model.length;
    for (const lang of set.languages) {
      const prefix = lang === set.defaultLanguage ? "" : `/${lang}`;
      const path = `${prefix}/echoes?set=${name}`;
      const res = await fetch(site.url + path);
      const html = await res.text();
      if (res.status !== 200) {
        failures.push(`${path}: status ${res.status}`);
        continue;
      }
      pages += 1;
      const words = fold(pageWords(html));
      // Positive control: the echoes not yet in a wave, original title and own link.
      const hrefs = new Set(links(html));
      for (const e of set.single) {
        if (!hrefs.has(e.url)) failures.push(`${path}: no link to ${e.url}`);
        if (!words.includes(fold(e.title))) failures.push(`${path}: no title "${e.title}"`);
      }
      let masked = words;
      for (const o of originals) masked = masked.split(o).join(" \u0000 ");
      const found = model.filter((t) => masked.includes(t));
      for (const t of found.slice(0, 5)) failures.push(`${path}: shows model text "${t}"`);
      if (found.length > 5) failures.push(`${path}: and ${found.length - 5} more model texts`);
    }
  }
} finally {
  await site.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: ${failures.slice(0, 20).join(" | ")}`);
  if (failures.length > 20) console.error(`(${failures.length - 20} more)`);
  process.exit(1);
}
console.log(
  `PASS: ${pages} Echoes pages (every fixture set and language) list each echo not yet in a wave by its original title and link and show none of ${checkedTexts} model-written texts`,
);
