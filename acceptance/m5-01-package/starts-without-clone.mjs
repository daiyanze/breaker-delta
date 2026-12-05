// Criterion: "Starts without cloning the repository."
//
// 1. The real surface: the executable `bun run build:local` packages, copied
//    out of the repository, started with one command from an empty folder,
//    with no bun on PATH, a fresh home, and (on macOS) the repository made
//    unreadable to it. The pipeline and the site must both answer.
// 2. A user without the repository must be able to get that file: a
//    workflow, run on a tag push or a release, builds the executable for
//    Linux, macOS and Windows and publishes it to a GitHub release. Today
//    the executables are only 14-day CI artifacts of pull requests.
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { buildExecutable, root, start, userEnv } from "./exe.mjs";

function fail(message) {
  throw new Error(message);
}

async function main() {
  // 1. The executable alone.
  let surface;
  const { tmp, exe } = buildExecutable();
  try {
    const home = join(tmp, "home");
    const cwd = join(tmp, "empty");
    mkdirSync(home);
    mkdirSync(cwd);
    let argv = [exe];
    let sandboxed = false;
    if (
      process.platform === "darwin" &&
      spawnSync("/usr/bin/sandbox-exec", ["-n", "no-network", "/usr/bin/true"]).status === 0
    ) {
      const profile = `(version 1)(allow default)(deny file-read* (subpath ${JSON.stringify(root)}))`;
      argv = ["/usr/bin/sandbox-exec", "-p", profile, exe];
      sandboxed = true;
    }
    const instance = await start(argv, { cwd, env: userEnv(home) });
    try {
      const health = await (await fetch(`${instance.pipeline}/health`)).json();
      if (health.ok !== true) fail(`pipeline /health answered ${JSON.stringify(health)}`);
      const page = await fetch(`${instance.site}/`);
      const html = await page.text();
      if (page.status !== 200 || !html.includes("<html")) fail(`site / answered ${page.status}`);
    } finally {
      await instance.stop();
    }
    surface = `the packaged executable, alone in an empty folder with no bun on PATH${sandboxed ? " and the repository unreadable" : ""}, started the pipeline and the site with one command`;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  // 2. A published download.
  const dir = join(root, ".github", "workflows");
  const problems = [];
  let found = null;
  for (const name of readdirSync(dir).filter((n) => /\.ya?ml$/.test(n))) {
    let wf;
    try {
      wf = Bun.YAML.parse(readFileSync(join(dir, name), "utf8"));
    } catch {
      continue;
    }
    if (!wf || typeof wf !== "object") continue;
    const on = wf.on ?? wf.true;
    const events = typeof on === "string" ? [on] : Array.isArray(on) ? on : Object.keys(on ?? {});
    const tagPush = on && typeof on === "object" && !Array.isArray(on) && on.push?.tags;
    const triggered = Boolean(tagPush) || events.includes("release");
    const jobs = Object.values(wf.jobs ?? {});
    const steps = jobs.flatMap((j) => j?.steps ?? []);
    const runs = steps.map((s) => String(s?.run ?? "")).join("\n");
    const uses = steps.map((s) => String(s?.uses ?? "")).join("\n");
    const builds = /build:local|bun build[^\n]*--compile/.test(runs);
    const publishes =
      /gh release (create|upload)/.test(runs) ||
      /action-gh-release|release-action|upload-release-asset/.test(uses);
    const text = JSON.stringify(wf).toLowerCase();
    const allOs = /ubuntu|linux/.test(text) && /macos|darwin/.test(text) && /windows/.test(text);
    const canWrite = /"contents":"write"/.test(JSON.stringify(wf));
    const missing = [
      !triggered && "a tag-push or release trigger",
      !builds && "a step that builds the executable",
      !allOs && "Linux, macOS and Windows",
      !publishes && "a step that publishes to a GitHub release",
      !canWrite && "contents: write permission",
    ].filter(Boolean);
    if (missing.length === 0) {
      found = name;
      break;
    }
    if (builds || publishes) problems.push(`${name} lacks ${missing.join(", ")}`);
  }
  if (!found) {
    fail(
      `${surface}, but no workflow publishes it for a user to download without cloning${problems.length ? ` (${problems.join("; ")})` : ""}`,
    );
  }

  console.log(
    `PASS: ${surface}, and .github/workflows/${found} publishes it to a GitHub release for Linux, macOS and Windows`,
  );
}

try {
  await main();
} catch (err) {
  console.error(`FAIL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
