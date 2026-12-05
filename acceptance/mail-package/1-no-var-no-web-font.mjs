// Criterion 1: a test renders the template and finds no `var(` and no web
// font the text depends on. This check renders the template itself (as the
// pipeline would, with the `en` entry of mail-strings.ts), and also requires
// packages/mail to carry a passing render test of its own.
import {
  decode,
  fail,
  loadRender,
  loadStrings,
  render,
  run,
  tail,
  testFiles,
  withFallback,
} from "./mail-helpers.mjs";

const renderConfirm = await loadRender();
const { table, languages } = await loadStrings();
const problems = [];
const GENERIC = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "emoji",
  "math",
  "fangsong",
  "inherit",
  "initial",
  "unset",
]);

/** A font stack's last family must be one the reader's system always has. */
function checkStack(stack, where) {
  const last = stack
    .split(",")
    .at(-1)
    .trim()
    .replace(/^['"]|['"]$/g, "")
    .toLowerCase();
  if (!GENERIC.has(last))
    problems.push(
      `${where}: font stack "${stack.trim()}" ends with "${last}", not a generic family`,
    );
}

for (const lang of languages) {
  const data = withFallback(table[lang], () => "https://example.test/confirm");
  const { html } = await render(renderConfirm, data);
  const decoded = decode(html);
  if (decoded.includes("var(")) problems.push(`${lang}: the HTML contains "var("`);
  if (/@font-face/i.test(decoded)) problems.push(`${lang}: the HTML declares @font-face`);
  if (/@import/i.test(decoded)) problems.push(`${lang}: the HTML has an @import`);
  if (/fonts\.(googleapis|gstatic)\.com|use\.typekit|fonts\.bunny/i.test(decoded))
    problems.push(`${lang}: the HTML loads a font service`);
  if (/\.(woff2?|ttf|otf|eot)\b/i.test(decoded))
    problems.push(`${lang}: the HTML names a font file`);
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    if (/font/i.test(m[0])) problems.push(`${lang}: the HTML links a font: ${m[0]}`);
  }
  // font-family and the font shorthand, in style attributes and style blocks.
  const css = [
    ...[...html.matchAll(/\sstyle\s*=\s*"([^"]*)"/gi)].map((m) => decode(m[1])),
    ...[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => decode(m[1])),
  ];
  for (const block of css) {
    for (const m of block.matchAll(/font-family\s*:\s*([^;}]+)/gi)) checkStack(m[1], lang);
    for (const m of block.matchAll(/(?:^|[;{\s])font\s*:\s*([^;}]+)/gi)) {
      const value = m[1].trim();
      if (
        /^(inherit|initial|unset|caption|icon|menu|message-box|small-caption|status-bar)$/i.test(
          value,
        )
      )
        continue;
      // The family list follows the size (and optional /line-height).
      const fam = value.replace(/^.*?\d[\w.%]*(\s*\/\s*[\w.%]+)?\s+/, "");
      checkStack(fam, `${lang} (font shorthand)`);
    }
  }
}
if (problems.length) fail(problems.join("\n"));

const own = testFiles().filter((f) => f.startsWith("packages/mail/"));
if (own.length === 0) fail("packages/mail has no test file of its own that renders the template");
const t = run(["bun", "test", ...own.map((f) => `./${f}`)]);
if (t.code !== 0) fail(`packages/mail's tests fail:\n${tail(t.out)}`);

console.log(
  `PASS: renderConfirm in ${languages.join(", ")} has no var(, no @font-face, font link or font file, every font stack ends in a generic family; packages/mail's own tests (${own.length} file(s)) pass`,
);
