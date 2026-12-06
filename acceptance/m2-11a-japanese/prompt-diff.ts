// Helper for check 1, run with bun. Builds the shipped summarize prompt's
// messages for every committed summarize case that asks for Japanese, and the
// messages `summarize-v1` built for the same case (its source read from git at
// the commit the request started from, imported from a temporary folder that
// is removed). Prints JSON: the versions, and per case the lines the shipped
// prompt now sends that v1 did not, without lines that carry case text.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PROMPTS } from "../../packages/judge/src/index.ts";
import { COMMITTED_CASES, loadCases } from "../../scripts/eval-cases.ts";

/** The last commit before the request's work; it ships `summarize-v1`. */
const BASE = "d45423e9";

const source = execFileSync("git", ["show", `${BASE}:packages/judge/src/summarize-prompt.ts`], {
  encoding: "utf8",
});
const dir = mkdtempSync(join(tmpdir(), "bd-summarize-v1-"));
let old: { SUMMARIZE_PROMPT: { version: string; messages: (i: unknown) => { content: string }[] } };
try {
  const file = join(dir, "summarize-prompt.ts");
  writeFileSync(file, source);
  old = await import(file);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

const shipped = PROMPTS.summarize;
if (!shipped) throw new Error("no summarize prompt ships");

const lines = (messages: { content: string }[]) =>
  messages
    .flatMap((m) => m.content.split("\n"))
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

const cases = loadCases(COMMITTED_CASES, { committed: true }).summarize.filter((c) =>
  c.input.languages.includes("ja"),
);
const out = cases.map((c) => {
  const before = new Set(lines(old.SUMMARIZE_PROMPT.messages(c.input)));
  // Case text (topic, titles, excerpts, pages) is not guidance: drop any line holding it.
  const caseText = [
    c.input.name,
    ...c.input.echoes.flatMap((e) => [e.title, e.summary ?? "", e.page ?? ""]),
  ]
    .map((s) => JSON.stringify(s).slice(1, -1))
    .filter((s) => s.length >= 8);
  const added = lines(shipped.messages(c.input)).filter(
    (l) => !before.has(l) && !caseText.some((t) => l.includes(t) || l.includes(t.slice(0, 40))),
  );
  return { id: c.id, added };
});

console.log(
  JSON.stringify({
    oldVersion: old.SUMMARIZE_PROMPT.version,
    version: shipped.version,
    cases: out,
  }),
);
