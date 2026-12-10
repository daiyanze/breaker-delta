// Criterion: "The content database can be rebuilt from an export."
//
// Makes a local-mode data folder (setup.ts: the content database after three
// real pipeline runs, plus the private database). Runs the real export
// (`bun run export`, see lib.mjs) into a local bare repository standing in for
// the public data repository, and keeps a copy of the original content
// database aside. The data folder is then deleted, so nothing but the pushed
// export is left to rebuild from. The newest pushed branch is checked out
// into an empty folder and the real restore (`bun run restore`) rebuilds a
// content database from it into a new data folder.
//
// Proof (compare.ts): the rebuilt database has every table, column and
// migration of the original, and the real local site over it serves the same
// pages and API answers, status and body, as over the original: the front
// page in each language, every topic page, changes, echoes, record, sources,
// every source page, feed, sitemap and /api/v1.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  bareRepo,
  checkoutNewest,
  fail,
  makeDataDir,
  runExport,
  runRestore,
  scratch,
} from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = scratch();
const dataDir = join(root, "data");
makeDataDir(dataDir);
const repo = bareRepo(join(root, "public-data.git"));

runExport(dataDir, repo);

const reference = join(root, "reference");
mkdirSync(reference);
copyFileSync(join(dataDir, "content.db"), join(reference, "content.db"));
rmSync(dataDir, { recursive: true, force: true });

const exported = join(root, "checkout");
const ref = checkoutNewest(repo, exported);

const rebuilt = join(root, "rebuilt");
mkdirSync(rebuilt);
runRestore(exported, rebuilt);

const out = execFileSync("bun", [join(here, "compare.ts"), reference, rebuilt], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "pipe"],
  timeout: 300_000,
});
const result = JSON.parse(out.trim().split("\n").pop());
if (!result.ok)
  fail(`the rebuilt content database differs: ${result.problems.slice(0, 5).join("; ")}`);

console.log(
  `content database rebuilt from the pushed export (${ref}): same tables, columns and migrations, and the site serves the same ${result.pages} pages and API answers (${result.topics} topic pages)`,
);
