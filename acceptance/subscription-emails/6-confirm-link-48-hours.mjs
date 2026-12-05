// Criterion 6: "The confirmation link is valid for 48 hours."
// No subscribe endpoint exists to call yet (#81), so this takes a behaviour
// test in the project's runner. It finds the repository's test files (outside
// acceptance/) that mention a confirmation and 48, runs with `bun test` only
// the tests whose name says 48 hours ("48 hours", "48h", "48 時間", "48 小时"),
// and needs at least two of them to run and every one to pass: the link
// accepted before 48 hours and refused after. Each file it runs must import
// code that is not a test (a relative path or an @bd/ package).
import { fail, read, run, tail, testFiles } from "./helpers.mjs";

const files = testFiles().filter((f) => {
  const s = read(f);
  return /confirm/i.test(s) && /\b48\b/.test(s);
});
if (files.length === 0) fail("no test file mentions a confirmation and 48 hours");

for (const f of files) {
  const imports = [...read(f).matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  if (
    !imports.some((p) => (p.startsWith(".") || p.startsWith("@bd/")) && !/\.test(\.tsx?)?$/.test(p))
  ) {
    fail(`${f} imports no code to test`);
  }
}

const PATTERN = "48 ?(hours?\\b|h\\b|時間|小时|小時)";
const r = run(["bun", "test", ...files.map((f) => `./${f}`), "-t", PATTERN]);
if (/matched 0 tests/.test(r.out)) {
  fail(`no test in ${files.join(", ")} is named for 48 hours (pattern /${PATTERN}/)`);
}
const pass = Number(r.out.match(/(\d+) pass/)?.[1] ?? 0);
const failed = Number(r.out.match(/(\d+) fail/)?.[1] ?? 0);
if (r.code !== 0 || failed > 0) fail(`the 48-hour tests fail:\n${tail(r.out)}`);
if (pass < 2) {
  fail(
    `only ${pass} test named for 48 hours passed; one for a link before 48 hours and one after are needed`,
  );
}
console.log(
  `PASS: ${pass} tests named for the 48-hour confirmation link pass (${files.join(", ")})`,
);
