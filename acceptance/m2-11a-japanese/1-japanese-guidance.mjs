// Criterion: "The eval's spot-check reports Japanese at least as readable as
// Chinese for the default summarize chain, on the committed cases."
//
// The spot-check itself calls hosted models and runs only in CI's `evals`
// job (see COVERAGE.md). What this proves offline is the change the request
// asks for, through the prompt the eval and the pipeline use (`PROMPTS`):
// the shipped summarize prompt has a new version, and for every committed
// case that asks for Japanese, the messages it builds carry new guidance
// about Japanese that `summarize-v1` did not send: the lines it adds over v1
// name Japanese (Japanese, 日本語, ja) or are written in Japanese script, and
// hold at least 80 characters. Lines holding case text are left out.
import { execFileSync } from "node:child_process";

const fail = (msg) => {
  console.log(`FAIL: ${msg}`);
  process.exit(1);
};

const r = JSON.parse(
  execFileSync("bun", ["acceptance/m2-11a-japanese/prompt-diff.ts"], { encoding: "utf8" }),
);
if (r.cases.length === 0) fail("no committed summarize case asks for Japanese");
if (r.version === r.oldVersion || r.version === "summarize-v1")
  fail(
    `the shipped summarize prompt is still \`${r.version}\` (change the text, change the version)`,
  );

const japanese = /Japanese|日本語|\bja\b|[぀-ヿ]/;
for (const c of r.cases) {
  const text = c.added.join(" ");
  if (!japanese.test(text) || text.length < 80)
    fail(
      `for case \`${c.id}\` (asks for ja) the \`${r.version}\` messages add ${c.added.length} lines over \`${r.oldVersion}\`, with no Japanese writing guidance of 80 characters or more`,
    );
}
console.log(
  `PASS: shipped summarize prompt \`${r.version}\` (was \`${r.oldVersion}\`) sends new Japanese writing guidance for all ${r.cases.length} committed ja cases`,
);
