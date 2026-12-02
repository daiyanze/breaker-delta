/**
 * Breaks the UI on purpose and expects the screenshot check (`screens.ts`)
 * to say which components it changed. Run nightly (`screens-nightly.yml`):
 *
 *   bun apps/web/scripts/screens-selftest.ts
 *
 * Edits files of a clean checkout, and puts each back.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../../..");
const UI = join(ROOT, "packages/ui/src");

interface Break {
  name: string;
  file: string;
  edit(text: string): string;
  /** Components the check must name. */
  changed: string[];
  /** Whether a component outside the edited folder changes, which fails the run. */
  fails: boolean;
}

const append = (css: string) => (text: string) => `${text}\n${css}\n`;
const replace = (from: string, to: string) => (text: string) => {
  if (!text.includes(from)) throw new Error(`self-test: "${from}" is not there any more`);
  return text.replace(from, to);
};

const BREAKS: Break[] = [
  {
    name: "a hover style",
    file: "primitives/Button/Button.css",
    edit: append("@layer primitives { .Button:hover { letter-spacing: 1px; } }"),
    changed: ["Button", "CopyLink", "SearchEntry"],
    fails: true,
  },
  {
    name: "a focus ring",
    file: "primitives/Button/Button.css",
    edit: append("@layer primitives { .Button:focus-visible { outline-offset: 9px; } }"),
    changed: ["Button", "CopyLink"],
    fails: true,
  },
  {
    name: "a style other components use",
    file: "patterns/Stamp/Stamp.css",
    edit: append("@layer patterns { .Stamp { opacity: 0.5; } }"),
    changed: ["Stamp", "Ledger", "TicketStub"],
    fails: true,
  },
  {
    name: "a component's own style",
    file: "patterns/WriterScores/WriterScores.css",
    edit: append("@layer patterns { .WriterScores { opacity: 0.5; } }"),
    changed: ["WriterScores"],
    fails: false,
  },
  {
    name: "islands that render something else",
    file: "runtime/loader.ts",
    edit: replace(
      "hydrate(h(module.default.component, props), this)",
      'hydrate(h(module.default.component, props), this), this.append("x")',
    ),
    changed: ["ThemeSwitch", "SourceTile", "CopyLink", "Index"],
    fails: true,
  },
];

function screens(args: string[]) {
  const cmd = ["bun", "apps/web/scripts/screens.ts", ...args];
  const run = Bun.spawnSync(cmd, { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
  return { code: run.exitCode, text: `${run.stdout}${run.stderr}` };
}

const dirty = Bun.spawnSync(["git", "status", "--porcelain", "packages"], { cwd: ROOT }).stdout;
if (dirty.length > 0) throw new Error("self-test: packages/ has changes; commit them first");
const temp = mkdtempSync(join(tmpdir(), "ui-selftest-"));
const problems: string[] = [];
try {
  const file = join(temp, "hashes.json");
  const write = screens([`--write=${file}`]);
  if (write.code !== 0) throw new Error(write.text);
  for (const b of BREAKS) {
    const path = join(UI, b.file);
    const text = readFileSync(path, "utf8");
    let result: ReturnType<typeof screens>;
    try {
      writeFileSync(path, b.edit(text));
      result = screens(["--base=HEAD", `--hashes=${file}`]);
    } finally {
      writeFileSync(path, text);
    }
    const missed = b.changed.filter((name) => !result.text.includes(`  ${name}: `));
    const ok = missed.length === 0 && result.code === (b.fails ? 1 : 0);
    console.log(`${ok ? "ok" : "FAILED"}  ${b.name}`);
    if (!ok) problems.push(`${b.name}: missed ${missed.join(", ") || "none"}\n${result.text}`);
  }
  const clean = screens(["--base=HEAD", `--hashes=${file}`]);
  if (clean.code !== 0 || !/all as in the base|no state differs/.test(clean.text)) {
    problems.push(`nothing broken: ${clean.text}`);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
