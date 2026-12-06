/**
 * Third-party actions in `.github` are pinned to a full commit SHA
 * (security review, #97): a tag can be moved to other code, a commit
 * cannot. Several jobs hold Cloudflare tokens, provider keys or write
 * permissions. Local actions (`./...`) are this repository's own code.
 *
 * Each file is read with the YAML parser (lesson L14), and every `uses:`
 * GitHub runs is checked: a job's reusable workflow (`jobs.*.uses`), a
 * job's steps (`jobs.*.steps[].uses`) and a composite action's steps
 * (`runs.steps[].uses`), in any YAML form (block, flow, quoted).
 */
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dir, "..");

function yamlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return yamlFiles(path);
    return /\.ya?ml$/.test(e.name) ? [path] : [];
  });
}

type Doc = Record<string, unknown> | null;
const record = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const usesOf = (v: unknown): string[] => {
  const u = record(v)?.uses;
  return typeof u === "string" ? [u] : [];
};

/** Every `uses:` of a workflow or composite action, as GitHub reads it. */
function usesIn(doc: Doc): string[] {
  const jobs = Object.values(record(doc?.jobs) ?? {});
  const steps = [...jobs.flatMap((j) => list(record(j)?.steps)), ...list(record(doc?.runs)?.steps)];
  return [...jobs.flatMap(usesOf), ...steps.flatMap(usesOf)];
}

/** The refs that are neither local nor pinned to a 40-hex commit. */
function unpinned(doc: Doc): string[] {
  return usesIn(doc).filter((ref) => !ref.startsWith("./") && !/@[0-9a-f]{40}$/.test(ref));
}

const parse = (text: string) => Bun.YAML.parse(text) as Doc;

describe("the reader sees every form of `uses:`", () => {
  test("block, flow and quoted steps, job-level and composite", () => {
    const doc = parse(`
jobs:
  a:
    steps:
      - uses: actions/checkout@v4
      - { uses: actions/cache@v4 }
      - "uses": "oven-sh/setup-bun@v2"
      - run: "echo uses: not/an-action@v1"
  b:
    uses: some/repo/.github/workflows/x.yml@main
`);
    expect(unpinned(doc).sort()).toEqual(
      [
        "actions/cache@v4",
        "actions/checkout@v4",
        "oven-sh/setup-bun@v2",
        "some/repo/.github/workflows/x.yml@main",
      ].sort(),
    );
    expect(unpinned(parse("runs:\n  steps:\n    - uses: actions/cache@v4\n"))).toEqual([
      "actions/cache@v4",
    ]);
  });

  test("a pinned ref, quoted or not, and a local action pass", () => {
    const sha = "11d5960a326750d5838078e36cf38b85af677262";
    const doc = parse(`
jobs:
  a:
    steps:
      - uses: actions/checkout@${sha} # v4.4.0
      - uses: "actions/checkout@${sha}"
      - uses: ./.github/actions/screens-setup
`);
    expect(usesIn(doc)).toHaveLength(3);
    expect(unpinned(doc)).toEqual([]);
  });
});

describe("actions in .github are pinned to a commit", () => {
  for (const file of yamlFiles(join(ROOT, ".github"))) {
    test(relative(ROOT, file), () => {
      const doc = parse(readFileSync(file, "utf8"));
      expect(usesIn(doc).length).toBeGreaterThan(0);
      expect(unpinned(doc)).toEqual([]);
    });
  }
});
