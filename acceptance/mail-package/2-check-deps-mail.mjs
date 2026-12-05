// Criterion 2: a check-deps test shows apps/web importing @bd/mail is
// reported. Runs check-deps' own `violations` on a scratch tree: every web
// area, apps/local and @bd/ui importing @bd/mail is reported, the pipeline
// core is not; check-deps has a rule for packages/mail/src; its test file
// names the case and passes, and the repository passes check-deps.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fail, ROOT, read, run, tail } from "./mail-helpers.mjs";

const { RULES, violations } = await import(join(ROOT, "scripts/check-deps.ts"));
if (!RULES.some((r) => r.dir === "packages/mail/src" || r.dir.startsWith("packages/mail/src/"))) {
  fail("scripts/check-deps.ts has no rule for packages/mail/src");
}

const forbidden = [
  "apps/web/src/core/mail.ts",
  "apps/web/src/local/mail.ts",
  "apps/web/src/cloudflare/mail.ts",
  "apps/web/src/queries/mail.ts",
  "apps/web/src/mail.ts",
  "apps/local/mail.ts",
  "packages/ui/src/runtime/mail.ts",
  "packages/ui/src/patterns/Mail/mail.ts",
];
const allowed = "apps/pipeline/src/core/mail.ts";
const tmp = mkdtempSync(join(tmpdir(), "onus-mail-deps-"));
let found;
try {
  for (const path of [...forbidden, allowed]) {
    mkdirSync(dirname(join(tmp, path)), { recursive: true });
    writeFileSync(
      join(tmp, path),
      'import { renderConfirm } from "@bd/mail";\nexport { renderConfirm };\n',
    );
  }
  found = violations(tmp).join("\n");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
const missed = forbidden.filter((p) => !found.includes(`${p} imports "@bd/mail"`));
if (missed.length) fail(`check-deps does not report @bd/mail imported from: ${missed.join(", ")}`);
if (found.includes(`${allowed} imports "@bd/mail"`))
  fail("check-deps reports the pipeline core importing @bd/mail");

const agents = read("AGENTS.md");
const map = agents.slice(agents.indexOf("## Architecture map"), agents.indexOf("## Invariants"));
if (!map.includes("`packages/mail`"))
  fail("the architecture map of AGENTS.md does not name `packages/mail`");

const testText = read("scripts/check-deps.test.ts");
if (!testText.includes("@bd/mail") || !/apps\/web/.test(testText)) {
  fail("scripts/check-deps.test.ts has no test of apps/web importing @bd/mail");
}
const t = run(["bun", "test", "./scripts/check-deps.test.ts"]);
if (t.code !== 0) fail(`scripts/check-deps.test.ts fails:\n${tail(t.out)}`);
const c = run(["bun", "scripts/check-deps.ts"]);
if (c.code !== 0) fail(`bun scripts/check-deps.ts fails on the repository:\n${tail(c.out)}`);

console.log(
  `PASS: check-deps reports @bd/mail imported from ${forbidden.length} non-pipeline areas (apps/web's included), allows it in the pipeline core, has a packages/mail/src rule; its test names the case and passes; the repository passes check-deps; AGENTS.md's architecture map names packages/mail`,
);
