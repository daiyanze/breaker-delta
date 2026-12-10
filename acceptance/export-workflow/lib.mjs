// Helper for the export-workflow checks (not a check).
//
// sim(mode) runs the repository's scheduled export workflow as GitHub
// Actions would on its schedule, with Cloudflare and the public data
// repository replaced by local stand-ins and no network (sim.ts says how),
// and returns what happened. mode "setup": the owner has named the
// repository and given its push credential; mode "bare": the owner has set
// nothing up for the export (the Cloudflare secrets exist, as today).
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const here = dirname(fileURLToPath(import.meta.url));

export function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

/** A temporary folder, removed when the process exits. */
export function scratch() {
  const dir = mkdtempSync(join(tmpdir(), "bd-export-wf-check-"));
  process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export function sim(mode, dir) {
  const out = execFileSync("bun", [join(here, "sim.ts"), mode, dir], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 1_200_000,
    maxBuffer: 1 << 28,
  });
  return JSON.parse(out.trim().split("\n").pop());
}

/** Fails unless the simulation found a scheduled workflow that runs the export. */
export function requireWorkflow(r) {
  if (r.workflows.length === 0) {
    fail(
      `no workflow in .github/workflows runs the export on a schedule (scheduled workflows: ${r.scheduled.join(", ") || "none"}; none runs \`bun run export\`, scripts/export.ts or \`d1 export\`)`,
    );
  }
}

export function failedSteps(r) {
  return r.steps.filter((s) => s.outcome === "failure");
}

export function describeFailures(r) {
  return failedSteps(r)
    .map((s) => `step "${s.name}" exited ${s.exit}: ${s.tail}`)
    .join("; ");
}

const gitEnv = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };

/** Writes the tree of the newest pushed branch of `repo` into `dest`. */
export function checkoutNewest(repo, ref, dest) {
  mkdirSync(dest, { recursive: true });
  const tar = execFileSync("git", ["--git-dir", repo, "archive", "--format=tar", ref], {
    env: gitEnv,
    maxBuffer: 1 << 30,
  });
  execFileSync("tar", ["-x", "-C", dest], { input: tar });
}

/** Every object in `repo` (every commit, tree and blob), gzip blobs unpacked too. */
export function allObjects(repo) {
  const list = execFileSync(
    "git",
    ["--git-dir", repo, "cat-file", "--batch-all-objects", "--batch-check=%(objectname) %(objecttype)"],
    { env: gitEnv, encoding: "utf8", maxBuffer: 1 << 30 },
  )
    .split("\n")
    .filter(Boolean)
    .map((l) => l.split(" "));
  const bodies = [];
  for (const [id, type] of list) {
    const body = execFileSync("git", ["--git-dir", repo, "cat-file", type, id], {
      env: gitEnv,
      maxBuffer: 1 << 30,
    });
    bodies.push(body);
    if (type === "blob" && body[0] === 0x1f && body[1] === 0x8b) {
      try {
        bodies.push(gunzipSync(body));
      } catch {}
    }
  }
  return bodies;
}
