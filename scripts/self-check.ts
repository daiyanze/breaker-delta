/**
 * The weekly self-check (M4-13, #86): turns the run report (`/__report`,
 * #53) and `bun outdated` into the title and body of one issue a week,
 * covering source health, review statistics and dependency updates.
 * `.github/workflows/self-check.yml` runs it and opens the issue.
 *
 *   bun scripts/self-check.ts title
 *   bun scripts/self-check.ts body <report.json> <http status> <outdated.txt>
 *
 * Only the report's known number, name and slot fields are written, each
 * checked for its kind, never the report's text as it came: the report holds
 * no fetched text (invariant 6). A name is written only when it has no
 * space, `:` or `@` (a package's scope excepted), so no URL, link or
 * @mention reaches the issue even if that ever breaks.
 */
import { existsSync, readFileSync } from "node:fs";
import type { RunReport } from "../apps/pipeline/src/core/report.ts";

const DAY_MS = 86_400_000;

/** ISO 8601 week of the UTC day `ms` falls in, as `2026-W49`. */
export function isoWeek(ms: number): string {
  const d = new Date(ms);
  const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const weekday = (new Date(day).getUTCDay() + 6) % 7; // Monday 0
  const thursday = new Date(day + (3 - weekday) * DAY_MS);
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / DAY_MS / 7) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** The issue's title; the workflow opens no second issue with the same one. */
export function issueTitle(ms: number): string {
  return `Weekly self-check ${isoWeek(ms)}`;
}

export interface Outdated {
  name: string;
  current: string;
  update: string;
  latest: string;
  workspace: string | null;
}

/** A group, step, outcome, status or slot as written; anything else becomes `?`. */
function word(v: unknown): string {
  const s = String(v ?? "");
  return /^[\w.+-]{1,100}$/.test(s) ? s : "?";
}

/**
 * A package name, version or workspace from `bun outdated`: an `@` only as
 * a scope's first character, a `/` only after a scope, and only ` (dev)`,
 * ` (peer)` or ` (optional)` after it; no `:`, so no URL. Anything else
 * becomes `?`.
 */
function pkg(v: unknown): string {
  const s = String(v ?? "");
  return /^(@[\w.-]+\/)?[\w.^~+-]{1,100}( \((dev|peer|optional)\))?$/.test(s) ? s : "?";
}

/** A count as written; anything that is not a finite number becomes `?`. */
function num(v: unknown): string {
  return typeof v === "number" && Number.isFinite(v) ? String(v) : "?";
}

/** Rows of `bun outdated`'s table (with or without the Workspace column). */
export function parseOutdated(text: string): Outdated[] {
  const rows: Outdated[] = [];
  let header: string[] | null = null;
  for (const line of text.split("\n")) {
    if (!line.startsWith("|") || /^\|[-|]+\|?\s*$/.test(line)) continue;
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());
    if (cells[0] === "Package") {
      header = cells.map((c) => c.toLowerCase());
      continue;
    }
    if (!header) continue;
    const at = (name: string) => {
      const i = header?.indexOf(name) ?? -1;
      return i < 0 ? "" : (cells[i] ?? "");
    };
    const ws = at("workspace");
    rows.push({
      name: pkg(at("package")),
      current: pkg(at("current")),
      update: pkg(at("update")),
      latest: pkg(at("latest")),
      workspace: ws ? pkg(ws) : null,
    });
  }
  return rows;
}

function table(head: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
  return [line(head), line(head.map(() => "---")), ...rows.map(line)].join("\n");
}

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function sourceHealth(report: Partial<RunReport>): string {
  const sources = list(report.sources) as RunReport["sources"];
  if (sources.length === 0) return "No fetch group was scanned in the window.";
  const missing = sources.filter((s) => s.missed > 0).length;
  return [
    `${missing} of ${sources.length} fetch groups missed at least one scan.`,
    "",
    table(
      ["Group", "Scans", "Good", "Missed", "Items", "Last good slot"],
      sources.map((s) => [
        s.missed > 0 ? `**${word(s.group)}**` : word(s.group),
        num(s.scans),
        num(s.ok),
        num(s.missed),
        num(s.items),
        s.lastOkSlot === null ? "never" : word(s.lastOkSlot),
      ]),
    ),
  ].join("\n");
}

function reviewStats(report: Partial<RunReport>): string {
  const r = report.reviews;
  if (!r) return "The report has no review statistics.";
  const verdicts = list(r.verdicts) as RunReport["reviews"]["verdicts"];
  return [
    `- Predictions registered: ${num(r.registered)}`,
    `- Predictions due: ${num(r.due)}`,
    `- Due with no verdict yet: ${num(r.overdue)}`,
    "",
    verdicts.length === 0
      ? "No verdict was decided in the window."
      : table(
          ["Outcome", "Status", "Verdicts"],
          verdicts.map((v) => [word(v.outcome), word(v.status), num(v.count)]),
        ),
  ].join("\n");
}

function runs(report: Partial<RunReport>): string {
  const r = report.runs;
  const steps = (list(report.steps) as RunReport["steps"]).filter((s) => s.failed > 0);
  return [
    r
      ? `- Runs: ${num(r.total)} (done ${num(r.done)}, failed ${num(r.failed)}, running ${num(r.running)})`
      : "- Runs: ?",
    r
      ? `- Longest run: ${r.maxDurationMs === null ? "none finished" : `${num(r.maxDurationMs)} ms`}`
      : "",
    "",
    steps.length === 0
      ? "No step failed."
      : table(
          ["Step with failures", "Failed", "Done", "Attempts"],
          steps.map((s) => [word(s.step), num(s.failed), num(s.done), num(s.attempts)]),
        ),
  ]
    .filter((l, i, all) => l !== "" || all[i - 1] !== "")
    .join("\n");
}

function dependencies(outdated: Outdated[] | null): string {
  if (outdated === null) {
    return "**Dependency status is unknown:** `bun outdated` failed or did not run.";
  }
  if (outdated.length === 0) return "Every dependency is at its latest version.";
  return table(
    ["Package", "Current", "Update", "Latest", "Workspace"],
    outdated.map((o) => [o.name, o.current, o.update, o.latest, o.workspace ?? "root"]),
  );
}

export interface SelfCheckInput {
  /** The parsed report, or null when it could not be read. */
  report: Partial<RunReport> | null;
  /** The HTTP status of the report request (0 when none came back). */
  status: number;
  outdated: Outdated[] | null;
}

export function issueBody({ report, status, outdated }: SelfCheckInput): string {
  const w = report?.window;
  const parts = [
    "The weekly self-check (`.github/workflows/self-check.yml`, #86): the run report and dependency updates.",
    "",
  ];
  if (report === null) {
    parts.push(
      `**The run report could not be read** (HTTP ${status || "none"}). Check \`REPORT_URL\`, the \`REPORT_TOKEN\` secret and that the pipeline answers \`/__report\`.`,
      "",
    );
  } else {
    parts.push(
      `Window: ${num(w?.days)} UTC days, ${word(w?.fromDay)} to ${word(w?.toDay)}.`,
      "",
      "## Source health",
      "",
      sourceHealth(report),
      "",
      "## Review statistics",
      "",
      reviewStats(report),
      "",
      "## Runs",
      "",
      runs(report),
      "",
    );
  }
  parts.push("## Dependency updates", "", dependencies(outdated), "");
  return parts.join("\n");
}

/**
 * `bun outdated`'s saved output, or null when its status is unknown: the
 * workflow removes the file when the command fails, and a run that worked
 * always prints at least its version line, so an empty file is a failure too.
 */
export function readOutdated(path: string): Outdated[] | null {
  if (!existsSync(path)) return null;
  const text = readFileSync(path, "utf8");
  return text.trim() === "" ? null : parseOutdated(text);
}

function readReport(path: string, status: number): Partial<RunReport> | null {
  if (status !== 200 || !existsSync(path)) return null;
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
    return parsed && typeof parsed === "object" ? (parsed as Partial<RunReport>) : null;
  } catch {
    return null;
  }
}

if (import.meta.main) {
  const [mode, reportPath, statusText, outdatedPath] = process.argv.slice(2);
  if (mode === "title") {
    console.log(issueTitle(Date.now()));
  } else if (mode === "body" && reportPath && outdatedPath) {
    const status = Number(statusText) || 0;
    const outdated = readOutdated(outdatedPath);
    console.log(issueBody({ report: readReport(reportPath, status), status, outdated }));
  } else {
    console.error(
      "usage: bun scripts/self-check.ts title | body <report.json> <status> <outdated.txt>",
    );
    process.exit(2);
  }
}
