// Criterion: "The export contains nothing from the private database."
//
// Makes a local-mode data folder holding both databases (setup.ts): the
// content database after three real pipeline runs, and the private database
// with a subscriber, a send and a delivery made of random markers. Runs the
// real export (`bun run export`, see lib.mjs) into a local bare repository
// standing in for the public data repository, then reads back every object
// the push left there (every commit, tree and blob of every branch, gzip
// blobs unpacked) and proves:
//   - the push happened and holds the content (a topic slug of the content
//     database is in it), so an empty export cannot pass;
//   - no private value is in it: not the address, the token key, the
//     subscriber or send id, the subject or the delivery error;
//   - no private table is in it: no file named after one, and no
//     `CREATE TABLE` for subscribers, sends or deliveries (a SQL dump or a
//     SQLite file would hold that text).
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { bareRepo, fail, git, gitEnv, makeDataDir, refs, runExport, scratch } from "./lib.mjs";

const PRIVATE_TABLES = ["subscribers", "sends", "deliveries"];

const root = scratch();
const dataDir = join(root, "data");
const { markers, slug } = makeDataDir(dataDir);
const repo = bareRepo(join(root, "public-data.git"));

runExport(dataDir, repo);

const branches = refs(repo);
if (branches.length === 0) fail("the export pushed no branch to the data repository");

// Every object in the repository, with its type.
const list = git([
  "--git-dir",
  repo,
  "cat-file",
  "--batch-all-objects",
  "--batch-check=%(objectname) %(objecttype)",
])
  .split("\n")
  .filter(Boolean)
  .map((line) => line.split(" "));
const contents = [];
for (const [id, type] of list) {
  let body = execFileSync("git", ["--git-dir", repo, "cat-file", type, id], {
    env: gitEnv,
    maxBuffer: 1 << 30,
  });
  contents.push({ id, type, body });
  if (type === "blob" && body[0] === 0x1f && body[1] === 0x8b) {
    try {
      body = gunzipSync(body);
      contents.push({ id: `${id} (gunzipped)`, type, body });
    } catch {
      // not gzip after all
    }
  }
}

const has = (needle) => contents.find((c) => c.body.includes(Buffer.from(needle, "utf8")));

if (!has(slug)) {
  fail(`the pushed export does not hold the content database's topic slug "${slug}"`);
}

for (const [name, value] of Object.entries(markers)) {
  const found = has(value);
  if (found) fail(`the export holds the private database's ${name} (in ${found.type} ${found.id})`);
}

const ddl = new RegExp(`CREATE\\s+TABLE[^(]*\\b(${PRIVATE_TABLES.join("|")})\\b`, "i");
for (const c of contents) {
  const m = c.body.toString("latin1").match(ddl);
  if (m) fail(`the export holds the private table ${m[1]} (CREATE TABLE in ${c.type} ${c.id})`);
}

for (const ref of branches) {
  const paths = git(["--git-dir", repo, "ls-tree", "-r", "--name-only", ref])
    .split("\n")
    .filter(Boolean);
  for (const p of paths) {
    for (const segment of p.split("/")) {
      const base = segment.replace(/\..*$/, "");
      if (PRIVATE_TABLES.includes(base) || /^private/i.test(segment)) {
        fail(`the export has a file named after the private database: ${p} (${ref})`);
      }
    }
  }
}

console.log(
  `export pushed ${branches.length} branch(es), ${contents.length} objects, with the content (topic ${slug}) and no value or table of the private database`,
);
