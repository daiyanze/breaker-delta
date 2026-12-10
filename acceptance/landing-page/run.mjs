// Helper (not a check): runs one TypeScript check of this folder with Bun,
// from the repository root, and exits with its code.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(here, "../..");

export function run(script) {
  const r = spawnSync("bun", [join(here, script)], { cwd: ROOT, stdio: "inherit" });
  process.exit(r.status ?? 1);
}
