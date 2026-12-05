/**
 * Helper for check 1 (not a check). Proves that the PR preview job runs smoke
 * tests that walk pages in a real browser:
 *
 * 1. `.github/workflows/preview.yml` runs on pull requests opened,
 *    synchronized and reopened.
 * 2. In the job that makes the previews (the one with the `urls` step), after
 *    that step, or in a job that needs it, some `run` step is handed the
 *    preview's web URL (an `outputs...web...` expression). It is not skipped
 *    by an `if:` and has no `continue-on-error`.
 * 3. That step is run for real, as GitHub would run it (bash -eo pipefail,
 *    its env and working directory, expressions filled in), with the web URL
 *    pointing at the real local site (busy fixtures) behind a proxy that
 *    records every request. It must exit 0, and headless Chromium must have
 *    loaded at least two different pages of the site as documents, each 200.
 * 4. Run again with every page answering 500, the same step must fail.
 *
 * No network and no secret: secrets are empty, `gh` is a stub that does
 * nothing, and steps that call wrangler are not run. Files the step leaves
 * in the repository (untracked, not ignored) are removed afterwards.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { startSite } from "../../apps/web/src/local/index.ts";

type Step = {
  name?: string;
  id?: string;
  run?: string;
  uses?: string;
  if?: unknown;
  env?: Record<string, unknown>;
  shell?: string;
  "working-directory"?: string;
  "continue-on-error"?: unknown;
};
type Job = {
  needs?: string | string[];
  env?: Record<string, unknown>;
  defaults?: { run?: { "working-directory"?: string; shell?: string } };
  steps?: Step[];
};
type Workflow = {
  on?: unknown;
  env?: Record<string, unknown>;
  defaults?: { run?: { "working-directory"?: string; shell?: string } };
  jobs?: Record<string, Job>;
};
type Hit = { path: string; ua: string; dest: string; status: number };

const root = resolve(import.meta.dir, "../..");
// The override exists only to try this helper on a copy of the workflow.
const file = process.env.M3_18_WORKFLOW ?? join(root, ".github/workflows/preview.yml");

function fail(message: string): never {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

const wf = Bun.YAML.parse(readFileSync(file, "utf8")) as Workflow;

// 1. Triggers.
const on = wf.on as Record<string, unknown> | string | string[] | undefined;
const pr =
  typeof on === "string"
    ? on === "pull_request"
      ? {}
      : undefined
    : Array.isArray(on)
      ? on.includes("pull_request")
        ? {}
        : undefined
      : (on?.pull_request as Record<string, unknown> | null | undefined);
if (pr === undefined) fail("preview.yml does not run on pull_request");
const types = (pr as { types?: string[] } | null)?.types;
if (types !== undefined) {
  const missing = ["opened", "synchronize", "reopened"].filter((t) => !types.includes(t));
  if (missing.length > 0) fail(`preview.yml does not run when a PR is ${missing.join(", ")}`);
}

// 2. Candidate steps.
const jobs = wf.jobs ?? {};
const previewKey = Object.keys(jobs).find((k) =>
  (jobs[k]?.steps ?? []).some((s) => s.id === "urls"),
);
if (previewKey === undefined) fail("preview.yml has no job with the `urls` step");
const needsOf = (j: Job) => (typeof j.needs === "string" ? [j.needs] : (j.needs ?? []));
const chain = new Set<string>([previewKey]);
for (let grew = true; grew; ) {
  grew = false;
  for (const [k, j] of Object.entries(jobs)) {
    if (!chain.has(k) && needsOf(j).some((n) => chain.has(n))) {
      chain.add(k);
      grew = true;
    }
  }
}

const EXPR = /\$\{\{\s*([\s\S]*?)\s*\}\}/g;
const isWebExpr = (e: string) => /outputs/.test(e) && /web/i.test(e);
const mentionsWeb = (text: string) => [...text.matchAll(EXPR)].some((m) => isWebExpr(m[1] ?? ""));
const okIf = (v: unknown) =>
  v === undefined ||
  v === true ||
  (typeof v === "string" &&
    /^\s*(\$\{\{)?\s*(success\(\)|always\(\)|!\s*cancelled\(\))\s*(\}\})?\s*$/.test(v));

type Candidate = { job: string; step: Step; label: string };
const candidates: Candidate[] = [];
const notes: string[] = [];
for (const key of chain) {
  const steps = jobs[key]?.steps ?? [];
  const from = key === previewKey ? steps.findIndex((s) => s.id === "urls") + 1 : 0;
  for (const step of steps.slice(from)) {
    const label = `${key} / ${step.name ?? step.id ?? step.run?.split("\n")[0] ?? step.uses}`;
    if (step.run === undefined) continue;
    if (!mentionsWeb(step.run + JSON.stringify(step.env ?? {}))) continue;
    if (/wrangler/.test(step.run)) {
      notes.push(`${label}: calls wrangler, not run`);
      continue;
    }
    if (!okIf(step.if)) {
      notes.push(`${label}: skipped by if: ${String(step.if)}`);
      continue;
    }
    const coe = step["continue-on-error"];
    if (coe !== undefined && coe !== false && coe !== "false") {
      notes.push(`${label}: continue-on-error, so a failure does not fail the preview`);
      continue;
    }
    candidates.push({ job: key, step, label });
  }
}
if (candidates.length === 0) {
  fail(
    `no step of the preview job is handed the preview's web URL to test it${notes.length ? ` (${notes.join("; ")})` : ""}`,
  );
}

// 3. Servers: the real site behind a recording proxy, a broken site, a pipeline stub.
const site = startSite({
  port: 0,
  vars: { READ_SOURCE: "fixtures", FIXTURE_SET: "busy" },
  log: () => {},
});
let hits: Hit[] = [];
const record = (req: Request, status: number) => {
  hits.push({
    path: new URL(req.url).pathname,
    ua: req.headers.get("user-agent") ?? "",
    dest: req.headers.get("sec-fetch-dest") ?? "",
    status,
  });
};
const good = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  async fetch(req) {
    const u = new URL(req.url);
    const headers = new Headers(req.headers);
    headers.delete("host");
    headers.delete("accept-encoding");
    const res = await fetch(site.url + u.pathname + u.search, {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer(),
      redirect: "manual",
    });
    record(req, res.status);
    const out = new Headers(res.headers);
    out.delete("content-encoding");
    out.delete("content-length");
    const loc = out.get("location");
    if (loc?.startsWith(site.url)) out.set("location", loc.replace(site.url, good.url.origin));
    return new Response(await res.arrayBuffer(), { status: res.status, headers: out });
  },
});
const broken = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch(req) {
    record(req, 500);
    return new Response("<!doctype html><title>Error</title><h1>Internal Server Error</h1>", {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  },
});
const pipelineOk = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch: () => Response.json({ ok: true }),
});
const pipelineBroken = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch: () => new Response("Internal Server Error", { status: 500 }),
});
const origin = (s: { url: URL }) => s.url.origin;

const tmp = mkdtempSync(join(tmpdir(), "bd-m3-18-"));
const bin = join(tmp, "bin");
spawnSync("mkdir", ["-p", bin, join(tmp, "gh")]);
writeFileSync(join(bin, "gh"), "#!/bin/sh\nexit 0\n");
chmodSync(join(bin, "gh"), 0o755);

const untracked = () =>
  new Set(
    spawnSync("git", ["ls-files", "--others", "--exclude-standard", "-z"], {
      cwd: root,
      encoding: "utf8",
    })
      .stdout.split("\0")
      .filter(Boolean),
  );
const before = untracked();

function fill(text: string, web: string, pipeline: string): string {
  return text.replace(EXPR, (_, e: string) => {
    if (isWebExpr(e)) return web;
    if (/outputs/.test(e) && /pipeline/i.test(e)) return pipeline;
    if (/pull_request\.number/.test(e)) return "1";
    if (/sha/.test(e)) return "0".repeat(40);
    if (/^github\.repository$/.test(e.trim())) return "owner/repo";
    return "";
  });
}

async function runStep(c: Candidate, web: string, pipeline: string, n: number) {
  const job = jobs[c.job] ?? {};
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined && !/^(CLOUDFLARE_|GH_|GITHUB_)/.test(k)) env[k] = v;
  }
  for (const layer of [wf.env, job.env, c.step.env]) {
    for (const [k, v] of Object.entries(layer ?? {})) env[k] = fill(String(v), web, pipeline);
  }
  const out = join(tmp, `out-${n}`);
  writeFileSync(out, "");
  Object.assign(env, {
    PATH: `${bin}:${process.env.PATH ?? ""}`,
    GH_CONFIG_DIR: join(tmp, "gh"),
    CI: "true",
    GITHUB_ACTIONS: "true",
    GITHUB_WORKSPACE: root,
    GITHUB_REPOSITORY: "owner/repo",
    GITHUB_EVENT_NAME: "pull_request",
    GITHUB_OUTPUT: out,
    GITHUB_ENV: join(tmp, `env-${n}`),
    GITHUB_STEP_SUMMARY: join(tmp, `summary-${n}`),
    RUNNER_TEMP: tmp,
  });
  const shell = c.step.shell ?? job.defaults?.run?.shell ?? wf.defaults?.run?.shell ?? "bash";
  if (!/^(bash|sh)$/.test(shell)) return { code: -1, why: `shell ${shell} not run` };
  const dir =
    c.step["working-directory"] ??
    job.defaults?.run?.["working-directory"] ??
    wf.defaults?.run?.["working-directory"] ??
    ".";
  const script = join(tmp, `step-${n}.sh`);
  writeFileSync(script, fill(c.step.run ?? "", web, pipeline));
  const args =
    shell === "bash" ? ["--noprofile", "--norc", "-eo", "pipefail", script] : ["-e", script];
  // Async: the servers above run in this process and must keep answering.
  const proc = Bun.spawn([shell, ...args], {
    cwd: join(root, fill(dir, web, pipeline)),
    env,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    timeout: 300_000,
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  const tail = `${stdout}${stderr}`.trim().split("\n").slice(-3).join(" / ");
  return { code, why: tail };
}

const pages = () =>
  [
    ...new Set(
      hits
        .filter((h) => /HeadlessChrome/.test(h.ua) && h.dest === "document" && h.status === 200)
        .map((h) => h.path),
    ),
  ].sort();

let proof = "";
const reasons: string[] = [...notes];
try {
  let n = 0;
  for (const c of candidates) {
    hits = [];
    const ok = await runStep(c, origin(good), origin(pipelineOk), n++);
    const walked = pages();
    if (ok.code !== 0) {
      reasons.push(`${c.label}: exited ${ok.code} against a working site (${ok.why})`);
      continue;
    }
    if (walked.length < 2) {
      reasons.push(
        `${c.label}: exited 0 but headless Chromium loaded ${walked.length} page(s) of the site (${hits.length} requests in all)`,
      );
      continue;
    }
    hits = [];
    const bad = await runStep(c, origin(broken), origin(pipelineBroken), n++);
    if (bad.code === 0) {
      reasons.push(`${c.label}: still exited 0 when every page answered 500`);
      continue;
    }
    proof = `PASS: on every PR preview (opened, synchronize, reopened) the step "${c.label}" walked ${walked.length} pages of the preview URL in headless Chromium (${walked.join(", ")}) and passed, and failed (exit ${bad.code}) when every page answered 500`;
    break;
  }
} finally {
  for (const f of untracked()) if (!before.has(f)) rmSync(join(root, f), { force: true });
  rmSync(tmp, { recursive: true, force: true });
  good.stop(true);
  broken.stop(true);
  pipelineOk.stop(true);
  pipelineBroken.stop(true);
  await site.stop();
}

if (proof === "") fail(`no smoke test runs on the preview: ${reasons.join(" | ")}`);
console.log(proof);
process.exit(0);
