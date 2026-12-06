/**
 * Every third-party action in `.github` is pinned to a full commit SHA
 * (security review, #97): a tag can be moved to other code, a commit
 * cannot. Several jobs hold Cloudflare tokens, provider keys or write
 * permissions. Local actions (`./...`) are this repository's own code.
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

describe("actions are pinned to a commit", () => {
  for (const file of yamlFiles(join(ROOT, ".github"))) {
    test(relative(ROOT, file), () => {
      const unpinned = readFileSync(file, "utf8")
        .split("\n")
        .map((line) => /^\s*-?\s*uses:\s*([^\s#]+)/.exec(line)?.[1])
        .filter((ref): ref is string => ref !== undefined && !ref.startsWith("./"))
        .filter((ref) => !/@[0-9a-f]{40}$/.test(ref));
      expect(unpinned).toEqual([]);
    });
  }
});
