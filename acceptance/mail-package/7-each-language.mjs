// Criterion 7: render the template with each language's entry of
// mail-strings.ts and find that entry's text in the output.
// First a render with a marker per field tells which fields of the entry
// the email shows; then, for each default language, every shown field's
// text from that language's entry must appear in the HTML's visible text
// or in the text version, and in the HTML at least one shown field must.
import {
  fail,
  loadRender,
  loadStrings,
  mapStrings,
  normalize,
  render,
  stringsOf,
  visibleText,
  withFallback,
} from "./mail-helpers.mjs";

const renderConfirm = await loadRender();
const { table, languages } = await loadStrings();

const marks = new Map();
const marker = (path) => {
  const key = path.join(".");
  if (!marks.has(key)) marks.set(key, `https://m${String(marks.size).padStart(3, "0")}x.test/k`);
  return marks.get(key);
};
const probe = await render(renderConfirm, mapStrings(table[languages[0]], marker));
const probeOut = `${visibleText(probe.html)}\n${probe.text}`.toLowerCase();
const shown = [...marks]
  .filter(
    ([path, m]) => probeOut.includes(m) && stringsOf(table[languages[0]]).some(([p]) => p === path),
  )
  .map(([p]) => p);
if (shown.length === 0) fail("the email shows no field of the mail-strings entry");

const problems = [];
const seen = [];
for (const lang of languages) {
  const entry = table[lang];
  const values = new Map(stringsOf(entry));
  const { html, text } = await render(
    renderConfirm,
    withFallback(entry, () => "https://example.test/confirm"),
  );
  const vis = normalize(visibleText(html));
  const txt = normalize(text).toLowerCase();
  let inHtml = 0;
  for (const path of shown) {
    const value = values.get(path);
    if (value === undefined) {
      problems.push(`${lang}: the entry has no "${path}"`);
      continue;
    }
    // A placeholder such as {link} is filled by the template: look for the parts around it.
    const parts = value
      .split(/\{[^}]*\}/)
      .map((p) => normalize(p))
      .filter((p) => p !== "");
    const here = parts.every((p) => vis.includes(p));
    if (here) inHtml++;
    if (!here && !parts.every((p) => txt.includes(p.toLowerCase()))) {
      problems.push(
        `${lang}: "${path}" (${JSON.stringify(value.slice(0, 60))}) is not in the output`,
      );
    }
  }
  if (inHtml === 0) problems.push(`${lang}: no field of the entry is in the HTML's visible text`);
  seen.push(`${lang} ${shown.length} fields`);
}
if (problems.length) fail(problems.join("\n"));

console.log(
  `PASS: rendered with each language's entry of mail-strings.ts, its text is in the output (${seen.join(", ")})`,
);
