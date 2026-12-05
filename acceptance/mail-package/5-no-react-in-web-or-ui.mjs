// Criterion 5: a test fails when a package.json under apps/web or
// packages/ui lists react or react-dom. Finds the repository's tests about
// it, needs them to pass as the tree is, then lists react in
// apps/web/package.json and react-dom in packages/ui/package.json (one at a
// time) and needs them to fail. Each manifest is restored afterwards.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fail, ROOT, read, run, tail, testFiles } from "./mail-helpers.mjs";

const candidates = testFiles().filter((f) => {
  const s = read(f);
  return /\breact\b|react-dom/i.test(s) && /package\.json|manifest/i.test(s);
});
if (candidates.length === 0) fail("no test file mentions react together with package.json");
const args = ["bun", "test", ...candidates.map((f) => `./${f}`)];

const base = run(args);
if (base.code !== 0) fail(`the tests fail on the tree as it is:\n${tail(base.out)}`);

const mutations = [
  { file: "apps/web/package.json", field: "dependencies", name: "react" },
  { file: "packages/ui/package.json", field: "devDependencies", name: "react-dom" },
  { file: "apps/web/package.json", field: "devDependencies", name: "react-dom" },
  { file: "packages/ui/package.json", field: "dependencies", name: "react" },
];
const originals = new Map(mutations.map((m) => [m.file, readFileSync(join(ROOT, m.file), "utf8")]));
const restoreAll = () => {
  for (const [file, text] of originals) {
    if (readFileSync(join(ROOT, file), "utf8") !== text) writeFileSync(join(ROOT, file), text);
  }
};
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(sig, () => {
    restoreAll();
    process.exit(130);
  });
}

const missed = [];
try {
  for (const m of mutations) {
    const pkg = JSON.parse(originals.get(m.file));
    pkg[m.field] = { ...(pkg[m.field] ?? {}), [m.name]: "19.2.0" };
    writeFileSync(join(ROOT, m.file), `${JSON.stringify(pkg, null, 2)}\n`);
    const r = run(args);
    restoreAll();
    const failLines = r.out.split("\n").filter((l) => l.includes("(fail)"));
    const aboutReact =
      failLines.some((l) => /react/i.test(l)) ||
      /^(?!\(pass\)).*react.*package\.json|^(?!\(pass\)).*package\.json.*react/im.test(r.out);
    if (r.code === 0 || failLines.length === 0 || !aboutReact)
      missed.push(`${m.name} in ${m.file} ${m.field}`);
  }
} finally {
  restoreAll();
}
if (missed.length) fail(`no test fails (about react) when a manifest lists: ${missed.join("; ")}`);

console.log(
  `PASS: ${candidates.join(", ")} pass as the tree is and fail when react or react-dom is listed in apps/web/package.json or packages/ui/package.json (${mutations.length} cases, restored)`,
);
