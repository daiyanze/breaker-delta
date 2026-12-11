/**
 * Labels a PR by kind (#558), so the release notes (#557,
 * `scripts/release-notes.ts`) group it and the version bump reads it.
 * `.github/workflows/pr-labels.yml` runs it when a PR into `develop` is
 * opened or edited.
 *
 *   bun scripts/pr-labels.ts <pr number>
 *
 * A PR gets the kind labels of the issues it names (a closing keyword in
 * its body, or `(#n)` at the end of its title), and a label from its
 * title's conventional prefix (`fix(web): ...`). It only adds: a label
 * someone set or removed by hand after the first run is not fought over,
 * since a label is added only when the PR has none of the kind labels yet.
 */

/** The labels the release notes group by; nothing else is copied. */
export const KIND_LABELS = ["bug", "enhancement", "documentation", "ui", "dependencies"] as const;

const PREFIXES: [RegExp, string][] = [
  [/^chore\(deps\)/, "dependencies"],
  [/^fix(\(|:|!)/, "bug"],
  [/^(feat|perf)(\(|:|!)/, "enhancement"],
  [/^docs(\(|:|!)/, "documentation"],
  [/^\[ui\]/i, "ui"],
];

/** The issue numbers a PR names: closing keywords in the body, `(#n)` ending the title. */
export function linkedIssues(title: string, body: string): number[] {
  const found = new Set<number>();
  for (const m of body.matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)\b/gi))
    found.add(Number(m[1]));
  const end = /\(#(\d+)\)\s*$/.exec(title);
  if (end) found.add(Number(end[1]));
  return [...found].sort((a, b) => a - b);
}

/** The kind labels for a PR from its title and its issues' labels, in KIND_LABELS order. */
export function labelsFor(title: string, issueLabels: string[]): string[] {
  const out = new Set<string>(
    issueLabels.filter((l) => (KIND_LABELS as readonly string[]).includes(l)),
  );
  const t = title.trim().toLowerCase();
  for (const [re, label] of PREFIXES) if (re.test(t)) out.add(label);
  return KIND_LABELS.filter((l) => out.has(l));
}

async function main(): Promise<void> {
  const n = Number(process.argv[2]);
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!Number.isInteger(n) || n <= 0 || !repo || !token) {
    throw new Error(
      "usage: bun scripts/pr-labels.ts <pr number>, with GITHUB_REPOSITORY and GITHUB_TOKEN set",
    );
  }
  const api = async (path: string, init?: RequestInit): Promise<Response> =>
    fetch(`https://api.github.com/repos/${repo}/${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
    });
  type Issue = {
    title: string;
    body: string | null;
    labels: { name: string }[];
    pull_request?: unknown;
  };
  const read = async (path: string): Promise<Issue | null> => {
    const res = await api(path);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return (await res.json()) as Issue;
  };

  const pr = await read(`issues/${n}`);
  if (!pr) throw new Error(`#${n} not found`);
  const has = pr.labels.map((l) => l.name);
  if (has.some((l) => (KIND_LABELS as readonly string[]).includes(l))) {
    console.log(`#${n} already has a kind label: ${has.join(", ")}`);
    return;
  }
  const issueLabels: string[] = [];
  for (const i of linkedIssues(pr.title, pr.body ?? "")) {
    const issue = await read(`issues/${i}`);
    if (issue && !issue.pull_request) issueLabels.push(...issue.labels.map((l) => l.name));
  }
  const labels = labelsFor(pr.title, issueLabels);
  if (labels.length === 0) {
    console.log(`#${n}: no kind found`);
    return;
  }
  const res = await api(`issues/${n}/labels`, { method: "POST", body: JSON.stringify({ labels }) });
  if (!res.ok) throw new Error(`labels on #${n}: HTTP ${res.status}`);
  console.log(`#${n}: ${labels.join(", ")}`);
}

if (import.meta.main) await main();
