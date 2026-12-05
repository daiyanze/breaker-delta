// Criterion 6: render the template with a distinct marker in every field of
// its data; the visible text of the HTML and the whole text version consist
// of those markers only, so a word written in the template fails.
// The data is the `en` entry of mail-strings.ts with every string replaced
// by a marker; a field the template reads that the entry lacks (a link, say)
// gets a marker too. Markers look like URLs so a URL field accepts them, and
// match case-insensitively (the text version may upper-case headings).
// Punctuation and whitespace may remain; a letter or digit may not.
import {
  fail,
  loadRender,
  loadStrings,
  mapStrings,
  normalize,
  render,
  visibleText,
} from "./mail-helpers.mjs";

const renderConfirm = await loadRender();
const { table, languages } = await loadStrings();
const fields = new Map();
const marker = (path) => {
  const key = path.join(".");
  if (!fields.has(key)) fields.set(key, `https://m${String(fields.size).padStart(3, "0")}x.test/k`);
  return fields.get(key);
};
const data = mapStrings(table[languages[0]], marker);
const { html, text } = await render(renderConfirm, data);

const MARKER = /https:\/\/m\d{3}x\.test\/k/gi;
function leftover(label, content) {
  const shown = content.match(MARKER) ?? [];
  if (shown.length === 0) fail(`the ${label} shows none of the markers`);
  const rest = normalize(content.replace(MARKER, " "));
  const words = rest.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu);
  if (words)
    fail(
      `the ${label} shows text that is not in data: ${JSON.stringify(words.slice(0, 12))} (left after removing markers: "${rest.slice(0, 300)}")`,
    );
  return new Set(shown.map((s) => s.toLowerCase())).size;
}
const inHtml = leftover("HTML's visible text", visibleText(html));
const inText = leftover("text version", text);

console.log(
  `PASS: with a marker in each of ${fields.size} data fields, the HTML's visible text (${inHtml} markers) and the text version (${inText} markers) hold no letter or digit besides the markers`,
);
