/**
 * `bun run export`: export the local-mode content database by the table
 * allow-list (`data-export.ts`) and push it to the public data repository
 * (#85).
 *
 * Usage:
 *   bun run export --repo <git remote> [--data-dir <dir>] [--branch main]
 *
 * `--repo` falls back to `BD_EXPORT_REPO`; with neither, nothing is pushed
 * and the command fails. The push uses git's own credentials (an SSH key or
 * a credential helper the owner set up); this command reads no secret.
 * The repository is cloned into a temporary folder, the export's files
 * replace the previous export's, and one commit is pushed. An export equal
 * to the last one pushes nothing.
 *
 * Only `<dir>/content.db` is opened, read-only. The private database
 * (`private.sqlite`) is never opened.
 */
import { Database as SQLite } from "bun:sqlite";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { exportFiles } from "./data-export.ts";

const README = `# Breaker Delta public data

The content database of Breaker Delta, exported by \`bun run export\`
(\`scripts/export.ts\` in the Breaker Delta repository).

- \`manifest.json\`: the export's format, the migrations its schema comes
  from, and each table's row count.
- \`tables/<name>.jsonl\`: one JSON object per row.

Rebuild a database from a checkout of this repository with
\`bun run restore --from <this folder> --data-dir <dir>\`.

Subscribers and anything else from the private database are never here.
Desk editors' ids are replaced by "desk"; error messages are left out.
`;

function git(cwd: string, args: string[]): string {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (r.status !== 0) {
    throw new Error(`git ${args[0]} failed (${r.status}): ${(r.stderr ?? "").trim().slice(-300)}`);
  }
  return r.stdout;
}

export function main(argv: readonly string[], env = process.env): number {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      "data-dir": { type: "string" },
      repo: { type: "string" },
      branch: { type: "string" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log("usage: bun run export --repo <git remote> [--data-dir <dir>] [--branch main]");
    return 0;
  }
  const repo = values.repo ?? env.BD_EXPORT_REPO;
  if (!repo) {
    console.error("export: no repository: pass --repo or set BD_EXPORT_REPO");
    return 2;
  }
  const branch = values.branch ?? "main";
  const dataDir = resolve(values["data-dir"] ?? env.BD_DATA_DIR ?? ".bd-data");
  const dbPath = join(dataDir, "content.db");
  if (!existsSync(dbPath)) {
    console.error(`export: no content database at ${dbPath}`);
    return 2;
  }

  const db = new SQLite(dbPath, { readonly: true });
  let files: Map<string, string>;
  try {
    files = exportFiles(db);
  } finally {
    db.close();
  }

  const work = mkdtempSync(join(tmpdir(), "bd-export-"));
  try {
    git(work, ["clone", "--quiet", repo, "."]);
    // Continue the branch the remote already has; a new branch starts empty.
    const remoteHas = git(work, ["ls-remote", "--heads", "origin", branch]).trim() !== "";
    if (remoteHas) {
      git(work, ["fetch", "--quiet", "origin", branch]);
      git(work, ["checkout", "--quiet", "-B", branch, "FETCH_HEAD"]);
    } else {
      git(work, ["checkout", "--quiet", "--orphan", branch]);
      git(work, ["rm", "-r", "--quiet", "--cached", "--ignore-unmatch", "."]);
      for (const name of readdirSync(work)) {
        if (name !== ".git") rmSync(join(work, name), { recursive: true, force: true });
      }
    }
    rmSync(join(work, "tables"), { recursive: true, force: true });
    for (const [path, text] of files) {
      const file = join(work, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
    if (!existsSync(join(work, "README.md"))) writeFileSync(join(work, "README.md"), README);
    git(work, ["add", "-A"]);
    if (git(work, ["status", "--porcelain"]).trim() === "") {
      console.log(`export: unchanged since the last export; nothing pushed`);
      return 0;
    }
    const tables = [...files.keys()].filter((p) => p.startsWith("tables/")).length;
    git(work, ["commit", "--quiet", "-m", `Export of ${new Date().toISOString()}`]);
    git(work, ["push", "--quiet", "origin", `HEAD:refs/heads/${branch}`]);
    console.log(`export: pushed ${tables} tables to ${branch}`);
    return 0;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
