/**
 * `bun run export` against a local bare repository (#85): a second export
 * to a branch other than the remote's default continues that branch.
 */
import { Database as SQLite } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "../apps/pipeline/src/local/migrate.ts";
import { main } from "./export.ts";

const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@example.invalid",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@example.invalid",
};

function git(args: string[]): string {
  const r = spawnSync("git", args, { encoding: "utf8", env });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout;
}

describe("bun run export", () => {
  test("exports twice to a non-default branch, and an unchanged export pushes nothing", () => {
    const dir = mkdtempSync(join(tmpdir(), "bd-export-test-"));
    const saved = { ...process.env };
    Object.assign(process.env, env);
    try {
      const repo = join(dir, "data.git");
      git(["init", "--quiet", "--bare", "--initial-branch=main", repo]);
      const db = new SQLite(join(dir, "content.db"), { create: true });
      migrate(db);
      db.close();
      const args = ["--data-dir", dir, "--repo", repo, "--branch", "mirror"];
      expect(main(args, env)).toBe(0);
      const first = git(["-C", repo, "rev-parse", "refs/heads/mirror"]).trim();
      expect(main(args, env)).toBe(0); // unchanged: no new commit
      expect(git(["-C", repo, "rev-parse", "refs/heads/mirror"]).trim()).toBe(first);
      const db2 = new SQLite(join(dir, "content.db"));
      db2.run(
        "INSERT INTO topics (id, slug, name, state, created_at) VALUES ('t', 's', 'n', 'echo', 1)",
      );
      db2.close();
      expect(main(args, env)).toBe(0);
      const log = git(["-C", repo, "log", "--format=%H", "refs/heads/mirror"]).trim().split("\n");
      expect(log).toEqual([expect.any(String), first]);
    } finally {
      process.env = saved;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
