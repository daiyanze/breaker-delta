/**
 * Criterion: the assets are complete (tagline, description, first comment).
 *
 * `docs/launch/product-hunt.md` has a section headed "Tagline", one headed
 * "Description" and one headed "First comment". Read as the plain text a
 * Product Hunt visitor sees (markdown removed):
 *   - the tagline is one line, 1 to 60 characters (Product Hunt's limit);
 *   - the description is 40 to 260 characters (Product Hunt's limit);
 *   - the first comment is at least 300 characters;
 *   - none holds a placeholder (TODO, TBD, FIXME, XXX, lorem ipsum, "[insert").
 * Characters are counted as Unicode code points.
 */
import { relative } from "node:path";
import { plain, ROOT, readText, sections, TEXT } from "./launch.mjs";

const where = relative(ROOT, TEXT);
const md = readText();
if (md === null) {
  console.log(`FAIL: ${where} does not exist`);
  process.exit(1);
}

const all = sections(md);
const find = (re) => all.find((s) => re.test(plain(s.title)));
const WANT = [
  { key: "tagline", re: /^tagline\b/i, min: 1, max: 60, oneLine: true },
  { key: "description", re: /^description\b/i, min: 40, max: 260 },
  { key: "first comment", re: /^first comment\b/i, min: 300, max: Infinity },
];
const PLACEHOLDER = /\b(TODO|TBD|FIXME|XXX)\b|lorem ipsum|\[(insert|placeholder)/i;

const problems = [];
const found = [];
for (const w of WANT) {
  const s = find(w.re);
  if (!s) {
    problems.push(`no section headed "${w.key}"`);
    continue;
  }
  const text = plain(s.body);
  const n = [...text].length;
  if (n < w.min || n > w.max)
    problems.push(
      `the ${w.key} is ${n} characters (wants ${w.min} to ${w.max === Infinity ? "any" : w.max})`,
    );
  if (w.oneLine && text.includes("\n")) problems.push(`the ${w.key} is more than one line`);
  const hole = PLACEHOLDER.exec(text);
  if (hole) problems.push(`the ${w.key} holds a placeholder ("${hole[0]}")`);
  found.push(`${w.key} ${n} chars`);
}

if (problems.length > 0) {
  console.log(`FAIL: ${where}: ${problems.join("; ")}`);
  process.exit(1);
}
console.log(
  `PASS: ${where} has a tagline, description and first comment within Product Hunt's limits, with no placeholder (${found.join(", ")})`,
);
