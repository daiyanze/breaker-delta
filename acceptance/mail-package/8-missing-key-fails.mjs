// Criterion 8: a test fails when a key of mail-strings.ts is missing for a
// language in the default of the `languages` setting, shown failing with
// one key removed. Finds the repository's tests that name mail-strings,
// needs them to pass as the tree is, then runs them with a Bun preload that
// changes the modules as they load (no file of the repository is touched):
//   A. one key removed from the last default language's entry;
//   B. a fourth language added to the default of the `languages` setting.
// Each must make them fail.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  fail,
  loadStrings,
  ROOT,
  read,
  run,
  STRINGS_PATH,
  tail,
  testFiles,
} from "./mail-helpers.mjs";

const { name, table, languages } = await loadStrings();
const lang = languages.at(-1);
const key = Object.keys(table[lang])[0];
if (key === undefined) fail(`the ${lang} entry of ${STRINGS_PATH} has no keys`);

const tests = testFiles().filter((f) => read(f).includes("mail-strings"));
if (tests.length === 0) fail("no test file names mail-strings");
const args = (preload) => [
  "bun",
  "test",
  ...(preload ? ["--preload", preload] : []),
  ...tests.map((f) => `./${f}`),
];

const base = run(args());
if (base.code !== 0)
  fail(`the tests naming mail-strings fail on the tree as it is:\n${tail(base.out)}`);

const tmp = mkdtempSync(join(tmpdir(), "onus-mail-keys-"));
const plugin = (body) => `import { plugin } from "bun";
plugin({ name: "onus-mutation", setup(build) { ${body} } });
`;
const removeKey = `
build.onLoad({ filter: /apps[\\\\/]pipeline[\\\\/]src[\\\\/]core[\\\\/]mail-strings\\.ts$/ }, async (args) => {
  let src = await Bun.file(args.path).text();
  src = src.replace(/Object\\.freeze\\(/g, "(");
  let target = ${JSON.stringify(name)};
  if (target === "default") {
    src = src.replace(/export\\s+default\\s+/, "const __onusDefault = ");
    src += "\\nexport default __onusDefault;\\n";
    target = "__onusDefault";
  }
  src += "\\n;delete (" + target + " as any)[" + JSON.stringify(${JSON.stringify(lang)}) + "][" + JSON.stringify(${JSON.stringify(key)}) + "];\\n";
  return { contents: src, loader: "ts" };
});`;
const addLanguage = `
build.onLoad({ filter: /contracts[\\\\/]src[\\\\/]model\\.ts$/ }, async (args) => {
  const src = await Bun.file(args.path).text();
  const out = src.replace(/(languages\\s*:[^\\n]*?\\.default\\(\\s*\\[)([^\\]]*)(\\])/, '$1$2, "ko"$3');
  return { contents: out, loader: "ts" };
});`;

try {
  const cases = [
    {
      label: `"${key}" removed from ${lang}`,
      file: "remove-key.mjs",
      body: removeKey,
      probe: `const m = await import(${JSON.stringify(join(ROOT, STRINGS_PATH))}); const t = m[${JSON.stringify(name)}]; console.log(JSON.stringify({ ok: !(${JSON.stringify(key)} in t[${JSON.stringify(lang)}]) && Object.keys(t[${JSON.stringify(lang)}]).length === ${Object.keys(table[lang]).length - 1} }));`,
    },
    {
      label: `"ko" added to the default languages`,
      file: "add-language.mjs",
      body: addLanguage,
      probe: `const c = await import(${JSON.stringify(join(ROOT, "packages/contracts/src/index.ts"))}); const l = c.SettingsSchema.shape.languages.parse(undefined); console.log(JSON.stringify({ ok: l.includes("ko") && l.length === ${languages.length + 1} }));`,
    },
  ];
  for (const c of cases) {
    const preload = join(tmp, c.file);
    writeFileSync(preload, plugin(c.body));
    // The mutation itself must take: probe it under the same preload.
    const probeFile = join(tmp, `probe-${c.file}`);
    writeFileSync(probeFile, c.probe);
    const p = run(["bun", "--preload", preload, probeFile]);
    if (!p.out.includes('{"ok":true}'))
      throw new Error(`the mutation (${c.label}) did not apply:\n${tail(p.out)}`);
    const r = run(args(preload));
    if (r.code === 0) throw new Error(`the tests naming mail-strings still pass with ${c.label}`);
    if (!r.out.includes("(fail)"))
      throw new Error(
        `the tests with ${c.label} exit non-zero but no test fails (a load error?):\n${tail(r.out)}`,
      );
  }
} catch (err) {
  rmSync(tmp, { recursive: true, force: true });
  fail(err instanceof Error ? err.message : String(err));
}
rmSync(tmp, { recursive: true, force: true });

console.log(
  `PASS: ${tests.join(", ")} pass as the tree is and fail with "${key}" removed from ${lang}, and with a language added to the default of the languages setting`,
);
