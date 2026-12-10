// Criterion: "A one-page plan exists." (#102): alert channel, withdrawal
// procedure from the desk, who answers comments and when, with the owner as
// the default responder.
//
// Finds the plan in docs/ (a Markdown file whose name says "launch"), then
// proves: it fits on one printed page; it has a section for each of the three
// topics; the withdrawal steps use the desk as it really is (its path, the
// tab label and the retract action an editor sees, read from the site's own
// code and English strings); the comments section names the owner and a
// time; and every desk path, `bun run` script and repository path the plan
// names exists. Reads files only: no network, writes nothing.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";

const fail = (why) => {
  console.error(`FAIL: ${why}`);
  process.exit(1);
};
const read = (p) => readFileSync(p, "utf8");

// ------------------------------------------------------------ find the plan
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const candidates = walk("docs").filter(
  (p) => p.endsWith(".md") && /launch/i.test(basename(p)) && !p.startsWith(join("docs", "adr")),
);
let planPath;
if (candidates.length === 1) planPath = candidates[0];
else if (candidates.includes(join("docs", "launch-day.md"))) planPath = join("docs", "launch-day.md");
else if (candidates.length === 0) fail("no launch-day plan: no Markdown file under docs/ with 'launch' in its name");
else fail(`more than one candidate plan: ${candidates.join(", ")}`);
const plan = read(planPath);
if (plan.trim().length === 0) fail(`${planPath} is empty`);

// ----------------------------------------------------------- one page only
// A printed page holds about 60 lines of 100 characters; Markdown marks are
// stripped first so a table or a link does not count its syntax.
const prose = plan
  .replace(/<!--[\s\S]*?-->/g, "")
  .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
  .replace(/[`*_#>|]/g, "")
  .replace(/^\s*-{3,}\s*$/gm, "");
const words = prose.split(/\s+/).filter(Boolean).length;
const lines = prose
  .split("\n")
  .reduce((n, line) => n + Math.max(1, Math.ceil(line.trim().length / 100)), 0);
if (words > 650) fail(`${planPath} has ${words} words; one page holds about 650 at most`);
if (lines > 66) fail(`${planPath} runs to about ${lines} printed lines; one page holds 66`);

// ------------------------------------------------- the three topic sections
const sections = [];
for (const line of plan.split("\n")) {
  const h = /^#{2,4}\s+(.*)$/.exec(line);
  if (h) sections.push({ title: h[1], body: "" });
  else if (sections.length > 0) sections[sections.length - 1].body += `${line}\n`;
}
const section = (re, what) => {
  const s = sections.find((x) => re.test(x.title));
  if (s === undefined) fail(`${planPath} has no section (## heading) on ${what}`);
  const n = s.body.split(/\s+/).filter(Boolean).length;
  if (n < 15) fail(`the section "${s.title}" on ${what} has only ${n} words`);
  return s;
};
const alert = section(/alert/i, "the alert channel");
const withdraw = section(/withdraw|retract/i, "the withdrawal procedure");
const comments = section(/comment/i, "who answers comments and when");

// --------------------------------------------- the desk, as the code has it
const deskPage = read("apps/web/src/core/pages/desk.tsx");
const deskPath = /DESK_PATH\s*=\s*"([^"]+)"/.exec(deskPage)?.[1];
if (deskPath === undefined) fail("cannot read DESK_PATH from apps/web/src/core/pages/desk.tsx");
const tabIds = [...deskPage.matchAll(/\btab\(\s*"([a-z-]+)"/g)].map((m) => m[1]);
if (!tabIds.includes("corrections")) fail("the desk has no corrections tab to withdraw from");
const en = read("apps/web/src/core/strings/en.ts");
const str = (key) => new RegExp(`"${key.replace(".", "\\.")}":\\s*"([^"]*)"`).exec(en)?.[1];
const tabLabel = str("desk.t4"); // the Corrections tab's label
const retract = str("desk.fxA2")?.split(":")[0]; // "Retract", the action's first word
if (tabLabel === undefined || retract === undefined) fail("cannot read the desk's labels from en.ts");

// Every desk path literal the web app knows.
const webFiles = walk("apps/web/src").filter((p) => /\.(ts|tsx)$/.test(p));
const knownPaths = new Set([deskPath]);
for (const f of webFiles) {
  for (const m of read(f).matchAll(/["`](\/admin[^"`?$]*)/g)) knownPaths.add(m[1].replace(/\/$/, ""));
}

// ---------------------------------------- withdrawal goes through the desk
const wb = withdraw.body;
if (!wb.includes(deskPath)) fail(`the withdrawal section does not name the desk path ${deskPath}`);
if (!new RegExp(`\\b${tabLabel}\\b`).test(wb)) fail(`the withdrawal section does not name the desk tab "${tabLabel}"`);
if (!new RegExp(`\\b${retract}\\b`).test(wb)) fail(`the withdrawal section does not name the desk action "${retract}"`);
const steps = wb.split("\n").filter((l) => /^\s*\d+[.)]\s+\S/.test(l)).length;
if (steps < 3) fail(`the withdrawal section has ${steps} numbered steps; a procedure needs at least 3`);

// ------------------------------------- comments: the owner, and when
const cb = comments.body;
if (!/\bowner\b/i.test(cb)) fail("the comments section does not name the owner as responder");
if (!/\bdefault\b/i.test(cb)) fail("the comments section does not say who the default responder is");
const time =
  /\b\d{1,2}:\d{2}\b|\b\d{1,2}\s*(am|pm)\b|\b\d+\s*(minutes?|mins?|hours?|hrs?|h)\b|\b(UTC|JST|GMT)\b/i;
if (!time.test(cb)) fail("the comments section names no time (a clock time or a response window)");

// ------------------------------------- the alert channel says where it goes
if (!/`[^`]+`|https?:\/\/|\b(e-?mail|issue|Slack|Discord|Telegram|SMS|phone|Matrix|ntfy|webhook)\b/i.test(alert.body))
  fail("the alert section names no concrete channel");

// ------------------------- every desk path, script and file it names exists
for (const m of plan.matchAll(/\/admin[^\s`)"'<>\]*,;]*/g)) {
  const [path, query] = m[0].replace(/[.]+$/, "").split("?");
  const clean = path.replace(/\/$/, "") || deskPath;
  if (!knownPaths.has(clean)) fail(`the plan names the desk path ${m[0]}, which the site does not have`);
  const tab = new URLSearchParams(query ?? "").get("tab");
  if (tab !== null && !tabIds.includes(tab)) fail(`the plan names the desk tab "${tab}"; the desk has ${tabIds.join(", ")}`);
}
const scripts = JSON.parse(read("package.json")).scripts ?? {};
for (const m of plan.matchAll(/\bbun run ([\w:-]+)/g)) {
  if (!(m[1] in scripts)) fail(`the plan names \`bun run ${m[1]}\`, which package.json does not have`);
}
for (const m of plan.matchAll(/`([^`\s]+)`/g)) {
  const p = m[1].replace(/[#:].*$/, "");
  if (/^(apps|packages|docs|scripts|design|evals|\.github)\/[\w./-]+$/.test(p) && !existsSync(p))
    fail(`the plan names ${p}, which is not in the repository`);
}

// The plan must be part of the change, not an ignored file.
try {
  execFileSync("git", ["check-ignore", "-q", planPath]);
  fail(`${planPath} is ignored by git`);
} catch (e) {
  if (e.status !== 1) throw e;
}

console.log(
  `${planPath}: one page (${words} words, ~${lines} lines); alert, withdrawal and comments sections; withdrawal in ${steps} steps via ${deskPath} "${tabLabel}" / "${retract}"; owner is default responder with a time; every desk path, script and file it names exists`,
);
