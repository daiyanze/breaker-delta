// Criterion 3: `bun run typecheck` passes with the template imported from
// the pipeline core, in the pipeline's three tsconfigs and in apps/local.
// Also the package's own typecheck setup: packages/mail/tsconfig.json
// extends the base, package.json has `typecheck`, and every .tsx starts
// with the React pragma (the repository's pragma test passes).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fail, ROOT, read, run, tail } from "./mail-helpers.mjs";

if (!existsSync(join(ROOT, "packages/mail/tsconfig.json")))
  fail("packages/mail/tsconfig.json does not exist");
const tsconfig = Bun.JSONC
  ? Bun.JSONC.parse(read("packages/mail/tsconfig.json"))
  : JSON.parse(read("packages/mail/tsconfig.json"));
const ext = [tsconfig.extends].flat().filter(Boolean);
if (
  !ext.some(
    (e) => /(^|\/)tsconfig\.base\.json$/.test(e) && existsSync(join(ROOT, "packages/mail", e)),
  )
) {
  fail(
    `packages/mail/tsconfig.json does not extend tsconfig.base.json (extends: ${JSON.stringify(tsconfig.extends)})`,
  );
}
const pkg = JSON.parse(read("packages/mail/package.json"));
if (pkg.name !== "@bd/mail") fail(`packages/mail/package.json is named ${pkg.name}, not @bd/mail`);
if (!pkg.scripts?.typecheck) fail("packages/mail/package.json has no typecheck script");
const deps = { ...pkg.dependencies, ...pkg.devDependencies };
if (!deps.react) fail("packages/mail/package.json does not depend on react");
if (!Object.keys(deps).some((d) => d === "react-email" || d.startsWith("@react-email/"))) {
  fail("packages/mail/package.json does not depend on react-email or an @react-email/ package");
}
const lock = read("bun.lock");
if (!lock.includes('"packages/mail"') || !lock.includes('"@bd/mail"'))
  fail("bun.lock has no packages/mail workspace (@bd/mail)");

function walk(dir, test) {
  let out = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out = out.concat(walk(p, test));
    else if (test(name)) out.push(p);
  }
  return out;
}
const tsx = walk(join(ROOT, "packages/mail"), (n) => n.endsWith(".tsx"));
if (tsx.length === 0) fail("packages/mail has no .tsx template");
const noPragma = tsx.filter(
  (f) => readFileSync(f, "utf8").split(/\r?\n/, 1)[0] !== "/** @jsxImportSource react */",
);
if (noPragma.length)
  fail(`not starting with the React pragma: ${noPragma.map((f) => relative(ROOT, f)).join(", ")}`);
const pragma = run(["bun", "test", "./scripts/jsx-pragma.test.ts"]);
if (pragma.code !== 0) fail(`scripts/jsx-pragma.test.ts fails:\n${tail(pragma.out)}`);

const importers = walk(
  join(ROOT, "apps/pipeline/src/core"),
  (n) => /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n),
).filter((f) => /(?:import|export)\s[^;]*?from\s*["']@bd\/mail["']/.test(readFileSync(f, "utf8")));
if (importers.length === 0)
  fail("no file of apps/pipeline/src/core (tests aside) imports @bd/mail");

const tsc = join(ROOT, "node_modules/.bin/tsc");
const configs = [
  "apps/pipeline/tsconfig.json",
  "apps/pipeline/tsconfig.cloudflare.json",
  "apps/pipeline/tsconfig.bun.json",
  "apps/local/tsconfig.json",
];
for (const cfg of configs) {
  const r = run([tsc, "--noEmit", "--listFilesOnly", "-p", cfg]);
  if (!/(\/packages\/mail\/src\/|\/node_modules\/@bd\/mail\/src\/)/.test(r.out)) {
    fail(
      `the program of ${cfg} does not reach packages/mail/src (the template is not imported there)`,
    );
  }
}

const tc = run(["bun", "run", "typecheck"]);
if (tc.code !== 0) fail(`bun run typecheck fails:\n${tail(tc.out, 25)}`);

console.log(
  `PASS: bun run typecheck passes; ${relative(ROOT, importers[0])} imports @bd/mail and the template is in the programs of ${configs.join(", ")}; packages/mail/tsconfig.json extends the base, package.json has typecheck and React Email, bun.lock has the workspace, ${tsx.length} .tsx with the React pragma`,
);
