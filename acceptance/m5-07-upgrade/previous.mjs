// Helper for the M5-07 check: the previous version's executable.
//
// No `v*` release of local mode exists yet (the tags on GitHub come from the
// earlier project), so "the previous version" is pinned to a commit: the
// merge of M5-01 (#360), the first version that packages local mode as one
// executable and keeps its data in the user's data folder. Its schema stops
// at 0005_source_facts.sql, so starting the current version on its data has
// real migrations to apply.
//
// The tree comes out of git (`git archive`, no network). Its packages are
// the repository's own installed ones, linked in, not downloaded: every
// dependency of that commit is still in `bun.lock`.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readlinkSync,
  symlinkSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { root } from "../m5-01-package/exe.mjs";

export const PREVIOUS = "ce6b3431";
const ext = process.platform === "win32" ? ".exe" : "";

function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) {
    throw new Error(`${cmd} ${args.join(" ")} failed:\n${r.stdout}\n${r.stderr}`);
  }
  return r.stdout;
}

/** The symlinks of a node_modules folder, down to `@scope/name`. */
function links(dir, depth = 2, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const st = lstatSync(p);
    if (st.isSymbolicLink()) out.push(p);
    else if (st.isDirectory() && depth > 1 && entry !== ".bun") links(p, depth - 1, out);
  }
  return out;
}

/** Builds the previous version's executable under `tmp`; returns its path. */
export function buildPrevious(tmp) {
  const tree = join(tmp, "previous-tree");
  mkdirSync(tree);
  const tar = join(tmp, "previous.tar");
  run("git", ["archive", "--format=tar", "-o", tar, PREVIOUS], root);
  run("tar", ["-xf", tar, "-C", tree], root);

  // node_modules: the store linked whole, every other link copied as it is
  // (relative), for each workspace the previous tree has.
  mkdirSync(join(tree, "node_modules"), { recursive: true });
  symlinkSync(join(root, "node_modules", ".bun"), join(tree, "node_modules", ".bun"));
  const owners = [""];
  for (const area of ["apps", "packages"]) {
    for (const name of readdirSync(join(root, area))) owners.push(join(area, name));
  }
  for (const owner of owners) {
    if (owner && !existsSync(join(tree, owner))) continue;
    for (const link of links(join(root, owner, "node_modules"))) {
      const rel = link.slice(root.length + 1);
      if (rel.startsWith(join("node_modules", ".bun"))) continue;
      mkdirSync(dirname(join(tree, rel)), { recursive: true });
      if (!existsSync(join(tree, rel))) symlinkSync(readlinkSync(link), join(tree, rel));
    }
  }

  run(process.execPath, ["run", "build:local"], tree);
  const exe = join(tmp, `breaker-delta-previous${ext}`);
  copyFileSync(join(tree, "dist", `breaker-delta${ext}`), exe);
  return exe;
}
