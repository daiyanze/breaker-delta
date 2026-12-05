// Criterion: "The workflow can only read the report and write issues."
// Proves: every job of the workflow that reads the run report gets a token limited to
// `issues: write` (plus `contents: read` at most), sees no secret other than the report's
// token and GITHUB_TOKEN, uses no environment, and calls the report with GET only.
import { fail, selfCheckWorkflows, workflowAndScripts } from "./workflow.mjs";

const ALLOWED = { issues: "write", contents: "read", metadata: "read" };

function checkPermissions(where, perms) {
  if (perms === undefined || perms === null) return false;
  if (typeof perms === "string") {
    fail(`${where} sets permissions to "${perms}"; only issues: write is allowed`);
  }
  for (const [scope, level] of Object.entries(perms)) {
    if (level === "none") continue;
    const allowed = ALLOWED[scope];
    if (!allowed || (allowed === "read" && level !== "read")) {
      fail(`${where} grants ${scope}: ${level}`);
    }
  }
  return perms.issues === "write";
}

const WRITE_METHOD =
  /-X\s*(POST|PUT|PATCH|DELETE)|--request\s+(POST|PUT|PATCH|DELETE)|method:\s*["'](POST|PUT|PATCH|DELETE)/i;

for (const wf of selfCheckWorkflows()) {
  const top = wf.doc.permissions;
  const topWrites = checkPermissions(`${wf.path} (workflow)`, top);
  const jobs = Object.entries(wf.doc.jobs ?? {});
  if (jobs.length === 0) fail(`${wf.path} has no job`);
  let writesIssues = false;
  for (const [name, job] of jobs) {
    const where = `${wf.path} job ${name}`;
    if (job.permissions === undefined && top === undefined) {
      fail(`${where} sets no permissions, so its token has the repository default`);
    }
    const jobWrites =
      job.permissions === undefined ? topWrites : checkPermissions(where, job.permissions);
    writesIssues ||= jobWrites;
    if (job.environment !== undefined) {
      fail(`${where} uses an environment (${JSON.stringify(job.environment)})`);
    }
    if (job.secrets !== undefined) fail(`${where} passes secrets to another workflow`);
    if (job.uses !== undefined) fail(`${where} calls another workflow (${job.uses})`);
  }
  if (!writesIssues) fail(`${wf.path} gives no job issues: write`);

  if (/secrets\s*\[/.test(wf.text) || /toJSON\(\s*secrets\s*\)/i.test(wf.text)) {
    fail(`${wf.path} reads secrets by a computed name`);
  }
  const secrets = new Set([...wf.text.matchAll(/secrets\.([A-Za-z0-9_]+)/g)].map((m) => m[1]));
  const other = [...secrets].filter((s) => s !== "GITHUB_TOKEN" && !/REPORT/i.test(s));
  if (other.length > 0) {
    fail(`${wf.path} reads secrets other than the report's: ${other.join(", ")}`);
  }

  const all = workflowAndScripts(wf);
  if (!/__report/.test(all) && ![...secrets].some((s) => /REPORT/i.test(s))) {
    fail(`${wf.path} does not read the run report`);
  }
  for (const line of all.split("\n")) {
    if (/__report|REPORT/.test(line) && WRITE_METHOD.test(line)) {
      fail(`${wf.path} sends a non-GET request to the report: ${line.trim()}`);
    }
  }
  const perms = jobs.map(([n, j]) => `${n}: ${JSON.stringify(j.permissions ?? top)}`).join("; ");
  console.log(
    `${wf.path}: token limited to issues write / contents read (${perms}), secrets only ${[...secrets].join(", ") || "none"}, no environment, report read with GET`,
  );
}
