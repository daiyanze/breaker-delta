/**
 * Whether `develop` may deploy the docs now, between releases (ADR 0028,
 * section 6, amended for #561: the owner's ask, 2026-12-11).
 *
 *   bun apps/docs/scripts/docs-only.ts <base> <head>
 *
 * Prints `yes` when every commit in `<base>..<head>` (merges left out) that
 * changes the docs' text changes nothing else: then the docs on `<head>`
 * differ from the released ones (`<base>`, `main`) only by docs fixes, and
 * deploying them shows no feature that is not released. Otherwise prints
 * `no` and the commits that hold the docs back until the next release.
 */

/** The docs' text: the Markdown and the file generated from it. */
export const DOCS_PATHS = [/^docs\/guide\//, /^apps\/docs\/src\/core\/content\.gen\.ts$/];

export const isDocs = (file: string): boolean => DOCS_PATHS.some((re) => re.test(file));

export interface Commit {
  sha: string;
  files: readonly string[];
}

/** The commits that change the docs' text together with anything else. */
export function blocking(commits: readonly Commit[]): string[] {
  return commits.filter((c) => c.files.some(isDocs) && !c.files.every(isDocs)).map((c) => c.sha);
}

function git(...args: string[]): string {
  const r = Bun.spawnSync(["git", ...args], { stderr: "pipe" });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr.toString().trim()}`);
  return r.stdout.toString();
}

if (import.meta.main) {
  const [base, head] = process.argv.slice(2);
  if (!base || !head) throw new Error("usage: bun apps/docs/scripts/docs-only.ts <base> <head>");
  const shas = git("rev-list", "--no-merges", `${base}..${head}`).split("\n").filter(Boolean);
  const commits = shas.map((sha) => ({
    sha,
    files: git("diff-tree", "--no-commit-id", "--name-only", "-r", sha).split("\n").filter(Boolean),
  }));
  const held = blocking(commits);
  console.log(held.length === 0 ? "yes" : ["no", ...held].join("\n"));
}
