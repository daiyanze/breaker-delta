// Helpers shared by the checks: read the GitHub Actions workflows, find the
// jobs that run on GitHub-hosted runners of each OS, and the steps of a job
// that apply on one OS, with `if:` and `${{ }}` worked out as Actions does.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

export const root = resolve(".");

export const PLATFORMS = {
  linux: { os: "Linux", label: /^ubuntu-/, name: "Linux" },
  macos: { os: "macOS", label: /^macos-/, name: "macOS" },
  windows: { os: "Windows", label: /^windows-/, name: "Windows" },
};

export function thisPlatform() {
  return { darwin: "macos", linux: "linux", win32: "windows" }[process.platform];
}

export function read(path) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

/** Every workflow file, parsed. */
export function workflows() {
  const dir = join(root, ".github", "workflows");
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    if (!/\.ya?ml$/.test(name)) continue;
    const file = join(dir, name);
    let doc;
    try {
      doc = Bun.YAML.parse(readFileSync(file, "utf8"));
    } catch (err) {
      throw new Error(`setup: cannot parse ${relative(root, file)}: ${err.message}`);
    }
    if (doc && typeof doc === "object") out.push({ file: relative(root, file), doc });
  }
  return out;
}

/** The matrix entries of a job: plain values crossed, then `include` added. */
function matrixEntries(job) {
  const m = job.strategy?.matrix;
  if (!m || typeof m !== "object") return [{}];
  let entries = [{}];
  for (const [k, v] of Object.entries(m)) {
    if (k === "include" || k === "exclude" || !Array.isArray(v)) continue;
    entries = entries.flatMap((e) => v.map((x) => ({ ...e, [k]: x })));
  }
  if (Array.isArray(m.exclude)) {
    entries = entries.filter(
      (e) => !m.exclude.some((x) => Object.entries(x).every(([k, v]) => e[k] === v)),
    );
  }
  if (Array.isArray(m.include)) entries.push(...m.include);
  return entries;
}

function substituteMatrix(text, matrix) {
  return String(text).replace(/\$\{\{\s*matrix\.([\w-]+)\s*\}\}/g, (_, k) => matrix[k] ?? "");
}

/**
 * The jobs of every workflow, each with the GitHub-hosted runners it uses:
 * [{ file, id, job, workflow, runs: [{ platform, label, matrix }] }].
 * A runner with the label `self-hosted` is not a clean runner and is left out.
 */
export function jobs() {
  const out = [];
  for (const wf of workflows()) {
    for (const [id, job] of Object.entries(wf.doc.jobs ?? {})) {
      if (!job || typeof job !== "object") continue;
      const runs = [];
      for (const matrix of matrixEntries(job)) {
        const labels = (Array.isArray(job["runs-on"]) ? job["runs-on"] : [job["runs-on"]])
          .filter((l) => l !== undefined)
          .map((l) => substituteMatrix(l, matrix).trim());
        if (labels.includes("self-hosted")) continue;
        for (const [platform, p] of Object.entries(PLATFORMS)) {
          const label = labels.find((l) => p.label.test(l));
          if (label) runs.push({ platform, label, matrix });
        }
      }
      out.push({ file: wf.file, id, job, workflow: wf.doc, runs });
    }
  }
  return out;
}

// ------------------------------------------------------------ expressions

function lit(v) {
  if (typeof v === "string") return JSON.stringify(v.toLowerCase());
  if (v === undefined || v === null) return "null";
  return JSON.stringify(v);
}

/**
 * Evaluates an Actions expression for one runner. Knows `runner.*`,
 * `matrix.*`, `github.event_name` (pull_request), the status functions and
 * startsWith/endsWith/contains; anything else is a setup error.
 */
export function evaluate(expr, ctx) {
  let e = String(expr)
    .trim()
    .replace(/^\$\{\{([\s\S]*)\}\}$/, "$1");
  e = e.replace(/'((?:[^']|'')*)'/g, (_, s) => lit(s.replace(/''/g, "'")));
  e = e.replace(
    /\b(runner|matrix|github|env|secrets|inputs|vars|steps|needs|job)\.([\w-]+)((?:\.[\w-]+)*)/g,
    (_all, scope, key) => {
      if (scope === "runner") return lit(ctx.runner[key]);
      if (scope === "matrix") return lit(ctx.matrix[key]);
      if (scope === "github" && key === "event_name") return lit(ctx.event ?? "pull_request");
      if (scope === "github" && key === "workspace") return lit(ctx.workspace);
      if (scope === "env") return lit(ctx.env?.[key]);
      if (scope === "secrets" || scope === "vars") return lit("");
      // Not known on this runner (an event's payload, a step's output): null, as for a missing value.
      return "null";
    },
  );
  e = e.replace(/!=/g, "!==").replace(/([^=!<>])==([^=])/g, "$1===$2");
  const fns = {
    success: () => true,
    always: () => true,
    failure: () => false,
    cancelled: () => false,
    startsWith: (a, b) => String(a ?? "").startsWith(String(b ?? "")),
    endsWith: (a, b) => String(a ?? "").endsWith(String(b ?? "")),
    contains: (a, b) =>
      Array.isArray(a) ? a.includes(b) : String(a ?? "").includes(String(b ?? "")),
    hashFiles: () => "",
    toJSON: (v) => JSON.stringify(v),
    fromJSON: (v) => JSON.parse(v),
    join: (a, s = ",") => (Array.isArray(a) ? a.join(s) : String(a ?? "")),
    format: (f, ...a) => String(f).replace(/\{(\d+)\}/g, (_, i) => a[i] ?? ""),
  };
  const stripped = e.replace(/"(?:[^"\\]|\\.)*"/g, "");
  if (/[^\w\s!=&|()<>,.-]/.test(stripped)) throw new Error(`setup: cannot evaluate "${expr}"`);
  try {
    return new Function(...Object.keys(fns), `return (${e});`)(...Object.values(fns));
  } catch {
    throw new Error(`setup: cannot evaluate "${expr}"`);
  }
}

/** The context of one runner. In `evaluate` strings compare case-insensitively, as in Actions. */
export function contextFor(run, extra = {}) {
  const os = PLATFORMS[run.platform].os;
  return {
    runner: { os, arch: process.arch === "arm64" ? "ARM64" : "X64", temp: extra.temp ?? "" },
    matrix: run.matrix,
    workspace: extra.workspace ?? "",
    env: extra.env ?? {},
  };
}

/** Replaces every `${{ }}` in a text, as Actions does before a step runs. */
export function interpolate(text, ctx) {
  return String(text).replace(/\$\{\{([\s\S]*?)\}\}/g, (_, inner) => {
    const path = inner.trim();
    const [scope, key] = path.split(".");
    if (/^[\w-]+\.[\w-]+$/.test(path)) {
      if (scope === "runner") return ctx.runner[key] ?? "";
      if (scope === "matrix") return ctx.matrix[key] ?? "";
      if (scope === "github" && key === "workspace") return ctx.workspace;
      if (scope === "env") return ctx.env?.[key] ?? "";
      if (scope === "secrets" || scope === "vars") return "";
    }
    const v = evaluate(inner, ctx);
    return v === null || v === undefined || v === false ? "" : String(v);
  });
}

/** The steps of a job that run on one runner: a step whose `if:` is false is left out. */
export function stepsFor(entry, run) {
  const ctx = contextFor(run);
  const job = entry.job;
  if (job.if !== undefined && !evaluate(job.if, ctx)) return [];
  return (job.steps ?? []).filter((s) => s && (s.if === undefined || evaluate(s.if, ctx)));
}

// ------------------------------------------------- does a job follow the docs

const SCRIPT_PATH =
  /(?:^|[\s"'=(])((?:\.\/)?[\w@.-]+(?:\/[\w@.-]+)*\.(?:[cm]?[jt]sx?|sh|py|ps1))\b/g;

/** Repository files a text names by path, and the files they import relatively, a few levels deep. */
export function filesNamedBy(text, base = root, depth = 3, seen = new Set()) {
  for (const m of String(text).matchAll(SCRIPT_PATH)) {
    const p = resolve(base, m[1]);
    if (!p.startsWith(root) || seen.has(p) || !existsSync(p) || !statSync(p).isFile()) continue;
    seen.add(p);
    if (depth > 0) filesNamedBy(read(p) ?? "", dirname(p), depth - 1, seen);
  }
  return seen;
}

/** The document a Quickstart lives in: README.md, or a document README.md links to. */
export function quickstartDoc() {
  const readme = join(root, "README.md");
  const text = read(readme) ?? "";
  const docs = [readme];
  for (const m of text.matchAll(/\]\(\s*<?([^)\s>#]+\.md)(?:#[^)\s>]*)?>?\s*\)/g)) {
    if (/^[a-z]+:/i.test(m[1])) continue;
    const p = resolve(root, m[1]);
    if (p.startsWith(root) && existsSync(p) && !docs.includes(p)) docs.push(p);
  }
  for (const p of docs) if (quickstartSection(read(p) ?? "")) return p;
  return null;
}

const QUICKSTART = /^(#{1,6})\s+.*\bquick[\s-]?start\b/i;

/** Line numbers [start, end) of the Quickstart section's body. */
export function quickstartSection(text) {
  const lines = text.split(/\r?\n/);
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) fence = !fence;
    if (fence) continue;
    const m = lines[i].match(QUICKSTART);
    if (!m) continue;
    let f = false;
    let j = i + 1;
    for (; j < lines.length; j++) {
      if (/^\s*(```|~~~)/.test(lines[j])) f = !f;
      const h = !f && lines[j].match(/^(#{1,6})\s/);
      if (h && h[1].length <= m[1].length) break;
    }
    return { heading: lines[i].trim(), start: i + 1, end: j, lines };
  }
  return null;
}

/** A file's code with its comments taken out. */
function withoutComments(file) {
  const body = read(file) ?? "";
  const m = file.match(/\.([cm]?[jt]sx?)$/);
  if (m) {
    const loader = m[1].replace(/^[cm]/, "");
    try {
      return new Bun.Transpiler({ loader, deadCodeElimination: false }).transformSync(body);
    } catch {
      return body;
    }
  }
  return body
    .split("\n")
    .filter((l) => !/^\s*#/.test(l))
    .join("\n");
}

/**
 * Whether the steps follow the docs: the steps' own text, or a repository
 * file they run (or that one imports), reads README.md or the document
 * that holds the Quickstart.
 */
export function followsDocs(steps) {
  const doc = quickstartDoc();
  const needles = ["README.md"];
  if (doc) needles.push(relative(root, doc).replace(/\\/g, "/"));
  const text = steps.map((s) => `${s.run ?? ""}\n${s.uses ?? ""}`).join("\n");
  if (needles.some((n) => text.includes(n))) return true;
  // In a file, only a string that names the document counts: a mention in a comment does not.
  const named = (body) =>
    [...body.matchAll(/(["'`])([^"'`\n]*)\1/g)].some(([, , s]) =>
      needles.some((n) => s.replace(/^\.\//, "") === n || s === n.split("/").pop()),
    );
  for (const f of filesNamedBy(text)) if (named(withoutComments(f))) return true;
  return false;
}
