// Criterion 8: "Each subscriber gets the email in their language."
// Renders the three emails through the pipeline for a subscriber in each
// language of the `languages` setting's default (en, zh, ja) and reads what
// that subscriber sees:
// - the document says its language: <html lang> is the subscriber's;
// - the email's own words come from that language's entry of the string
//   table (the export of apps/pipeline/src/core/mail-strings.ts keyed by the
//   languages): at least three of that entry's strings (a {placeholder}
//   filled in, matched by the parts around it) are in the visible text or
//   the subject (<title>);
// - no string of another language's entry that is not also in this one
//   (10 characters or more) shows;
// - a Chinese email shows Han characters and no kana, a Japanese one shows
//   kana; an English one has no CJK characters in the words the table gives it.
import { join } from "node:path";
import {
  decode,
  fail,
  label,
  normalize,
  ROOT,
  renderEmails,
  run,
  visibleText,
} from "./helpers.mjs";

const { emails } = renderEmails();

// The string table, read by Bun (it is TypeScript).
const r = run([
  "bun",
  "-e",
  `const m = await import(${JSON.stringify(join(ROOT, "apps/pipeline/src/core/mail-strings.ts"))});
   const c = await import(${JSON.stringify(join(ROOT, "packages/contracts/src/index.ts"))});
   const langs = c.SettingsSchema.shape.languages.parse(undefined);
   const want = [...langs].sort().join(",");
   const found = Object.values(m).find((v) => v && typeof v === "object" && Object.keys(v).sort().join(",") === want);
   console.log(JSON.stringify({ langs, table: found ?? null }));`,
]);
let parsed;
try {
  parsed = JSON.parse(r.stdout.trim().split("\n").at(-1));
} catch {
  fail(`cannot read mail-strings.ts:\n${r.out.slice(-1500)}`);
}
if (!parsed.table) fail("mail-strings.ts has no export keyed by the default languages");
const { langs, table } = parsed;

function strings(v) {
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(strings);
  if (v && typeof v === "object") return Object.values(v).flatMap(strings);
  return [];
}
const parts = (s) =>
  s
    .split(/\{[^}]*\}/)
    .map(normalize)
    .filter((p) => [...p].length >= 2);
const own = Object.fromEntries(langs.map((l) => [l, strings(table[l])]));

const problems = [];
const counts = [];
for (const e of emails) {
  const name = label(e);
  if (!langs.includes(e.lang)) continue;
  const htmlLang = e.html.match(/<html\b[^>]*\blang\s*=\s*["']?([^"'\s>]+)/i)?.[1];
  if (htmlLang?.toLowerCase().split("-")[0] !== e.lang) {
    problems.push(`${name}: <html lang> is ${htmlLang ?? "missing"}`);
  }
  const title = decode(e.html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const seen = normalize(`${title} ${visibleText(e.html)}`);
  const hits = own[e.lang].filter((s) => {
    const p = parts(s);
    return p.length > 0 && p.every((x) => seen.includes(x));
  });
  if (hits.length < 3) {
    problems.push(`${name}: only ${hits.length} strings of the ${e.lang} entry show`);
  }
  counts.push(`${e.kind}/${e.lang} ${hits.length}`);
  for (const other of langs.filter((l) => l !== e.lang)) {
    const foreign = own[other].filter(
      (s) =>
        [...s].length >= 10 && !own[e.lang].includes(s) && parts(s).every((x) => seen.includes(x)),
    );
    if (foreign.length) problems.push(`${name}: shows ${other} text: "${foreign[0].slice(0, 50)}"`);
  }
  const chrome = hits.join(" ");
  if (
    e.lang === "zh" &&
    (!/\p{Script=Han}/u.test(seen) || /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(chrome))
  ) {
    problems.push(`${name}: the table's words are not Chinese`);
  }
  if (e.lang === "ja" && !/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(seen)) {
    problems.push(`${name}: shows no kana`);
  }
  if (e.lang === "en" && /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(chrome)) {
    problems.push(`${name}: the table's words hold CJK characters`);
  }
}
if (problems.length) fail(problems.join("\n"));
console.log(
  `PASS: each of the 3 emails comes in the subscriber's language, from that language's mail-strings entry (${counts.join(", ")})`,
);
