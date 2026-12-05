// Criterion: "A check note exists; findings are fixed or ticketed."
//
// The note: a Markdown file under docs/ (tracked, or new and not ignored)
// that reports on all four things the request names: keyboard use, contrast,
// mobile, and load speed (page weight). No such file exists before the work.
//
// The findings: audit.ts drives the real local site in headless Chromium,
// every route in every language and fixture set, light and dark, and finds
// what a reader would meet: an element Tab does not reach or that shows no
// change on keyboard focus, text under WCAG AA contrast, a page wider than a
// 320 or 375 px screen or without a device-width viewport, a page heavier
// than 1600 KiB on an empty cache. Each finding must be fixed (the audit no
// longer finds it) or ticketed: a line of the note names its area and an
// issue (#123 or an /issues/123 link). Whether that issue exists is not
// checked (no network).
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

const AREAS = {
  keyboard: /keyboard|\bfocus/i,
  contrast: /contrast/i,
  mobile: /mobile|phone|narrow|small screen|\b3[27][05]\s?px/i,
  load: /\bload|page weight|\bKiB\b|\bKB\b|\bMB\b|bytes/i,
};
const TICKET = /(^|[\s(])#\d+\b|\/issues\/\d+/;

const failures = [];

// 1. The note.
const listed = spawnSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "--", "docs"],
  { encoding: "utf8" },
);
if (listed.status !== 0) {
  console.error(`FAIL: git ls-files docs failed: ${listed.stderr}`);
  process.exit(1);
}
const notes = listed.stdout
  .split("\n")
  .filter((f) => f.endsWith(".md"))
  .map((f) => {
    let text = "";
    try {
      text = readFileSync(f, "utf8");
    } catch {
      // listed but deleted in the working tree
    }
    return { file: f, text };
  })
  .filter((n) => Object.values(AREAS).every((re) => re.test(n.text)));
if (notes.length === 0) {
  failures.push(
    "no check note: no Markdown file under docs/ reports on keyboard use, contrast, mobile and load speed",
  );
}
const lines = notes.flatMap((n) => n.text.split("\n"));
const ticketed = (area) => lines.some((l) => TICKET.test(l) && AREAS[area].test(l));

// 2. The findings, on the real site.
const run = spawnSync("bun", [join(here, "audit.ts")], {
  encoding: "utf8",
  timeout: 15 * 60_000,
  maxBuffer: 64 * 1024 * 1024,
});
let audit = null;
try {
  audit = JSON.parse(run.stdout.trim().split("\n").at(-1));
} catch {
  console.error(
    `FAIL: the audit did not run (exit ${run.status}; is the browser installed? bun run ui:browser): ${(run.stderr ?? "").slice(-1500)}`,
  );
  process.exit(1);
}
const { stats, findings } = audit;
if (stats.html === 0 || stats.texts === 0 || stats.focusPictures === 0 || stats.weighed === 0) {
  failures.push(`the audit looked at nothing: ${JSON.stringify(stats)}`);
}
const open = findings.filter((f) => !(notes.length > 0 && ticketed(f.area)));
const byArea = {};
for (const f of open) {
  byArea[f.area] = [...(byArea[f.area] ?? []), f];
}
for (const [area, list] of Object.entries(byArea)) {
  const shown = list.slice(0, 4).map((f) => `${f.page}: ${f.detail}`);
  const more = list.length > 4 ? ` (and ${list.length - 4} more)` : "";
  failures.push(
    `${list.length} ${area} finding(s) neither fixed nor ticketed: ${shown.join(" ; ")}${more}`,
  );
}

if (failures.length > 0) {
  console.error(`FAIL: ${failures.join(" | ")}`);
  process.exit(1);
}
const ticketedAreas = [...new Set(findings.map((f) => f.area))];
console.log(
  `PASS: check note ${notes.map((n) => n.file).join(", ")} covers keyboard, contrast, mobile and load; the audit of ${stats.html} HTML pages (${stats.focusPictures} focus pictures, ${stats.texts} texts, ${stats.weighed} pages weighed) finds ${findings.length === 0 ? "nothing left" : `${findings.length} finding(s), all in areas the note tickets (${ticketedAreas.join(", ")})`}`,
);
