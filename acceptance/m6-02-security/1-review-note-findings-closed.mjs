// Criterion: "A review note exists and every finding is closed."
//
// Reads the repository as it is (files git tracks or would add):
// 1. The note: exactly one Markdown file at the root or under docs/ whose
//    first `# ` heading says "security review".
// 2. It covers the five areas the request names: secrets, permissions, rate
//    limits, admin (desk) protection, workflows.
// 3. It accounts for what is really there, so it cannot be a note that read
//    nothing: it names every workflow file in .github/workflows, and every
//    secret name a workflow reads (`secrets.X` outside comments) or the
//    Cloudflare guide tells an operator to set (docs/deploy-cloudflare.md).
// 4. Its findings: every section whose heading says "finding" holds them.
//    In such a section, its sub-headings are the findings when it has any;
//    otherwise each top-level list item or table body row is one. There is
//    at least one finding, and every finding is closed: it cites the pull
//    request or issue that closes it (`#123`, or a github.com issues/pull
//    URL), not this review's own issue #97 (the owner's note on #97: each
//    finding is closed with a PR or an issue).
// Whether a cited PR is merged or an issue really exists needs the network:
// see COVERAGE.md.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";

const failures = [];
const git = (...args) => execFileSync("git", args, { encoding: "utf8" });

const markdown = git("ls-files", "-co", "--exclude-standard", "--", "*.md")
  .split("\n")
  .filter((p) => p !== "" && (p.startsWith("docs/") || !p.includes("/")));
const firstH1 = (text) => text.split("\n").find((l) => /^# /.test(l)) ?? "";
const notes = markdown.filter((p) => {
  try {
    return /security review/i.test(firstH1(readFileSync(p, "utf8")));
  } catch {
    return false;
  }
});

if (notes.length !== 1) {
  console.error(
    notes.length === 0
      ? "FAIL: no review note: no Markdown file at the root or under docs/ has a first heading that says \"security review\""
      : `FAIL: more than one security review note: ${notes.join(", ")}`,
  );
  process.exit(1);
}
const notePath = notes[0];
const note = readFileSync(notePath, "utf8");
const lower = note.toLowerCase();

// 2. The five areas.
const areas = [
  ["secrets", /secret/],
  ["permissions", /permission/],
  ["rate limits", /rate[\s-]?limit/],
  ["admin protection", /\b(admin|desk)\b/],
  ["workflows", /workflow/],
];
for (const [name, re] of areas) {
  if (!re.test(lower)) failures.push(`the note does not cover ${name}`);
}

// 3. What is really there.
const mentions = (name) =>
  new RegExp(`(^|[^A-Za-z0-9_.-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^A-Za-z0-9_-])`).test(
    note,
  );
const workflowDir = ".github/workflows";
const workflows = readdirSync(workflowDir).filter((f) => /\.ya?ml$/.test(f));
const missingWorkflows = workflows.filter((f) => !mentions(f));
if (missingWorkflows.length > 0) {
  failures.push(`the note does not name these workflows: ${missingWorkflows.join(", ")}`);
}
const secrets = new Set();
for (const f of workflows) {
  for (const line of readFileSync(`${workflowDir}/${f}`, "utf8").split("\n")) {
    if (/^\s*#/.test(line)) continue;
    for (const m of line.replace(/\s#.*$/, "").matchAll(/secrets\.([A-Za-z_][A-Za-z0-9_]*)/g)) {
      secrets.add(m[1]);
    }
  }
}
for (const m of readFileSync("docs/deploy-cloudflare.md", "utf8").matchAll(
  /\b([A-Z][A-Z0-9_]*_(?:TOKEN|SECRET|PASSWORD|KEY))\b/g,
)) {
  secrets.add(m[1]);
}
const missingSecrets = [...secrets].sort().filter((s) => !mentions(s));
if (missingSecrets.length > 0) {
  failures.push(`the note does not name these secrets: ${missingSecrets.join(", ")}`);
}

// 4. Findings, each closed.
const lines = note.split("\n");
const heading = (l) => {
  const m = /^(#{1,6})\s+(.*)$/.exec(l);
  return m ? { level: m[1].length, text: m[2] } : null;
};
const findings = [];
let fence = false;
const fenced = lines.map((l) => {
  if (/^\s*(```|~~~)/.test(l)) {
    fence = !fence;
    return true;
  }
  return fence;
});
for (let i = 0; i < lines.length; i++) {
  const h = fenced[i] ? null : heading(lines[i]);
  if (h === null || !/finding/i.test(h.text)) continue;
  let end = i + 1;
  while (end < lines.length) {
    const e = fenced[end] ? null : heading(lines[end]);
    if (e !== null && e.level <= h.level) break;
    end++;
  }
  const body = [];
  for (let j = i + 1; j < end; j++) body.push({ line: lines[j], fenced: fenced[j], at: j + 1 });
  const subs = body.filter((b) => !b.fenced && heading(b.line) !== null);
  if (subs.length > 0) {
    // Each sub-heading is a finding; its text runs to the next sub-heading.
    const top = Math.min(...subs.map((b) => heading(b.line).level));
    const starts = subs.filter((b) => heading(b.line).level === top);
    starts.forEach((s, k) => {
      const stop = k + 1 < starts.length ? starts[k + 1].at : end + 1;
      const text = lines.slice(s.at - 1, stop - 1).join("\n");
      findings.push({ at: s.at, title: heading(s.line).text, text });
    });
    i = end - 1;
    continue;
  }
  // Top-level list items (with their indented continuation) and table body rows.
  let current = null;
  for (const b of body) {
    if (b.fenced) {
      if (current) current.text += `\n${b.line}`;
      continue;
    }
    if (/^([-*+]|\d+[.)])\s+/.test(b.line)) {
      current = { at: b.at, title: b.line.trim(), text: b.line };
      findings.push(current);
    } else if (/^\s*\|/.test(b.line)) {
      current = null;
      const prev = lines[b.at - 2] ?? "";
      const next = lines[b.at] ?? "";
      const isSeparator = /^\s*\|?[\s:|-]+\|?\s*$/.test(b.line) && b.line.includes("-");
      const isHeader = /^\s*\|?[\s:|-]+\|?\s*$/.test(next) && next.includes("-") && !/^\s*\|/.test(prev);
      if (!isSeparator && !isHeader) findings.push({ at: b.at, title: b.line.trim(), text: b.line });
    } else if (current && (/^\s+\S/.test(b.line) || b.line.trim() === "")) {
      current.text += `\n${b.line}`;
    } else if (b.line.trim() !== "") {
      current = null;
    }
  }
  i = end - 1;
}

const closers = (text) => {
  const found = [];
  for (const m of text.matchAll(/(?<![\w&/])#(\d+)\b/g)) found.push(Number(m[1]));
  for (const m of text.matchAll(/github\.com\/[\w.-]+\/[\w.-]+\/(?:issues|pull)\/(\d+)/g)) {
    found.push(Number(m[1]));
  }
  return found.filter((n) => n !== 97);
};
if (findings.length === 0) {
  failures.push('the note lists no findings (none under a heading that says "finding")');
}
const open = findings.filter((f) => closers(f.text).length === 0);
for (const f of open) {
  failures.push(
    `finding at ${notePath}:${f.at} is not closed: it cites no PR or issue: ${f.title.slice(0, 80)}`,
  );
}

if (failures.length > 0) {
  for (const f of failures) console.error(`FAIL: ${f}`);
  process.exit(1);
}
console.log(
  `PASS: ${notePath} reviews secrets, permissions, rate limits, admin protection and workflows, names all ${workflows.length} workflows and ${secrets.size} secrets, and each of its ${findings.length} findings cites the PR or issue that closes it`,
);
