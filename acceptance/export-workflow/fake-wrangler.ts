/**
 * Helper for the export-workflow checks (not a check): the `wrangler` the
 * simulated workflow run reaches (sim.ts puts it first on PATH and points
 * every `bun x wrangler`, `bunx wrangler`, `npx wrangler` and
 * `cloudflare/wrangler-action` command at it). No network.
 *
 * It logs every call (arguments and folder) as a JSON line to
 * `$FAKE_WRANGLER_LOG`, and answers like wrangler 4 would for the account
 * the checks stand in for:
 *
 * - `d1 export <db> --remote --output <file>`: writes a SQL dump of the
 *   remote database, in the form `wrangler d1 export` writes (a
 *   `PRAGMA defer_foreign_keys=TRUE;` line, then the schema and rows, no
 *   transaction). `bd-content` (or its binding `DB`) is
 *   `$FAKE_D1_CONTENT`; `bd-private` is `$FAKE_D1_PRIVATE`. Any other name
 *   fails ("database not found"). Without `--remote` it fails: the account's
 *   data is only remote, a local D1 is empty. Without a
 *   `CLOUDFLARE_API_TOKEN` it fails, as wrangler does in CI.
 * - `--version`, `whoami`: answer. Anything else fails, by name.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const argv = process.argv.slice(2);
appendFileSync(
  process.env.FAKE_WRANGLER_LOG ?? "/dev/null",
  `${JSON.stringify({ argv, cwd: process.cwd() })}\n`,
);

function die(message: string): never {
  console.error(`✘ [ERROR] ${message}`);
  process.exit(1);
}

if (argv[0] === "--version" || argv[0] === "-v" || argv[0] === "version") {
  console.log("4.164.0");
  process.exit(0);
}
if (!process.env.CLOUDFLARE_API_TOKEN) {
  die("In a non-interactive environment, it's necessary to set a CLOUDFLARE_API_TOKEN");
}
if (argv[0] === "whoami") {
  console.log("You are logged in with an API Token.");
  process.exit(0);
}
if (argv[0] === "d1" && argv[1] === "export") {
  const rest = argv.slice(2);
  const valued = new Set(["--output", "-o", "--config", "-c", "--env", "-e", "--table", "--cwd"]);
  let name: string | undefined;
  let output: string | undefined;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i] as string;
    if (a.startsWith("--output=")) output = a.slice("--output=".length);
    else if (a === "--output" || a === "-o") output = rest[++i];
    else if (valued.has(a)) i++;
    else if (!a.startsWith("-") && name === undefined) name = a;
  }
  if (!name) die("Not enough non-option arguments: got 0, need at least 1");
  if (!output) die("Missing required argument: output");
  if (!rest.includes("--remote")) {
    die(`No local data for "${name}": the account's D1 data is remote (pass --remote)`);
  }
  let file: string | undefined;
  if (name === "bd-content" || name === "DB") file = process.env.FAKE_D1_CONTENT;
  else if (name === "bd-private") file = process.env.FAKE_D1_PRIVATE;
  if (!file) die(`Couldn't find a D1 DB with the name or binding '${name}'`);
  const dump = execFileSync("sqlite3", [file, ".dump"], { encoding: "utf8", maxBuffer: 1 << 30 })
    .split("\n")
    .filter((l) => !/^(BEGIN TRANSACTION;|COMMIT;|PRAGMA foreign_keys=OFF;)$/.test(l))
    .join("\n");
  writeFileSync(resolve(output), `PRAGMA defer_foreign_keys=TRUE;\n${dump}\n`);
  console.log(`🌀 Downloading SQL to ${output}\n🌀 Done!`);
  process.exit(0);
}
die(`fake wrangler: command not supported by the checks: wrangler ${argv.join(" ")}`);
