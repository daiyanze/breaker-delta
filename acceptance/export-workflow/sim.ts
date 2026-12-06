/**
 * Helper for the export-workflow checks (not a check). Runs the repository's
 * scheduled export workflow as GitHub Actions would on its schedule, on this
 * machine, with no network:
 *
 *   bun sim.ts <setup|bare> <scratch dir>
 *
 * The workflow is every file in `.github/workflows` with an `on.schedule`
 * trigger whose text runs the export (`bun run export`, `scripts/export.ts`
 * or `d1 export`). Its jobs run in `needs` order, with `github.event_name`
 * `schedule` on `refs/heads/develop`. Job and step `if:` conditions and
 * `${{ }}` expressions are evaluated (contexts github, vars, secrets, env,
 * steps, needs, runner; functions success, failure, always, cancelled,
 * contains, startsWith, endsWith, format, toJSON, fromJSON, hashFiles).
 * `run:` steps run with bash -eo pipefail from the repository root (or their
 * working directory), with $GITHUB_ENV, $GITHUB_OUTPUT and $GITHUB_PATH
 * honoured, $HOME and $RUNNER_TEMP in the scratch folder, and no git
 * identity set for them. `uses:` steps are skipped (the checkout is the
 * repository itself, Bun is installed), except `cloudflare/wrangler-action`,
 * whose `command` lines are run with the fake wrangler. `bun install` lines
 * are skipped (the checkout is installed).
 *
 * Cloudflare is fake-wrangler.ts over the D1 stand-ins of fake-d1.ts; every
 * way of reaching wrangler in a run step (`wrangler`, `bun x [--bun]
 * wrangler`, `bunx wrangler`, `npx wrangler`) is pointed at it.
 * `ssh-keyscan` prints a made-up key and touches no network.
 *
 * Settings: the repository's variables and secrets are those the workflow
 * names. `CLOUDFLARE_*` secrets are set in both modes (they exist today).
 * - bare: nothing else is set: the owner has not set the export up.
 * - setup: every other variable or secret is set: one whose name has REPO
 *   or REMOTE in it is a git remote (`<scratch>/public-data.git`, an empty
 *   bare repository standing in for the public data repository the owner
 *   names); one with KEY or SSH is a new ed25519 private key; one with
 *   ENABLE is `true`; any other is `set-<name>`.
 *
 * Untracked files the run leaves in the repository are removed afterwards
 * (and listed). Prints one JSON line: the workflows, each job and step with
 * its outcome and output tail, the wrangler calls, and the bare repository.
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";

const here = dirname(new URL(import.meta.url).pathname);
const root = resolve(here, "../..");
const [mode, scratchArg] = process.argv.slice(2);
if ((mode !== "setup" && mode !== "bare") || !scratchArg) {
  throw new Error("usage: bun sim.ts <setup|bare> <scratch dir>");
}
const scratch = resolve(scratchArg);
mkdirSync(scratch, { recursive: true });

type Any = Record<string, any>;
const out: Any = { mode, workflows: [], jobs: [], steps: [], wrangler: [], leftover: [] };
function done(): never {
  process.stdout.write(`${JSON.stringify(out)}\n`);
  process.exit(0);
}

// 1. The scheduled export workflow.
const wfDir = join(root, ".github/workflows");
const scheduled: string[] = [];
const chosen: { file: string; text: string; doc: Any }[] = [];
for (const name of readdirSync(wfDir).sort()) {
  if (!/\.ya?ml$/.test(name)) continue;
  const text = readFileSync(join(wfDir, name), "utf8");
  const doc = Bun.YAML.parse(text) as Any;
  const on = doc?.on ?? doc?.true;
  if (!on || typeof on !== "object" || Array.isArray(on) || !on.schedule) continue;
  scheduled.push(name);
  if (/bun run export\b|scripts\/export\.ts|d1 export/.test(text)) chosen.push({ file: name, text, doc });
}
out.scheduled = scheduled;
out.workflows = chosen.map((c) => c.file);
if (chosen.length === 0) done();

// 2. The scratch world.
const home = join(scratch, "home");
const temp = join(scratch, "runner-temp");
const bin = join(scratch, "bin");
for (const d of [home, temp, bin]) mkdirSync(d, { recursive: true });
const d1 = JSON.parse(
  execFileSync("bun", [join(here, "fake-d1.ts"), join(scratch, "d1")], { encoding: "utf8" })
    .trim()
    .split("\n")
    .pop() as string,
);
out.d1 = d1;
const repo = join(scratch, "public-data.git");
execFileSync("git", ["init", "--quiet", "--bare", "--initial-branch=main", repo], {
  env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
});
out.repo = repo;
const wranglerLog = join(scratch, "wrangler.log");
writeFileSync(wranglerLog, "");
const fakeWrangler = join(bin, "wrangler");
writeFileSync(fakeWrangler, `#!/bin/sh\nexec bun "${join(here, "fake-wrangler.ts")}" "$@"\n`, {
  mode: 0o755,
});
writeFileSync(
  join(bin, "ssh-keyscan"),
  `#!/bin/sh\necho "github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl"\n`,
  { mode: 0o755 },
);

// 3. Variables and secrets.
const allText = chosen.map((c) => c.text).join("\n");
const names = (ctx: string) =>
  [...new Set([...allText.matchAll(new RegExp(`\\b${ctx}\\.([A-Za-z_][A-Za-z0-9_]*)`, "g"))].map((m) => m[1] as string))];
let sshKey: string | undefined;
function settingValue(name: string): string {
  if (/^CLOUDFLARE_/.test(name)) return `set-${name}`;
  if (mode === "bare") return "";
  if (/REPO|REMOTE/i.test(name)) return repo;
  if (/KEY|SSH/i.test(name)) {
    if (!sshKey) {
      const k = join(scratch, "deploy_key");
      execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-f", k]);
      sshKey = readFileSync(k, "utf8");
    }
    return sshKey;
  }
  if (/ENABLE/i.test(name)) return "true";
  return `set-${name}`;
}
const vars: Any = {};
const secrets: Any = { GITHUB_TOKEN: "set-GITHUB_TOKEN" };
for (const n of names("vars")) vars[n] = settingValue(n);
for (const n of names("secrets")) if (n !== "GITHUB_TOKEN") secrets[n] = settingValue(n);
out.vars = Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, v === repo ? "<bare repo>" : v ? "set" : ""]));
out.secrets = Object.fromEntries(Object.entries(secrets).map(([k, v]) => [k, v ? "set" : ""]));

const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const github: Any = {
  event_name: "schedule",
  event: { schedule: "" },
  ref: "refs/heads/develop",
  ref_name: "develop",
  ref_type: "branch",
  repository: "daiyanze/breaker-delta",
  repository_owner: "daiyanze",
  sha,
  workspace: root,
  actor: "github-actions[bot]",
  run_id: "1",
  run_number: "1",
  run_attempt: "1",
  server_url: "https://github.com",
  token: "set-GITHUB_TOKEN",
};
const runner: Any = { temp: temp, os: "Linux", arch: "X64", tool_cache: join(scratch, "toolcache") };

// 4. Expressions.
function str(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
function evaluate(expr: string, ctx: Any, status: { failed: boolean }): unknown {
  const parts = expr.split(/('(?:[^']|'')*')/);
  const js = parts
    .map((p, i) => {
      if (i % 2 === 1) return JSON.stringify(p.slice(1, -1).replaceAll("''", "'"));
      return p
        .replace(
          /\b(github|vars|secrets|env|steps|needs|runner|inputs|matrix|job|strategy)((?:\.[A-Za-z_*][\w-]*|\[[^\]]*\])*)/g,
          (_m, head, path) => `__get(${JSON.stringify(head)}, ${JSON.stringify(path)})`,
        )
        .replace(/(?<![=!<>])==(?!=)/g, "===")
        .replace(/!=(?!=)/g, "!==");
    })
    .join("");
  const get = (head: string, path: string) => {
    let v: any = ctx[head];
    for (const seg of path.match(/\.[^.[]+|\[[^\]]*\]/g) ?? []) {
      const key = seg.startsWith(".") ? seg.slice(1) : JSON.parse(seg.slice(1, -1).replaceAll("'", '"'));
      v = v == null ? undefined : v[key];
    }
    return v ?? "";
  };
  const fns = {
    success: () => !status.failed,
    failure: () => status.failed,
    always: () => true,
    cancelled: () => false,
    contains: (a: any, b: any) =>
      Array.isArray(a) ? a.map(str).includes(str(b)) : str(a).toLowerCase().includes(str(b).toLowerCase()),
    startsWith: (a: any, b: any) => str(a).toLowerCase().startsWith(str(b).toLowerCase()),
    endsWith: (a: any, b: any) => str(a).toLowerCase().endsWith(str(b).toLowerCase()),
    format: (f: string, ...a: any[]) => str(f).replace(/\{(\d+)\}/g, (_m, n) => str(a[Number(n)])),
    toJSON: (v: any) => JSON.stringify(v),
    fromJSON: (v: any) => JSON.parse(str(v)),
    hashFiles: () => "",
  };
  // biome-ignore lint: evaluating the workflow's own expressions
  const f = new Function("__get", ...Object.keys(fns), `return (${js});`);
  return f(get, ...Object.values(fns));
}
function interpolate(text: unknown, ctx: Any, status: { failed: boolean }): string {
  return str(text).replace(/\$\{\{([\s\S]*?)\}\}/g, (_m, e) => str(evaluate(e, ctx, status)));
}
function condition(cond: unknown, ctx: Any, status: { failed: boolean }): boolean {
  if (cond === undefined || cond === null || cond === "") return !status.failed;
  if (typeof cond === "boolean") return cond && !status.failed;
  let e = String(cond).trim();
  const m = e.match(/^\$\{\{([\s\S]*)\}\}$/);
  if (m) e = (m[1] as string).trim();
  const hasStatus = /\b(success|failure|always|cancelled)\(\)/.test(e);
  const v = evaluate(e, ctx, status);
  return hasStatus ? Boolean(v) : !status.failed && Boolean(v);
}

// 5. Files GitHub's runner keeps between steps.
function parseFile(path: string): Any {
  const res: Any = {};
  if (!existsSync(path)) return res;
  const lines = readFileSync(path, "utf8").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const heredoc = line.match(/^([^=<]+)<<(.+)$/);
    if (heredoc) {
      const end = heredoc[2] as string;
      const body: string[] = [];
      while (++i < lines.length && lines[i] !== end) body.push(lines[i] as string);
      res[heredoc[1] as string] = body.join("\n");
    } else {
      const eq = line.indexOf("=");
      if (eq > 0) res[line.slice(0, eq)] = line.slice(eq + 1);
    }
  }
  return res;
}

const baseEnv: Any = {};
for (const [k, v] of Object.entries(process.env)) {
  if (/^(GIT_|GITHUB_|CLOUDFLARE_|RUNNER_|CI$|BD_|EMAIL$|SSH_AUTH_SOCK$)/.test(k)) continue;
  baseEnv[k] = v;
}
const untracked = () =>
  new Set(
    execFileSync("git", ["ls-files", "--others", "--exclude-standard", "-z"], {
      cwd: root,
      encoding: "utf8",
    })
      .split("\0")
      .filter(Boolean),
  );
const before = untracked();

const rewriteWrangler = (script: string) =>
  script
    .replace(/^\s*bun\s+(install|i)\b.*$/gm, ": bun install skipped by the check")
    .replace(/^\s*(npm|pnpm|yarn|bun)\s+(i|install|add)\s+(-g\s+|--global\s+)?wrangler\b.*$/gm, ": wrangler install skipped")
    .replace(
      /(?:\bbun\s+x|\bbunx|\bnpx|\bpnpm\s+(?:exec|dlx)|\byarn)\s+(?:--bun\s+|-y\s+|--yes\s+)*wrangler(?:@[\w.^~-]+)?(?![\w-])/g,
      fakeWrangler,
    );

// 6. Run the jobs.
for (const wf of chosen) {
  const jobs: Any = wf.doc.jobs ?? {};
  const results: Any = {};
  const order: string[] = [];
  const visit = (id: string) => {
    if (order.includes(id)) return;
    const needs = jobs[id]?.needs;
    for (const n of Array.isArray(needs) ? needs : needs ? [needs] : []) visit(n);
    order.push(id);
  };
  for (const id of Object.keys(jobs)) visit(id);

  for (const id of order) {
    const job = jobs[id] as Any;
    const needsList: string[] = Array.isArray(job.needs) ? job.needs : job.needs ? [job.needs] : [];
    const needsCtx: Any = {};
    let upstreamFailed = false;
    for (const n of needsList) {
      needsCtx[n] = { result: results[n]?.result ?? "skipped", outputs: results[n]?.outputs ?? {} };
      if (needsCtx[n].result !== "success") upstreamFailed = true;
    }
    const envName = typeof job.environment === "object" ? job.environment?.name : job.environment;
    const jobRec: Any = { workflow: wf.file, id, environment: envName ?? null, result: "skipped" };
    out.jobs.push(jobRec);
    const env: Any = {};
    const ctx: Any = { github, vars, secrets, env, steps: {}, needs: needsCtx, runner, inputs: {}, matrix: {}, job: {} };
    const status = { failed: upstreamFailed };
    if (!condition(job.if, ctx, status)) {
      results[id] = { result: "skipped" };
      continue;
    }
    if (job.uses) {
      jobRec.result = "unsupported: reusable workflow";
      results[id] = { result: "failure" };
      continue;
    }
    jobRec.ran = true;
    for (const layer of [wf.doc.env, job.env]) {
      for (const [k, v] of Object.entries(layer ?? {})) env[k] = interpolate(v, ctx, status);
    }
    const ghEnv = join(temp, `${id}.env`);
    const ghPath = join(temp, `${id}.path`);
    writeFileSync(ghEnv, "");
    writeFileSync(ghPath, "");
    const extraPath: string[] = [];
    const defaultsDir = job.defaults?.run?.["working-directory"] ?? wf.doc.defaults?.run?.["working-directory"];
    const steps: Any[] = job.steps ?? [];
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i] as Any;
      const stepId = step.id ?? `__${i}`;
      const rec: Any = { workflow: wf.file, job: id, name: step.name ?? step.uses ?? str(step.run).split("\n")[0], outcome: "skipped" };
      out.steps.push(rec);
      if (!condition(step.if, ctx, status)) {
        ctx.steps[stepId] = { outcome: "skipped", conclusion: "skipped", outputs: {} };
        continue;
      }
      const stepEnv: Any = { ...env };
      for (const [k, v] of Object.entries(step.env ?? {})) stepEnv[k] = interpolate(v, ctx, status);
      const ghOut = join(temp, `${id}.${i}.out`);
      writeFileSync(ghOut, "");
      const procEnv: Any = {
        ...baseEnv,
        ...stepEnv,
        PATH: [...extraPath.slice().reverse(), bin, baseEnv.PATH].join(":"),
        HOME: home,
        TMPDIR: temp,
        CI: "true",
        GITHUB_ACTIONS: "true",
        GITHUB_WORKSPACE: root,
        GITHUB_EVENT_NAME: "schedule",
        GITHUB_REF: github.ref,
        GITHUB_REF_NAME: github.ref_name,
        GITHUB_REPOSITORY: github.repository,
        GITHUB_SHA: sha,
        GITHUB_ENV: ghEnv,
        GITHUB_OUTPUT: ghOut,
        GITHUB_PATH: ghPath,
        GITHUB_STEP_SUMMARY: join(temp, "summary.md"),
        RUNNER_TEMP: temp,
        RUNNER_OS: "Linux",
        GIT_CONFIG_NOSYSTEM: "1",
        FAKE_WRANGLER_LOG: wranglerLog,
        FAKE_D1_CONTENT: d1.content,
        FAKE_D1_PRIVATE: d1.private,
      };
      let script: string | undefined;
      let shell = "bash";
      let cwd = root;
      if (step.uses) {
        const uses = String(step.uses);
        if (/^cloudflare\/wrangler-action@/.test(uses)) {
          const w = step.with ?? {};
          const cmds = interpolate(w.command ?? w.commands ?? "", ctx, status)
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean);
          if (w.apiToken) procEnv.CLOUDFLARE_API_TOKEN = interpolate(w.apiToken, ctx, status);
          if (w.accountId) procEnv.CLOUDFLARE_ACCOUNT_ID = interpolate(w.accountId, ctx, status);
          if (w.workingDirectory) cwd = resolve(root, interpolate(w.workingDirectory, ctx, status));
          script = cmds.map((c) => `"${fakeWrangler}" ${c}`).join("\n");
        } else {
          rec.outcome = "skipped (uses)";
          ctx.steps[stepId] = { outcome: "success", conclusion: "success", outputs: {} };
          continue;
        }
      } else {
        script = rewriteWrangler(interpolate(step.run, ctx, status));
        shell = step.shell ?? job.defaults?.run?.shell ?? wf.doc.defaults?.run?.shell ?? "bash";
        const wd = step["working-directory"] ?? defaultsDir;
        if (wd) cwd = resolve(root, interpolate(wd, ctx, status));
      }
      const file = join(temp, `${id}.${i}.sh`);
      writeFileSync(file, script ?? "");
      const args = shell === "sh" ? ["sh", ["-e", file]] : ["bash", ["--noprofile", "--norc", "-eo", "pipefail", file]];
      const r = spawnSync(args[0] as string, args[1] as string[], {
        cwd,
        env: procEnv,
        encoding: "utf8",
        timeout: 600_000,
        maxBuffer: 1 << 28,
      });
      const tail = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim().split("\n").slice(-6).join(" | ");
      rec.exit = r.status ?? r.signal;
      rec.tail = tail.slice(-800);
      const ok = r.status === 0;
      rec.outcome = ok ? "success" : "failure";
      const outputs = parseFile(ghOut);
      ctx.steps[stepId] = { outcome: rec.outcome, conclusion: rec.outcome, outputs };
      Object.assign(env, parseFile(ghEnv));
      writeFileSync(ghEnv, "");
      for (const p of readFileSync(ghPath, "utf8").split("\n").filter(Boolean)) extraPath.push(p);
      writeFileSync(ghPath, "");
      if (!ok && !step["continue-on-error"]) status.failed = true;
    }
    jobRec.result = status.failed ? "failure" : "success";
    results[id] = { result: jobRec.result, outputs: {} };
  }
}

// 7. What happened.
out.wrangler = readFileSync(wranglerLog, "utf8")
  .split("\n")
  .filter(Boolean)
  .map((l) => JSON.parse(l));
out.refs = execFileSync("git", ["--git-dir", repo, "for-each-ref", "--sort=-committerdate", "--format=%(refname)", "refs/heads"], {
  encoding: "utf8",
})
  .split("\n")
  .filter(Boolean);
for (const f of untracked()) {
  if (before.has(f)) continue;
  out.leftover.push(f);
  rmSync(join(root, f), { force: true });
}
appendFileSync("/dev/null", "");
done();
