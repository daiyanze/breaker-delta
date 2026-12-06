// Helper for the export checks (not a check).
//
// The surface the checks drive, run from the repository root:
//
//   bun run export --data-dir <dir> --repo <git remote>
//     Exports the content database of the local-mode data folder <dir>
//     (<dir>/content.db) by the table allow-list, commits it, and pushes it
//     to the git repository <git remote> (the public data repository; here a
//     local bare repository, so no network). Exits 0 when pushed.
//
//   bun run restore --from <folder> --data-dir <dir>
//     Rebuilds a content database from an export: <folder> holds the files
//     of the export as pushed (a checkout of the data repository). Writes
//     <dir>/content.db. Exits 0 when done.
//
// Git runs with no global or system config, and a fixed identity in the
// environment, so the owner's own git settings play no part.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

export const gitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Export Check",
  GIT_AUTHOR_EMAIL: "export-check@example.invalid",
  GIT_COMMITTER_NAME: "Export Check",
  GIT_COMMITTER_EMAIL: "export-check@example.invalid",
};

/** A temporary folder, removed when the process exits. */
export function scratch() {
  const dir = mkdtempSync(join(tmpdir(), "bd-export-check-"));
  process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Makes the data folder (setup.ts); returns its markers and a topic slug. */
export function makeDataDir(dir) {
  const out = execFileSync("bun", [join(here, "setup.ts"), dir], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(out.trim().split("\n").pop());
}

export function git(args, opts = {}) {
  return execFileSync("git", args, { encoding: "utf8", env: gitEnv, maxBuffer: 1 << 30, ...opts });
}

/** A new empty bare repository: the stand-in for the public data repository. */
export function bareRepo(path) {
  mkdirSync(path, { recursive: true });
  git(["init", "--quiet", "--bare", "--initial-branch=main", path]);
  return path;
}

function runOrFail(label, args) {
  const r = spawnSync("bun", ["run", ...args], {
    encoding: "utf8",
    env: gitEnv,
    timeout: 300_000,
    maxBuffer: 1 << 28,
  });
  if (r.status !== 0) {
    const tail = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim().split("\n").slice(-5).join(" | ");
    fail(`${label} exited ${r.status ?? r.signal}: ${tail}`);
  }
}

export function runExport(dataDir, repo) {
  runOrFail("bun run export", ["export", "--data-dir", dataDir, "--repo", repo]);
}

export function runRestore(from, dataDir) {
  runOrFail("bun run restore", ["restore", "--from", from, "--data-dir", dataDir]);
}

/** The branch refs of a bare repository, newest commit first. */
export function refs(repo) {
  return git([
    "--git-dir",
    repo,
    "for-each-ref",
    "--sort=-committerdate",
    "--format=%(refname)",
    "refs/heads",
  ])
    .split("\n")
    .filter(Boolean);
}

/** Writes the tree of the newest pushed branch into `dest`. */
export function checkoutNewest(repo, dest) {
  const [ref] = refs(repo);
  if (!ref) fail("the export pushed no branch to the data repository");
  mkdirSync(dest, { recursive: true });
  const tar = execFileSync("git", ["--git-dir", repo, "archive", "--format=tar", ref], {
    env: gitEnv,
    maxBuffer: 1 << 30,
  });
  execFileSync("tar", ["-x", "-C", dest], { input: tar });
  return ref;
}
