/**
 * Helper for the screens-determinism checks: a throwaway git repository
 * holding a copy of this checkout's files (tracked and new, as they are on
 * disk), with its own dependencies, where `apps/web/scripts/screens.ts` can
 * run as the `screenshots` job runs it, without touching this checkout or
 * its `.ui-screens/`. Everything is removed by `done()`.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, lstatSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const GIT = [
  "-c",
  "user.name=screens-check",
  "-c",
  "user.email=screens-check@example.invalid",
  "-c",
  "commit.gpgsign=false",
  "-c",
  "core.hooksPath=/dev/null",
];

/** Runs a command; returns its exit code and everything it printed. */
export function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 512 * 1024 * 1024,
    env: { ...process.env, CI: process.env.CI ?? "" },
  });
  if (r.error) throw r.error;
  return { code: r.status, text: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

/** Runs a command that must work: a failure here is a setup error, not a verdict. */
function must(cmd, args, cwd) {
  const r = run(cmd, args, cwd);
  if (r.code !== 0) throw new Error(`setup: ${cmd} ${args.join(" ")} failed:\n${r.text}`);
  return r.text;
}

export function makeCopy() {
  const root = process.cwd();
  const temp = mkdtempSync(join(tmpdir(), "screens-determinism-"));
  const repo = join(temp, "repo");
  try {
    return fill(root, temp, repo);
  } catch (error) {
    rmSync(temp, { recursive: true, force: true });
    throw error;
  }
}

function fill(root, temp, repo) {
  const files = must("git", ["ls-files", "-z", "-c", "-o", "--exclude-standard"], root)
    .split("\0")
    .filter((f) => f !== "");
  for (const file of new Set(files)) {
    const from = join(root, file);
    if (!existsSync(from) || lstatSync(from).isDirectory()) continue;
    cpSync(from, join(repo, file), { verbatimSymlinks: true });
  }
  must("git", ["init", "-q", "-b", "develop"], repo);
  const commit = (message) => {
    must("git", [...GIT, "add", "-A"], repo);
    must("git", [...GIT, "commit", "-q", "--no-verify", "-m", message], repo);
  };
  commit("base");
  must("bun", ["install", "--frozen-lockfile"], repo);
  return {
    repo,
    /** A file outside the copy, so it is not part of any change. */
    outside: (name) => join(temp, name),
    /** Appends text to a file of the copy and commits it. */
    change(file, text, message) {
      appendFileSync(join(repo, file), text);
      commit(message);
    },
    /** `bun apps/web/scripts/screens.ts <args>` in the copy. */
    screens: (args) => run("bun", ["apps/web/scripts/screens.ts", ...args], repo),
    /** The same, for a step that only prepares and must work. */
    prepare(args) {
      const r = run("bun", ["apps/web/scripts/screens.ts", ...args], repo);
      if (r.code !== 0) throw new Error(`setup: screens.ts ${args.join(" ")} failed:\n${r.text}`);
      return r.text;
    },
    done: () => rmSync(temp, { recursive: true, force: true }),
  };
}

/** The lines of a run that name a component. */
export const componentLines = (text) => text.split("\n").filter((l) => /^ {2}\w+: /.test(l));
