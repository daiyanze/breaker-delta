import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Glob } from "bun";

// ADR 0020, section 7 (#273): React is for emails only. The site and the UI
// package are Preact; a `package.json` under `apps/web` or `packages/ui` that
// lists `react` or `react-dom` would let React reach a browser.

const FIELDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];
const REACT = ["react", "react-dom"];

/** Every `package.json` under `apps/web` or `packages/ui` that lists React, with the name. */
export function reactListings(root: string): string[] {
  const found: string[] = [];
  for (const base of ["apps/web", "packages/ui"]) {
    for (const path of new Glob("**/package.json").scanSync({ cwd: join(root, base) })) {
      if (path.includes("node_modules/")) continue;
      const file = join(base, path);
      const manifest = JSON.parse(readFileSync(join(root, file), "utf8")) as Record<
        string,
        Record<string, string> | undefined
      >;
      for (const field of FIELDS) {
        for (const name of REACT) {
          if (manifest[field]?.[name] !== undefined) found.push(`${file}: ${field} lists ${name}`);
        }
      }
    }
  }
  return found;
}

test("no package.json under apps/web or packages/ui lists react or react-dom", () => {
  expect(reactListings(join(import.meta.dir, ".."))).toEqual([]);
});

test("a listing of react or react-dom in any dependency field is reported (L7)", () => {
  const root = mkdtempSync(join(tmpdir(), "bd-react-"));
  const write = (path: string, json: unknown) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), JSON.stringify(json));
  };
  try {
    write("apps/web/package.json", { dependencies: { react: "19.3.1" } });
    write("packages/ui/package.json", { devDependencies: { "react-dom": "19.3.1" } });
    write("packages/ui/sub/package.json", { peerDependencies: { react: "^19" } });
    write("packages/mail/package.json", { dependencies: { react: "19.3.1" } });
    write("packages/ui/node_modules/x/package.json", { dependencies: { react: "19.3.1" } });
    expect(reactListings(root).sort()).toEqual(
      [
        "apps/web/package.json: dependencies lists react",
        "packages/ui/package.json: devDependencies lists react-dom",
        "packages/ui/sub/package.json: peerDependencies lists react",
      ].sort(),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
