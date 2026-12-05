/**
 * Criterion: the same UI source always gives the same pictures, so a change
 * that touches no input of a picture never fails the `screenshots` job.
 *
 * In a throwaway copy of this checkout: take the base's hashes as a push to
 * develop does (`--write`), commit a docs-only change, then run the job's own
 * command (`--base=HEAD^1 --hashes=...`), and once more without hashes, so
 * every picture of both commits is taken and compared. Each run must exit 0,
 * print no "<N> states differ" line and no component marked "(its files are
 * not in this change)". A run that says "no state differs" passes.
 */
import { componentLines, makeCopy } from "./screens-copy.mjs";

const copy = makeCopy();
try {
  const hashes = copy.outside("screens-hashes.json");
  copy.prepare([`--write=${hashes}`]);
  copy.change("docs/lessons.md", "\nA docs-only line.\n", "docs only");

  const runs = [["--base=HEAD^1", `--hashes=${hashes}`], ["--base=HEAD^1"]];
  const problems = [];
  const said = [];
  for (const args of runs) {
    const r = copy.screens(args);
    const lines = r.text.split("\n");
    const first = lines.find((l) => l.startsWith("ui screenshots:")) ?? "";
    said.push(first);
    const counted = lines.filter((l) => /\b\d+ states? differs?\b/.test(l));
    const surprises = lines.filter((l) => l.includes("(its files are not in this change)"));
    if (r.code !== 0 || counted.length > 0 || surprises.length > 0) {
      problems.push(
        `ui:screens ${args.join(" ")} on a docs-only change: exit ${r.code}\n${first}\n${componentLines(r.text).join("\n")}`,
      );
    }
  }
  if (problems.length > 0) {
    console.error(problems.join("\n\n"));
    process.exitCode = 1;
  } else {
    console.log(
      `proved: a docs-only change passes the screenshots job with no state that differs, with the base's hashes and without (${said.join(" / ")})`,
    );
  }
} finally {
  copy.done();
}
