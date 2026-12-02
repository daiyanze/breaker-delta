/**
 * Names what a commit's catalog pictures are made from: two commits with one
 * key have the same pictures. `bun apps/web/scripts/screens-key.ts HEAD`.
 * For `screens.yml`, before `bun install`.
 */
import { inputsOf } from "./sheets.ts";

const ref = process.argv[2] ?? "HEAD";
const run = Bun.spawnSync(["git", "ls-tree", "-r", ref]);
if (!run.success) throw new Error(`git ls-tree -r ${ref}: ${run.stderr.toString()}`);
console.log(new Bun.CryptoHasher("sha256").update(inputsOf(run.stdout.toString())).digest("hex"));
