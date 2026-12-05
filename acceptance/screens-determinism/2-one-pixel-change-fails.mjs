/**
 * Criterion: a real change, even one pixel, still fails the `screenshots` job.
 *
 * In a throwaway copy of this checkout: take the base's hashes (`--write`),
 * then commit a change outside any component's folder that moves one
 * component, WriterScores, down by one pixel (it is taken in every language,
 * Chinese and Japanese included). The job's command (`--base=HEAD^1
 * --hashes=...`), and the same without hashes, which takes and compares
 * every picture of both commits, must each fail and name that component,
 * and only that one, as the change it did not expect.
 */
import { componentLines, makeCopy } from "./screens-copy.mjs";

const copy = makeCopy();
try {
  const hashes = copy.outside("screens-hashes.json");
  copy.prepare([`--write=${hashes}`]);
  copy.change(
    "packages/ui/src/styles/base.css",
    "\n@layer patterns {\n  .WriterScores {\n    translate: 0 1px;\n  }\n}\n",
    "move WriterScores by one pixel",
  );

  const runs = [["--base=HEAD^1", `--hashes=${hashes}`], ["--base=HEAD^1"]];
  const problems = [];
  const said = [];
  for (const args of runs) {
    const r = copy.screens(args);
    const lines = componentLines(r.text);
    const named = lines.map((l) => l.trim().split(":")[0]);
    const unexpected = /^Not expected: (.*)\. Fix it/m.exec(r.text)?.[1] ?? "";
    const first = r.text.split("\n").find((l) => l.startsWith("ui screenshots:")) ?? "";
    said.push(first.replace(/ \(pictures.*$/, ""));
    const ok =
      r.code === 1 &&
      named.length === 1 &&
      named[0] === "WriterScores" &&
      lines[0].includes("(its files are not in this change)") &&
      unexpected === "WriterScores";
    if (!ok) {
      problems.push(
        `ui:screens ${args.join(" ")} after a one-pixel move of WriterScores: expected exit 1 naming WriterScores alone; got exit ${r.code}, components: ${named.join(", ") || "none"}\n${first}\n${lines.join("\n")}`,
      );
    }
  }
  if (problems.length > 0) {
    console.error(problems.join("\n\n"));
    process.exitCode = 1;
  } else {
    console.log(
      `proved: a one-pixel move of WriterScores fails the screenshots job and names WriterScores alone, with the base's hashes and without (${said.join(" / ")})`,
    );
  }
} finally {
  copy.done();
}
