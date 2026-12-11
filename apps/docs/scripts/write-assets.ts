/**
 * Write the docs' static assets into a folder, replacing what was
 * there: `bun scripts/write-assets.ts <dir>` (wrangler's build command).
 * `<dir>/client` gets the client files (`@bd/ui/build`); `<dir>/fonts` and
 * `<dir>/icons` get copies of the site's, from `apps/web/public`, as the
 * landing page's (ADR 0028).
 */
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { buildClient } from "@bd/ui/build";

const SITE_PUBLIC = resolve(import.meta.dir, "../../web/public");

export async function writeAssets(dir: string): Promise<void> {
  for (const name of ["client", "fonts", "icons"]) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
  for (const file of await buildClient()) {
    const path = join(dir, "client", file.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.body);
  }
  cpSync(join(SITE_PUBLIC, "fonts"), join(dir, "fonts"), { recursive: true });
  cpSync(join(SITE_PUBLIC, "icons"), join(dir, "icons"), { recursive: true });
}

if (import.meta.main) {
  const dir = process.argv[2];
  if (dir === undefined) {
    console.error("usage: bun scripts/write-assets.ts <dir>");
    process.exit(2);
  }
  await writeAssets(resolve(dir));
  console.log(`[docs] wrote assets into ${resolve(dir)}`);
}
