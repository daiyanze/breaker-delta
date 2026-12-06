// Criterion: "Each platform completes a run from a clean environment by
// following the docs" - on the platform this check runs on.
//
// The owner's decision: a GitHub Actions job, on a fresh runner of each OS,
// follows the documented setup and completes one run in local mode. This
// check finds that job (a job on a GitHub-hosted runner of this OS whose
// steps, or a script they run, read README.md or the document with the
// Quickstart) and runs its steps for this OS here, as the runner would:
//   - the checkout is a clean clone of this working tree (tracked and new
//     files, nothing ignored: no .bd-data, no dist), in a fresh folder, with a
//     fresh home folder;
//   - what needs the network is replaced by what is already here: setup-bun
//     (Bun runs this check), `bun install` (node_modules are copied in and
//     the registry points nowhere, so it finds nothing to fetch), `git clone`
//     of the project (clones the clean copy), the Bun installer (a no-op);
//   - sources are the recorded fixtures and the model the fake driver, unless
//     the job sets them.
// The job must end with every step passing. Then the check replaces each
// command of the Quickstart in that clean copy with `true` and runs the job
// again: it must now fail. That proves the job runs the commands the docs
// give (not a copy of them) and that it checks a run was completed (a job
// that only exits 0 would pass both times).
import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";
import {
  contextFor,
  followsDocs,
  interpolate,
  jobs,
  PLATFORMS,
  quickstartDoc,
  quickstartSection,
  root,
  stepsFor,
  thisPlatform,
} from "./workflow.mjs";

const MAX_JOB_MS = 20 * 60_000;

function fail(message) {
  throw new Error(message);
}

function sh(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", ...opts });
  if (r.status !== 0)
    fail(`setup: ${cmd} ${args.join(" ")} failed: ${r.stderr || r.stdout || r.error}`);
  return r.stdout;
}

function which(name) {
  const r = spawnSync("sh", ["-c", `command -v ${name}`], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
}

function portFree(port) {
  return new Promise((ok) => {
    const s = createConnection({ host: "127.0.0.1", port });
    s.once("connect", () => {
      s.destroy();
      ok(false);
    });
    s.once("error", () => ok(true));
  });
}

// ------------------------------------------------------------ the clean copy

/** node_modules folders of the checkout, relative paths. */
function moduleDirs() {
  const out = [];
  if (existsSync(join(root, "node_modules"))) out.push("node_modules");
  for (const area of ["apps", "packages"]) {
    const dir = join(root, area);
    if (!existsSync(dir)) continue;
    for (const name of spawnSync("ls", [dir], { encoding: "utf8" }).stdout.split("\n")) {
      if (name && existsSync(join(dir, name, "node_modules")))
        out.push(`${area}/${name}/node_modules`);
    }
  }
  return out;
}

const cpModules = process.platform === "darwin" ? "cp -cR" : "cp -a";

/** The working tree as a fresh git repository: tracked and new files, nothing ignored. */
function cleanCopy(dest) {
  mkdirSync(dest, { recursive: true });
  const files = sh("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: root })
    .split("\0")
    .filter(Boolean);
  for (const f of files) {
    const src = join(root, f);
    let st;
    try {
      st = lstatSync(src);
    } catch {
      continue; // deleted in the working tree
    }
    const out = join(dest, f);
    mkdirSync(dirname(out), { recursive: true });
    if (st.isSymbolicLink()) symlinkSync(readlinkSync(src), out);
    else if (st.isFile()) {
      copyFileSync(src, out);
      chmodSync(out, st.mode & 0o777);
    }
  }
  const git = [
    "-c",
    "user.name=check",
    "-c",
    "user.email=check@localhost",
    "-c",
    "commit.gpgsign=false",
  ];
  sh("git", ["init", "-q", "-b", "develop"], { cwd: dest });
  sh("git", ["add", "-A"], { cwd: dest });
  sh("git", [...git, "commit", "-q", "-m", "clean copy"], { cwd: dest });
  return (message) => {
    sh("git", ["add", "-A"], { cwd: dest });
    sh("git", [...git, "commit", "-q", "-m", message], { cwd: dest });
  };
}

function seedModules(dest) {
  for (const d of moduleDirs()) {
    if (!existsSync(join(dest, dirname(d))) || existsSync(join(dest, d))) continue;
    const r = spawnSync("sh", [
      "-c",
      `${cpModules} "$1" "$2"`,
      "_",
      join(root, d),
      join(dest, dirname(d)),
    ]);
    if (r.status !== 0) fail(`setup: could not copy ${d}`);
  }
}

/** Commands on PATH that replace what would use the network. */
function shims(dir, origin) {
  mkdirSync(dir, { recursive: true });
  const realGit = which("git");
  if (!realGit) fail("setup: git is not installed");
  const mods = join(dir, ".modules");
  writeFileSync(mods, `${moduleDirs().join("\n")}\n`);
  writeFileSync(
    join(dir, "git"),
    `#!/bin/sh
# git clone of the project clones the clean copy, then copies node_modules in.
if [ "$1" = clone ]; then
  shift
  url=""; dest=""; skip=""
  for a in "$@"; do
    if [ -n "$skip" ]; then skip=""; continue; fi
    case "$a" in
      --depth|-b|--branch|-o|--origin|-c|--config|--reference|-j|--jobs|--filter) skip=1 ;;
      -*) ;;
      *) if [ -z "$url" ]; then url="$a"; elif [ -z "$dest" ]; then dest="$a"; fi ;;
    esac
  done
  case "$url" in
    *breaker-delta*|*github.com*)
      [ -n "$dest" ] || dest=$(basename "$url" .git)
      ${JSON.stringify(realGit)} clone -q ${JSON.stringify(origin)} "$dest" || exit $?
      while IFS= read -r d; do
        [ -n "$d" ] && [ -d "$dest/$(dirname "$d")" ] && [ ! -e "$dest/$d" ] && ${cpModules} ${JSON.stringify(root)}/"$d" "$dest/$(dirname "$d")/"
      done < ${JSON.stringify(mods)}
      exit 0 ;;
  esac
  exec ${JSON.stringify(realGit)} clone "$@"
fi
exec ${JSON.stringify(realGit)} "$@"
`,
  );
  writeFileSync(
    join(dir, "curl"),
    `#!/bin/sh
# The Bun installer: Bun is already installed. Anything else: no network here.
for a in "$@"; do
  case "$a" in *bun.sh/install*|*bun.com/install*) echo 'exit 0'; exit 0 ;; esac
done
echo "curl: no network in this check" >&2
exit 7
`,
  );
  copyFileSync(join(dir, "curl"), join(dir, "wget"));
  for (const n of ["git", "curl", "wget"]) chmodSync(join(dir, n), 0o755);
}

// -------------------------------------------------------- running the job

function killGroup(pid) {
  try {
    process.kill(-pid, "SIGINT");
  } catch {}
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    try {
      process.kill(-pid, 0);
    } catch {
      return;
    }
    spawnSync("sleep", ["0.2"]);
  }
  try {
    process.kill(-pid, "SIGKILL");
  } catch {}
}

function runStep(script, shell, cwd, env, ms) {
  return new Promise((done) => {
    const child = spawn(shell[0], [...shell.slice(1), script], { cwd, env, detached: true });
    let out = "";
    child.stdout.on("data", (d) => {
      out += d;
    });
    child.stderr.on("data", (d) => {
      out += d;
    });
    const timer = setTimeout(() => {
      out += `\n[check] step timed out after ${ms / 1000}s`;
      killGroup(child.pid);
    }, ms);
    child.on("exit", (code, signal) => {
      clearTimeout(timer);
      done({ code: code ?? signal, out, pid: child.pid });
    });
  });
}

/** Runs the job's steps for this OS in a fresh clone of `origin`; { ok, log, ran }. */
async function runJob(entry, run, scratch, origin, label) {
  const base = join(scratch, label);
  const home = join(base, "home");
  const temp = join(base, "runner-temp");
  const tmp = join(base, "tmp");
  const shimDir = join(base, "shims");
  for (const d of [home, temp, tmp]) mkdirSync(d, { recursive: true });
  shims(shimDir, origin);
  const workspace = join(base, "work", basename(root));
  mkdirSync(dirname(workspace), { recursive: true });
  const files = {
    GITHUB_ENV: join(base, "github_env"),
    GITHUB_PATH: join(base, "github_path"),
    GITHUB_OUTPUT: join(base, "github_output"),
    GITHUB_STEP_SUMMARY: join(base, "step_summary"),
  };
  for (const f of Object.values(files)) writeFileSync(f, "");
  const bunDir = dirname(process.execPath);
  let extraPath = [];
  const wfEnv = { ...(entry.workflow.env ?? {}), ...(entry.job.env ?? {}) };
  const ctxBase = contextFor(run, { temp, workspace });
  const env = {
    PATH: [shimDir, bunDir, process.env.PATH].join(":"),
    HOME: home,
    TMPDIR: tmp,
    LANG: "en_US.UTF-8",
    CI: "true",
    GITHUB_ACTIONS: "true",
    GITHUB_WORKSPACE: workspace,
    GITHUB_EVENT_NAME: "pull_request",
    RUNNER_OS: PLATFORMS[run.platform].os,
    RUNNER_ARCH: ctxBase.runner.arch,
    RUNNER_TEMP: temp,
    BUN_CONFIG_REGISTRY: "http://127.0.0.1:9/",
    NPM_CONFIG_REGISTRY: "http://127.0.0.1:9/",
    BD_SOURCES: "fixtures",
    MODEL_DRIVER: "fake",
    ...files,
  };
  for (const [k, v] of Object.entries(wfEnv)) env[k] = interpolate(v, { ...ctxBase, env });
  const ran = [];
  const log = [];
  const pids = [];
  const deadline = Date.now() + Math.min(MAX_JOB_MS, (entry.job["timeout-minutes"] ?? 20) * 60_000);
  let checkedOut = false;
  try {
    for (const [i, step] of stepsFor(entry, run).entries()) {
      const name = step.name ?? step.uses ?? String(step.run).split("\n")[0];
      if (step.uses) {
        if (/^actions\/checkout@/.test(step.uses)) {
          const path = step.with?.path ? join(workspace, step.with.path) : workspace;
          mkdirSync(dirname(path), { recursive: true });
          sh("git", ["clone", "-q", origin, path]);
          seedModules(path);
          checkedOut = true;
          ran.push(`checkout (clean clone)`);
        } else {
          log.push(`[check] skipped here: ${step.uses}`);
        }
        continue;
      }
      if (step.run === undefined) continue;
      if (!checkedOut) mkdirSync(workspace, { recursive: true });
      const ctx = { ...ctxBase, env };
      const stepEnv = { ...env };
      for (const [k, v] of Object.entries(step.env ?? {})) stepEnv[k] = interpolate(v, ctx);
      if (extraPath.length) stepEnv.PATH = [...extraPath, stepEnv.PATH].join(":");
      const shellName =
        step.shell ??
        entry.job.defaults?.run?.shell ??
        entry.workflow.defaults?.run?.shell ??
        "bash";
      const shell =
        shellName === "bash"
          ? ["bash", "--noprofile", "--norc", "-eo", "pipefail"]
          : shellName === "sh"
            ? ["sh", "-e"]
            : null;
      if (!shell)
        fail(`setup: step "${name}" uses shell ${shellName}, which this check cannot run here`);
      const script = join(base, `step-${i}.sh`);
      writeFileSync(script, interpolate(step.run, ctx));
      const cwd = step["working-directory"]
        ? join(workspace, step["working-directory"])
        : workspace;
      const left = deadline - Date.now();
      if (left <= 0) return { ok: false, log: log.join("\n"), ran, why: "the job ran out of time" };
      const r = await runStep(script, shell, cwd, stepEnv, left);
      pids.push(r.pid);
      log.push(`[check] step "${name}" exit ${r.code}\n${r.out.slice(-3000)}`);
      ran.push(name);
      if (r.code !== 0 && !step["continue-on-error"])
        return { ok: false, log: log.join("\n"), ran, why: `step "${name}" ended with ${r.code}` };
      // GITHUB_ENV and GITHUB_PATH, as the runner reads them after a step.
      for (const line of readFileSync(files.GITHUB_ENV, "utf8").split("\n")) {
        const m = line.match(/^([^=\s]+)=(.*)$/);
        if (m) env[m[1]] = m[2];
      }
      writeFileSync(files.GITHUB_ENV, "");
      extraPath = [
        ...readFileSync(files.GITHUB_PATH, "utf8").split("\n").filter(Boolean).reverse(),
        ...extraPath,
      ];
      writeFileSync(files.GITHUB_PATH, "");
    }
    return { ok: true, log: log.join("\n"), ran };
  } finally {
    for (const pid of pids) killGroup(pid);
  }
}

// ------------------------------------------------------------------ main

async function main() {
  const platform = thisPlatform();
  if (!platform) fail(`setup: no GitHub-hosted runner matches ${process.platform}`);
  const name = PLATFORMS[platform].name;
  const doc = quickstartDoc();
  if (!doc) fail("README.md has no Quickstart and links to no document with one");

  const candidates = [];
  for (const entry of jobs()) {
    const run = entry.runs.find((r) => r.platform === platform);
    if (run && followsDocs(stepsFor(entry, run))) candidates.push({ entry, run });
  }
  if (candidates.length === 0)
    fail(
      `no job in .github/workflows runs on a GitHub-hosted ${name} runner and follows ${relative(root, doc)} (no step, and no script a step runs, reads it)`,
    );

  for (const port of [8787, 8788, 8789])
    if (!(await portFree(port)))
      fail(`setup: port ${port} is in use on this machine; stop what holds it`);

  const scratch = realpathSync(mkdtempSync(join(tmpdir(), "bd-m5-04-")));
  const problems = [];
  try {
    for (const [n, { entry, run }] of candidates.entries()) {
      const where = `${entry.file} job "${entry.id}" (${run.label})`;
      const origin = join(scratch, `origin-${n}`, basename(root));
      const commit = cleanCopy(origin);

      const first = await runJob(entry, run, scratch, origin, `run-${n}`);
      if (!first.ok) {
        problems.push(
          `${where}, run here from a clean clone, failed: ${first.why}\n${first.log.slice(-4000)}`,
        );
        continue;
      }

      // The same job, with every command of the Quickstart made a no-op.
      const docCopy = join(origin, relative(root, doc));
      const section = quickstartSection(readFileSync(docCopy, "utf8"));
      const lines = section.lines.slice();
      let fence = null;
      let replaced = 0;
      for (let i = section.start; i < section.end; i++) {
        const f = lines[i].match(/^\s*(```|~~~)\s*([\w-]*)/);
        if (f) {
          fence = fence === null ? f[2].toLowerCase() : null;
          continue;
        }
        if (fence === null || /^(powershell|ps1?|pwsh|cmd|bat|text|txt)$/.test(fence)) continue;
        if (lines[i].trim() === "" || lines[i].trim().startsWith("#")) continue;
        lines[i] = "true";
        replaced++;
      }
      if (replaced === 0)
        fail(`${relative(root, doc)} "${section.heading}" has no shell commands to follow`);
      writeFileSync(docCopy, lines.join("\n"));
      commit("Quickstart commands replaced by no-ops");
      const second = await runJob(entry, run, scratch, origin, `mutated-${n}`);
      if (second.ok) {
        problems.push(
          `${where} passed, but it still passed with each of the ${replaced} commands of ${relative(root, doc)} "${section.heading}" replaced by \`true\`: it does not follow the docs' commands and check that they complete a run`,
        );
        continue;
      }
      console.log(
        `PASS: ${where}, run here on ${name} from a clean clone with a fresh home folder (${first.ran.length} steps: ${first.ran.join("; ")}), passed; with the ${replaced} commands of ${relative(root, doc)} "${section.heading}" replaced by \`true\` it failed (${second.why}), so it follows the docs' commands and checks they complete a run`,
      );
      return;
    }
    fail(problems.join("\n\n"));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

try {
  await main();
} catch (err) {
  console.error(`FAIL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
