import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  babel,
  RULES,
  relativeViolations,
  selfImports,
  uncovered,
  unpinned,
  violations,
} from "./check-deps.ts";

const root = mkdtempSync(join(tmpdir(), "bd-deps-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function file(path: string, source: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), source);
}

describe("check-deps", () => {
  test("the repository passes", () => {
    const repo = join(import.meta.dir, "..");
    const found = [
      ...violations(repo),
      ...relativeViolations(repo),
      ...uncovered(repo),
      ...selfImports(repo),
      ...unpinned(repo),
      ...babel(repo),
    ];
    expect(found).toEqual([]);
  });

  test("every dependency names a version range (#3)", () => {
    const deps = { a: "latest", b: "*", c: "", d: "^1.2.3", e: "workspace:*" };
    file("apps/y/package.json", JSON.stringify({ devDependencies: deps }));
    const found = unpinned(root).join("\n");
    expect(found).toContain('apps/y/package.json: a is "latest"');
    expect(found).toContain('apps/y/package.json: b is "*"');
    expect(found).toContain('apps/y/package.json: c is ""');
    expect(found).not.toContain(": d is");
    expect(found).not.toContain(": e is");
  });

  test("the root manifest and every dependency field are covered (#3)", () => {
    file("package.json", JSON.stringify({ dependencies: { r: "latest" } }));
    const fields = { peerDependencies: { p: "*" }, optionalDependencies: { o: "latest" } };
    file("packages/z/package.json", JSON.stringify(fields));
    const found = unpinned(root).join("\n");
    expect(found).toContain('package.json: r is "latest"');
    expect(found).toContain('packages/z/package.json: p is "*"');
    expect(found).toContain('packages/z/package.json: o is "latest"');
  });

  test("no Babel-family package in a manifest or in bun.lock (#302)", () => {
    const own = mkdtempSync(join(tmpdir(), "bd-babel-"));
    try {
      const put = (path: string, text: string) => {
        mkdirSync(dirname(join(own, path)), { recursive: true });
        writeFileSync(join(own, path), text);
      };
      put("package.json", JSON.stringify({ devDependencies: { "@babel/parser": "8.1.3" } }));
      put("apps/a/package.json", JSON.stringify({ dependencies: { "babel-plugin-x": "^1.0.0" } }));
      put("packages/b/package.json", JSON.stringify({ optionalDependencies: { babel: "1.0.0" } }));
      put("packages/c/package.json", JSON.stringify({ dependencies: { "not-babel": "1.0.0" } }));
      put(
        "packages/d/package.json",
        JSON.stringify({ dependencies: { p: "npm:@babel/parser@8" } }),
      );
      put(
        "bun.lock",
        [
          "{",
          '  "packages": {',
          '    "@babel/types": ["@babel/types@8.1.3", "", {}, "sha512-x"],',
          '    "not-babel": ["not-babel@1.0.0", "", { "dependencies": { "@babel/core": "^8" } }, "sha512-y"],',
          '    "not-babel/@babel/core": ["@babel/core@8.0.0", "", {}, "sha512-z"],',
          '    "my-parser": ["@babel/parser@8.1.3", "", {}, "sha512-w"],',
          '    "@scope/x": ["@scope/x@1.0.0", "", {}, "sha512-v"],',
          "  }",
          "}",
        ].join("\n"),
      );
      expect(babel(own)).toEqual([
        "package.json: @babel/parser is Babel-family tooling (#302)",
        "packages/b/package.json: babel is Babel-family tooling (#302)",
        "packages/d/package.json: p is Babel-family tooling (#302)",
        "apps/a/package.json: babel-plugin-x is Babel-family tooling (#302)",
        "bun.lock: @babel/types is Babel-family tooling (#302)",
        "bun.lock: @babel/core (as not-babel/@babel/core) is Babel-family tooling (#302)",
        "bun.lock: @babel/parser (as my-parser) is Babel-family tooling (#302)",
      ]);
    } finally {
      rmSync(own, { recursive: true, force: true });
    }
  });

  test("a module and its package entry may not import each other (lesson L1)", () => {
    file("packages/x/src/a.ts", 'import { b } from "./index.ts";');
    file("packages/x/src/deep/c.ts", 'import { b } from "../index.ts";');
    // Extensionless forms resolve the same under bundler resolution.
    const entry = ["./a.ts", "./deep/c.ts", "./d", "./e.ts", "./inline.ts"].map(
      (m) => `export * from "${m}";`,
    );
    file("packages/x/src/index.ts", entry.join("\n"));
    file("packages/x/src/d.ts", 'import { b } from "./index";');
    file("packages/x/src/e.ts", 'import { b } from ".";');
    // Not cycles: a test the entry never imports, and a type-only import.
    file("packages/x/src/a.test.ts", 'import { b } from "./index.ts";');
    file("packages/x/src/types.ts", 'import type { B } from "./index.ts";');
    // Kept as `import {} from` under verbatimModuleSyntax: still a cycle.
    file("packages/x/src/inline.ts", 'import { type B } from "./index.ts";');
    const found = selfImports(root).join("\n");
    expect(found).toContain("x/src/a.ts and its package entry import each other");
    expect(found).toContain("x/src/deep/c.ts and its package entry import each other");
    expect(found).toContain("x/src/d.ts and its package entry import each other");
    expect(found).toContain("x/src/e.ts and its package entry import each other");
    expect(found).toContain("x/src/inline.ts and its package entry import each other");
    expect(found).not.toContain("a.test.ts");
    expect(found).not.toContain("types.ts");
  });

  test("an app core may not import Cloudflare or Bun APIs (ADR 0018)", () => {
    file("apps/pipeline/src/core/a.ts", 'import { WorkflowEntrypoint } from "cloudflare:workers";');
    file("apps/pipeline/src/core/b.ts", 'import { Database } from "bun:sqlite";');
    file("apps/web/src/core/c.ts", 'export { env } from "cloudflare:workers";');
    file("apps/pipeline/src/core/ok.ts", 'import type { Database } from "@bd/ports";');
    const found = violations(root, RULES);
    expect(found).toHaveLength(3);
    expect(found.join("\n")).toContain('core/a.ts imports "cloudflare:workers"');
    expect(found.join("\n")).toContain('core/b.ts imports "bun:sqlite"');
    expect(found.join("\n")).toContain('core/c.ts imports "cloudflare:workers"');
  });

  test("in apps/web/src only the local adapter may import bun: and node: (#327)", () => {
    file("apps/web/src/local/fs.test.ts", 'import { mkdtempSync } from "node:fs";');
    file("apps/web/src/stray.ts", 'import { readFileSync } from "node:fs";');
    file("apps/web/src/other/db.ts", 'import { Database } from "bun:sqlite";');
    const found = violations(root, RULES).join("\n");
    expect(found).not.toContain("local/fs.test.ts");
    expect(found).toContain('apps/web/src/stray.ts imports "node:fs"');
    expect(found).toContain('apps/web/src/other/db.ts imports "bun:sqlite"');
  });

  test("the local adapter may not import Cloudflare, and the Cloudflare adapter not Bun", () => {
    file("apps/pipeline/src/local/d.ts", 'import { env } from "cloudflare:workers";');
    file("apps/pipeline/src/cloudflare/e.ts", 'import { Database } from "bun:sqlite";');
    const found = violations(root, RULES).join("\n");
    expect(found).toContain('local/d.ts imports "cloudflare:workers"');
    expect(found).toContain('cloudflare/e.ts imports "bun:sqlite"');
  });

  test("the share cards reach no database, model, runtime or other core code, and only they name their engine (#129)", () => {
    const cards = "apps/pipeline/src/cards";
    file("apps/pipeline/src/core/runs.ts", "export const q = 1;");
    file(`${cards}/ok.ts`, 'import satori from "satori/standalone";');
    file(`${cards}/ok2.ts`, 'import { colorOf } from "@bd/ui/tokens";');
    const planted: [string, string][] = [
      ["a", "@bd/db"],
      ["b", "@bd/judge"],
      ["c", "drizzle-orm"],
      ["d", "bun:sqlite"],
      ["e", "cloudflare:workers"],
      ["f", "@bd/ui/patterns"],
      ["g", "satori"],
      ["h", "node:fs"],
    ];
    for (const [name, spec] of planted) file(`${cards}/${name}.ts`, `import "${spec}";`);
    const engine = ["satori/standalone", "@resvg/resvg-wasm", "uqr"];
    for (const [i, spec] of engine.entries()) {
      file(`apps/pipeline/src/core/engine${i}.ts`, `import "${spec}";`);
      file(`apps/web/src/core/engine${i}.ts`, `import "${spec}";`);
    }
    file(`${cards}/up.ts`, 'import { q } from "../core/runs.ts";');
    file("apps/pipeline/src/core/down.ts", 'import { x } from "../cards/ok.ts";');
    const found = [...violations(root, RULES), ...relativeViolations(root, RULES)].join("\n");
    for (const [name, spec] of planted) {
      expect(found).toContain(`cards/${name}.ts imports "${spec}"`);
    }
    for (const [i, spec] of engine.entries()) {
      expect(found).toContain(`pipeline/src/core/engine${i}.ts imports "${spec}"`);
      expect(found).toContain(`web/src/core/engine${i}.ts imports "${spec}"`);
    }
    expect(found).toContain('cards/up.ts imports "../core/runs.ts"');
    expect(found).toContain('core/down.ts imports "../cards/ok.ts"');
    expect(found).not.toContain("ok.ts imports");
    expect(found).not.toContain("ok2.ts imports");
  });

  test("cores may use drizzle's proxy driver but not a native one", () => {
    file("apps/pipeline/src/core/g.ts", 'import { drizzle } from "drizzle-orm/d1";');
    file("packages/db/src/h.ts", 'import { drizzle } from "drizzle-orm/bun-sqlite";');
    file("packages/db/src/ok.ts", 'import { drizzle } from "drizzle-orm/sqlite-proxy";');
    const found = violations(root, RULES).join("\n");
    expect(found).toContain('core/g.ts imports "drizzle-orm/d1"');
    expect(found).toContain('db/src/h.ts imports "drizzle-orm/bun-sqlite"');
    expect(found).not.toContain("db/src/ok.ts");
  });

  test("local mode may not reach for wrangler or Cloudflare (ADR 0018)", () => {
    file("apps/local/start.ts", 'import { unstable_dev } from "wrangler";');
    file("apps/web/src/local/s.ts", 'import { env } from "cloudflare:workers";');
    // A rule can name a single file: select.ts is shared by both adapters.
    file("apps/web/src/select.ts", 'import { connect } from "cloudflare:sockets";');
    const found = violations(root, RULES).join("\n");
    expect(found).toContain('apps/local/start.ts imports "wrangler"');
    expect(found).toContain('web/src/local/s.ts imports "cloudflare:workers"');
    expect(found).toContain('web/src/select.ts imports "cloudflare:sockets"');
  });

  test("the query layer reads the content database only, and pages may not reach it (#57, ADR 0024)", () => {
    file("packages/queries/src/a.ts", 'import { x } from "@bd/private-db";');
    file("packages/queries/src/b.ts", 'import { x } from "@bd/judge";');
    file("packages/queries/src/c.ts", 'import { drizzle } from "drizzle-orm/d1";');
    file("packages/queries/src/d.ts", 'import { x } from "@bd/fixtures";');
    file("packages/queries/src/ok.ts", 'import { drizzleOver } from "@bd/db";');
    file("apps/web/src/core/page.ts", 'import { drizzleOver } from "@bd/db";');
    file("apps/web/src/core/sql.ts", 'import { sql } from "drizzle-orm";');
    const found = violations(root, RULES).join("\n");
    expect(found).toContain('queries/src/a.ts imports "@bd/private-db"');
    expect(found).toContain('queries/src/b.ts imports "@bd/judge"');
    expect(found).toContain('queries/src/c.ts imports "drizzle-orm/d1"');
    expect(found).toContain('queries/src/d.ts imports "@bd/fixtures"');
    expect(found).not.toContain("queries/src/ok.ts");
    expect(found).toContain('core/page.ts imports "@bd/db"');
    expect(found).toContain('core/sql.ts imports "drizzle-orm"');
    file(
      "apps/web/src/core/direct.ts",
      'import { drizzleOver } from "../../../../packages/queries/src/ok.ts";',
    );
    expect(relativeViolations(root, RULES).join("\n")).toContain("core/direct.ts imports");
  });

  test("the landing page reads no database and no other app (ADR 0026, #479)", () => {
    file("apps/landing/src/core/db.ts", 'import { drizzleOver } from "@bd/db";');
    file("apps/landing/src/core/q.ts", 'import { x } from "@bd/queries";');
    file("apps/landing/src/core/j.ts", 'import { x } from "@bd/judge";');
    file("apps/landing/src/local/m.ts", 'import { x } from "@bd/mail";');
    file("apps/landing/src/cloudflare/w.ts", 'import { x } from "@bd/web/local";');
    file("apps/landing/src/core/ok.tsx", 'import { Document } from "@bd/ui/runtime";');
    const found = violations(root, RULES).join("\n");
    expect(found).toContain('landing/src/core/db.ts imports "@bd/db"');
    expect(found).toContain('landing/src/core/q.ts imports "@bd/queries"');
    expect(found).toContain('landing/src/core/j.ts imports "@bd/judge"');
    expect(found).toContain('landing/src/local/m.ts imports "@bd/mail"');
    expect(found).toContain('landing/src/cloudflare/w.ts imports "@bd/web/local"');
    expect(found).not.toContain("landing/src/core/ok.tsx");
    file("apps/landing/src/core/site.ts", 'import { x } from "../../../web/src/core/site.ts";');
    expect(relativeViolations(root, RULES).join("\n")).toContain(
      "landing/src/core/site.ts imports",
    );
  });

  test("content-database code may not reference the private database (#18)", () => {
    const named = 'import { subscribers } from "@bd/private-db";';
    file("packages/db/src/p.ts", named);
    file("apps/pipeline/src/core/p.ts", named);
    file("apps/pipeline/src/cloudflare/p.ts", named);
    file("apps/pipeline/src/local/p.ts", named);
    file("apps/web/src/p.ts", `export type { Subscriber } from "@bd/private-db";`);
    file("packages/private-db/src/q.ts", 'import { echoes } from "@bd/db";');
    const found = violations(root, RULES).join("\n");
    for (const area of ["db/src", "core", "cloudflare", "local", "web/src"]) {
      expect(found).toContain(`${area}/p.ts imports "@bd/private-db"`);
    }
    expect(found).toContain('private-db/src/q.ts imports "@bd/db"');
  });

  test("only the pipeline core's subscription flow may name the private tables (#81)", () => {
    const named = 'import { subscribers } from "@bd/private-db";';
    file("apps/pipeline/src/core/subscribe/flow.ts", named);
    file("apps/pipeline/src/core/subscribe-like.ts", named);
    const found = violations(root, RULES).join("\n");
    expect(found).not.toContain("core/subscribe/flow.ts");
    expect(found).toContain('core/subscribe-like.ts imports "@bd/private-db"');
  });

  test("ports have no imports at all", () => {
    file("packages/ports/src/f.ts", 'import { z } from "zod";');
    expect(violations(root, RULES).join("\n")).toContain('ports/src/f.ts imports "zod"');
  });

  describe("relative imports (#209)", () => {
    const rel = () => relativeViolations(root, RULES).join("\n");

    test("a relative import into another package fails and names the fix", () => {
      file("packages/judge/src/index.ts", "export const judge = 1;");
      file("apps/web/src/leak.ts", 'import { judge } from "../../../packages/judge/src/index.ts";');
      file("apps/web/src/leak-dir.ts", 'import { judge } from "../../../packages/judge/src";');
      const found = rel();
      expect(found).toContain(
        'apps/web/src/leak.ts imports "../../../packages/judge/src/index.ts"',
      );
      expect(found).toContain('apps/web/src/leak-dir.ts imports "../../../packages/judge/src"');
      expect(found).toContain("import it by its package name");
    });

    test("content-database code may not reach the private schema by path (#18)", () => {
      file("packages/private-db/src/schema.ts", "export const subscribers = 1;");
      file(
        "packages/db/src/leak.ts",
        'import { subscribers } from "../../private-db/src/schema.ts";',
      );
      file(
        "apps/pipeline/src/core/leak.ts",
        'import { subscribers } from "../../../../packages/private-db/src/schema.ts";',
      );
      const found = rel();
      expect(found).toContain('packages/db/src/leak.ts imports "../../private-db/src/schema.ts"');
      expect(found).toContain("apps/pipeline/src/core/leak.ts imports");
    });

    test("an app core may not reach an adapter by relative path", () => {
      file("apps/web/src/local/x.ts", "export const x = 1;");
      file("apps/pipeline/src/local/x.ts", "export const x = 1;");
      file("apps/web/src/core/bad.ts", 'import { x } from "../local/x.ts";');
      file("apps/pipeline/src/core/bad.ts", 'export { x } from "../local/x";');
      file("apps/pipeline/src/core/lazy.ts", 'const m = await import("../local/x.ts");');
      const found = rel();
      expect(found).toContain(
        'apps/web/src/core/bad.ts imports "../local/x.ts", which is in apps/web/src/local',
      );
      expect(found).toContain('apps/pipeline/src/core/bad.ts imports "../local/x"');
      expect(found).toContain('apps/pipeline/src/core/lazy.ts imports "../local/x.ts"');
    });

    test("the listed edges, files in the same area, type-only imports and data files pass", () => {
      file(
        "apps/pipeline/src/core/app2.ts",
        'import { p } from "../sources/p.ts";\nimport { q } from "./q.ts";',
      );
      file("apps/pipeline/src/sources/p.ts", "export const p = 1;");
      file("apps/pipeline/src/core/q.ts", "export const q = 1;");
      file("apps/pipeline/src/local/srv.ts", 'import { q } from "../core/q.ts";');
      file(
        "apps/web/src/core/t.ts",
        'import type { X } from "../local/x.ts";\nexport type { Y } from "../local/x.ts";',
      );
      // A data file in its own package, and one the rule lists from another (#269).
      file(
        "apps/pipeline/src/local/data.ts",
        'import f from "../sources/fixtures/x.json" with { type: "text" };',
      );
      file(
        "apps/pipeline/src/local/sql.ts",
        'import m from "../../../../packages/db/migrations/0000_init.sql" with { type: "text" };',
      );
      file(
        "packages/ui/src/tokens/json.ts",
        'import t from "../../../../design/system/tokens.json" with { type: "json" };',
      );
      const found = rel();
      const ok = ["app2.ts", "core/q.ts", "srv.ts", "core/t.ts", "data.ts", "sql.ts", "json.ts"];
      for (const name of ok) expect(found).not.toContain(name);
    });

    test("a data file outside the areas a rule reaches passes only when the rule lists it (#269)", () => {
      file(
        "apps/web/src/core/tokens-json.ts",
        'import tokens from "../../../../design/system/tokens.json" with { type: "json" };',
      );
      file(
        "apps/pipeline/src/core/sql.ts",
        'import m from "../../../../packages/db/migrations/0000_init.sql" with { type: "text" };',
      );
      const found = rel();
      expect(found).toContain(
        'apps/web/src/core/tokens-json.ts imports "../../../../design/system/tokens.json", ' +
          "a data file outside the areas apps/web/src/core reaches that it does not list",
      );
      expect(found).toContain("apps/pipeline/src/core/sql.ts imports");
      expect(found).toContain("list it in the rule's data");
    });

    test("an edge is one way: sources may not reach the core", () => {
      file("apps/pipeline/src/sources/back.ts", 'import { q } from "../core/q.ts";');
      expect(rel()).toContain(
        'apps/pipeline/src/sources/back.ts imports "../core/q.ts", which is in apps/pipeline/src/core',
      );
    });

    test("a code file with a dotted name is code, not data (#211 review)", () => {
      file("packages/judge/src/client.http.ts", "export const c = 1;");
      file("apps/pipeline/src/local/server.bun.ts", "export const s = 1;");
      file(
        "apps/web/src/core/dot.ts",
        'import { c } from "../../../../packages/judge/src/client.http";',
      );
      file("apps/pipeline/src/core/dot.ts", 'import { s } from "../local/server.bun";');
      const found = rel();
      expect(found).toContain(
        'apps/web/src/core/dot.ts imports "../../../../packages/judge/src/client.http"',
      );
      expect(found).toContain('apps/pipeline/src/core/dot.ts imports "../local/server.bun"');
    });

    test("require, a plain template import(), `import type from` and a symlink are seen", () => {
      file("apps/web/src/local/zz.ts", "export default 1;");
      file("apps/web/src/core/req.ts", 'const z = require("../local/zz.ts");');
      file("apps/web/src/core/tpl.ts", "const z = await import(`../local/zz.ts`);");
      file("apps/web/src/core/named.ts", 'import type from "../local/zz.ts";');
      mkdirSync(join(root, "apps/web/src/core/link"), { recursive: true });
      symlinkSync(join(root, "apps/web/src/local"), join(root, "apps/web/src/core/link/to-local"));
      file("apps/web/src/core/via.ts", 'import z from "./link/to-local/zz.ts";');
      const found = rel();
      for (const name of ["req.ts", "tpl.ts", "named.ts", "via.ts"]) {
        expect(found).toContain(`apps/web/src/core/${name} imports`);
      }
    });

    test("call options, template require, .js and .tsx resolution (#211 round 2)", () => {
      file("packages/judge/src/z.ts", "export const z = 1;");
      file("apps/pipeline/src/local/srv.bun.tsx", "export const s = 1;");
      file("apps/pipeline/src/local/zz.ts", "export const z = 1;");
      const judge = "../../../../packages/judge/src/z.ts";
      file("apps/web/src/core/e2.ts", `await import("${judge}", { with: {} });`);
      file("apps/web/src/local/d2.ts", `const z = require(\`${judge}\`);`);
      symlinkSync(join(root, "packages/judge/src/z.ts"), join(root, "apps/web/src/core/j.ts"));
      file("apps/web/src/core/a2.ts", 'import z from "./j.js";');
      file("apps/pipeline/src/core/js.ts", 'import { z } from "../local/zz.js";');
      file("apps/pipeline/src/core/b.ts", 'import { s } from "../local/srv.bun";');
      const found = rel();
      expect(found).toContain(`apps/web/src/core/e2.ts imports "${judge}"`);
      expect(found).toContain(`apps/web/src/local/d2.ts imports "${judge}"`);
      expect(found).toContain('apps/web/src/core/a2.ts imports "./j.js", code in packages/judge');
      expect(found).toContain('apps/pipeline/src/core/js.ts imports "../local/zz.js"');
      expect(found).toContain('apps/pipeline/src/core/b.ts imports "../local/srv.bun"');
    });

    test("a name ending in require is not an import; spacing after type does not matter", () => {
      file("apps/web/src/core/g2.ts", 'loader.require("anything");\nprerequire("abc");');
      file("apps/web/src/core/sp.ts", 'import type  from "../local/zz.ts";');
      const all = [...violations(root, RULES), ...relativeViolations(root, RULES)].join("\n");
      expect(all).not.toContain("core/g2.ts");
      expect(all).toContain('apps/web/src/core/sp.ts imports "../local/zz.ts"');
    });

    test("inline type imports, import.meta.require and .ts generics (#211 round 3)", () => {
      file("packages/judge/src/zj.ts", "export type J = 1;");
      file("apps/pipeline/src/local/zt.ts", "export type X = 1;");
      // verbatimModuleSyntax keeps these as `import {} from`, so the target is bundled.
      file("apps/pipeline/src/core/inline.ts", 'import { type X } from "../local/zt.ts";');
      const judge = "../../../../packages/judge/src/zj.ts";
      file("apps/web/src/core/reexp.ts", `export { type J } from "${judge}";`);
      file("apps/web/src/local/meta.ts", `const j = import.meta.require("${judge}");`);
      file("apps/web/src/local/metapkg.ts", 'const w = import.meta.require("wrangler");');
      // Valid TypeScript that a tsx parser rejects.
      file("apps/web/src/core/generic.ts", "export const first = <T>(xs: T[]): T => xs[0];");
      const found = rel();
      expect(found).toContain('apps/pipeline/src/core/inline.ts imports "../local/zt.ts"');
      expect(found).toContain("apps/web/src/core/reexp.ts imports");
      expect(found).toContain("apps/web/src/local/meta.ts imports");
      const pkg = violations(root, RULES).join("\n");
      expect(pkg).toContain('web/src/local/metapkg.ts imports "wrangler"');
      expect(found).not.toContain("generic.ts");
    });

    test("a file the parser cannot read is reported, not a crash", () => {
      file("apps/web/src/core/broken.ts", "export const = ;");
      expect(rel()).toContain("apps/web/src/core/broken.ts could not be parsed");
    });

    test("a #! line parses, and a template import.meta.require is read (#215 decision)", () => {
      file("apps/pipeline/src/local/zt.ts", "export const n = 1;");
      file("apps/web/src/local/hashbang.ts", '#!/usr/bin/env bun\nimport { s } from "../select";');
      file("apps/pipeline/src/core/tplmeta.ts", "const l = import.meta.require(`../local/zt.ts`);");
      file("apps/web/src/local/tplpkg.ts", "const w = import.meta.require(`wrangler`);");
      // Imports after the #! line are still read (#218 review).
      file(
        "apps/pipeline/src/core/hashbang.ts",
        '#!/usr/bin/env bun\nimport { n } from "../local/zt.ts";',
      );
      // A $ without { is part of the path (#218 review).
      file("apps/pipeline/src/core/dollar.ts", "const d = import.meta.require(`../local/z$t.ts`);");
      const found = rel();
      expect(found).not.toContain("web/src/local/hashbang.ts");
      expect(found).toContain('apps/pipeline/src/core/hashbang.ts imports "../local/zt.ts"');
      expect(found).toContain('apps/pipeline/src/core/dollar.ts imports "../local/z$t.ts"');
      expect(found).toContain('apps/pipeline/src/core/tplmeta.ts imports "../local/zt.ts"');
      const pkg = violations(root, RULES).join("\n");
      expect(pkg).toContain('web/src/local/tplpkg.ts imports "wrangler"');
    });

    test("a file under a single-file rule is its own area", () => {
      file("apps/web/src/core/sel.ts", 'import { s } from "../select.ts";');
      file("apps/web/src/local/sel.ts", 'import { s } from "../select.ts";');
      const found = rel();
      expect(found).toContain(
        'apps/web/src/core/sel.ts imports "../select.ts", which is in apps/web/src/select.ts',
      );
      expect(found).not.toContain("web/src/local/sel.ts");
    });
  });

  // #269, ADR 0020 section 3: one planted violation per rule.
  describe("@bd/ui layers", () => {
    const all = () => [...violations(root, RULES), ...relativeViolations(root, RULES)].join("\n");

    test("no layer or area imports an app, by name or by relative path", () => {
      file("apps/web/src/core/site-x.ts", "export const s = 1;");
      file("packages/ui/src/tokens/app.ts", 'import { s } from "@bd/web/local";');
      file("packages/ui/src/patterns/app.ts", 'import { s } from "@bd/pipeline";');
      file(
        "packages/ui/src/primitives/app-path.ts",
        'import { s } from "../../../../apps/web/src/core/site-x.ts";',
      );
      const found = all();
      expect(found).toContain('ui/src/tokens/app.ts imports "@bd/web/local"');
      expect(found).toContain('ui/src/patterns/app.ts imports "@bd/pipeline"');
      expect(found).toContain(
        'packages/ui/src/primitives/app-path.ts imports "../../../../apps/web/src/core/site-x.ts", code in apps/web',
      );
    });

    test("no layer imports another package, except contract types in patterns", () => {
      file("packages/ui/src/tokens/pkg.ts", 'import { z } from "zod";');
      file("packages/ui/src/primitives/pkg.ts", 'import type { RankRow } from "@bd/contracts";');
      file("packages/ui/src/runtime/pkg.ts", 'import { core } from "@bd/core";');
      file("packages/ui/src/patterns/ok.ts", 'import type { RankRow } from "@bd/contracts";');
      file("packages/ui/src/primitives/compat.ts", 'import { forwardRef } from "preact/compat";');
      const found = all();
      expect(found).toContain('ui/src/tokens/pkg.ts imports "zod"');
      expect(found).toContain('ui/src/primitives/pkg.ts imports "@bd/contracts"');
      expect(found).toContain('ui/src/runtime/pkg.ts imports "@bd/core"');
      expect(found).toContain('ui/src/primitives/compat.ts imports "preact/compat"');
      expect(found).not.toContain("patterns/ok.ts");
    });

    test("tokens import tokens.json and no other JSON file", () => {
      file(
        "packages/ui/src/tokens/other.ts",
        'import d from "../../../../design/system/design-system.json" with { type: "json" };',
      );
      file(
        "packages/ui/src/runtime/json.ts",
        'import t from "../../../../design/system/tokens.json" with { type: "json" };',
      );
      const found = all();
      expect(found).toContain(
        'packages/ui/src/tokens/other.ts imports "../../../../design/system/design-system.json", ' +
          "a data file outside the areas packages/ui/src/tokens reaches that it does not list",
      );
      expect(found).toContain("packages/ui/src/runtime/json.ts imports");
    });

    test("data inside @bd/ui is checked by layer too (#275 review)", () => {
      file("packages/ui/src/tokens/extra.json", "{}");
      file("packages/ui/package.json", "{}");
      file("packages/ui/src/patterns/Band/Band.css", ".Band{}");
      file("packages/ui/src/primitives/Button/Button.css", ".Button{}");
      file(
        "packages/ui/src/tokens/planted.ts",
        [
          'import a from "./extra.json" with { type: "json" };',
          'import b from "../../package.json" with { type: "json" };',
          'import c from "../patterns/Band/Band.css" with { type: "text" };',
        ].join("\n"),
      );
      file(
        "packages/ui/src/primitives/css.ts",
        'import c from "../patterns/Band/Band.css" with { type: "text" };',
      );
      // Its own area's data, and the components' .css in styles, pass.
      file(
        "packages/ui/src/patterns/own.ts",
        'import c from "./Band/Band.css" with { type: "text" };',
      );
      file(
        "packages/ui/src/styles/ui.ts",
        'import a from "../primitives/Button/Button.css" with { type: "text" };\n' +
          'import b from "../patterns/Band/Band.css" with { type: "text" };',
      );
      const found = all();
      expect(found).toContain('packages/ui/src/tokens/planted.ts imports "./extra.json"');
      expect(found).toContain('packages/ui/src/tokens/planted.ts imports "../../package.json"');
      expect(found).toContain(
        'packages/ui/src/tokens/planted.ts imports "../patterns/Band/Band.css", a data file',
      );
      expect(found).toContain(
        'packages/ui/src/primitives/css.ts imports "../patterns/Band/Band.css"',
      );
      expect(found).not.toContain("patterns/own.ts");
      expect(found).not.toContain("styles/ui.ts");
    });

    test("styles, catalog and build keep to their rules (L7)", () => {
      file("packages/ui/src/patterns/band2.ts", "export const b = 1;");
      file("packages/ui/src/styles/code.ts", 'import { b } from "../patterns/band2.ts";');
      file("packages/ui/src/styles/bun.ts", 'import { file } from "bun";');
      file("packages/ui/src/catalog/pkg.ts", 'import { z } from "zod";');
      file("packages/ui/src/catalog/build.ts", 'import { x } from "../build/x.ts";');
      file("packages/ui/src/build/x.ts", "export const x = 1;");
      file("packages/ui/src/build/app.ts", 'import { s } from "@bd/web/local";');
      file(
        "packages/ui/src/build/ok.ts",
        'import { b } from "../patterns/band2.ts";\nimport "bun";',
      );
      const found = all();
      expect(found).toContain(
        'packages/ui/src/styles/code.ts imports "../patterns/band2.ts", which is in packages/ui/src/patterns',
      );
      expect(found).toContain('ui/src/styles/bun.ts imports "bun"');
      expect(found).toContain('ui/src/catalog/pkg.ts imports "zod"');
      expect(found).toContain(
        'packages/ui/src/catalog/build.ts imports "../build/x.ts", which is in packages/ui/src/build',
      );
      expect(found).toContain('ui/src/build/app.ts imports "@bd/web/local"');
      expect(found).not.toContain("build/ok.ts");
    });

    test("a layer imports only the layers before it", () => {
      file("packages/ui/src/runtime/document.ts", "export const d = 1;");
      file("packages/ui/src/patterns/band.ts", "export const b = 1;");
      file("packages/ui/src/tokens/up.ts", 'import { d } from "../runtime/document.ts";');
      file("packages/ui/src/primitives/up.ts", 'import { b } from "../patterns/band.ts";');
      file("packages/ui/src/patterns/down.ts", 'import { d } from "../runtime/document.ts";');
      const found = all();
      expect(found).toContain(
        'packages/ui/src/tokens/up.ts imports "../runtime/document.ts", which is in packages/ui/src/runtime',
      );
      expect(found).toContain(
        'packages/ui/src/primitives/up.ts imports "../patterns/band.ts", which is in packages/ui/src/patterns',
      );
      expect(found).not.toContain("patterns/down.ts");
    });

    test("a file directly under packages/ui/src is under no rule", () => {
      file("packages/ui/src/index.ts", "export {};");
      expect(uncovered(root, RULES).join("\n")).toContain(
        "packages/ui/src/index.ts is under no check-deps rule",
      );
    });

    test("site pages may use tokens, runtime, patterns and preact, not the renderer itself (#271)", () => {
      file("apps/web/src/core/ui-ok.ts", 'import { colorOf } from "@bd/ui/tokens";');
      file(
        "apps/web/src/core/pages/ok.tsx",
        [
          'import { Band } from "@bd/ui/patterns";',
          'import { Document } from "@bd/ui/runtime";',
          'import type { VNode } from "preact";',
          'import { jsx } from "preact/jsx-runtime";',
        ].join("\n"),
      );
      file("apps/web/src/core/ui-build.ts", 'import { buildClient } from "@bd/ui/build";');
      file("apps/web/src/core/ui-styles.ts", 'import { uiCss } from "@bd/ui/styles";');
      file("apps/web/src/core/render.ts", 'import { render } from "preact-render-to-string";');
      file("apps/web/src/core/compat.ts", 'import { useState } from "preact/compat";');
      file("apps/web/src/local/render.ts", 'import { render } from "preact-render-to-string";');
      const found = all();
      expect(found).not.toContain("core/ui-ok.ts");
      expect(found).not.toContain("pages/ok.tsx");
      expect(found).toContain('web/src/core/ui-build.ts imports "@bd/ui/build"');
      expect(found).toContain('web/src/core/ui-styles.ts imports "@bd/ui/styles"');
      expect(found).toContain('web/src/core/render.ts imports "preact-render-to-string"');
      expect(found).toContain('web/src/core/compat.ts imports "preact/compat"');
      expect(found).toContain('web/src/local/render.ts imports "preact-render-to-string"');
    });

    test("only the local site adapter imports the catalog; the Worker never does (#258, L7)", () => {
      const catalog = 'import { CATALOG } from "@bd/ui/catalog";';
      file("apps/web/src/local/catalog-ok.tsx", catalog);
      file("apps/web/src/cloudflare/catalog.ts", catalog);
      file("apps/web/src/cloudflare/build.ts", 'import { buildClient } from "@bd/ui/build";');
      file("apps/web/src/core/catalog.ts", catalog);
      file(
        "apps/web/src/cloudflare/local.ts",
        'import { serveCatalog } from "../local/catalog.tsx";',
      );
      const found = all();
      expect(found).not.toContain("apps/web/src/local/catalog-ok.tsx");
      expect(found).toContain('web/src/cloudflare/catalog.ts imports "@bd/ui/catalog"');
      expect(found).toContain('web/src/cloudflare/build.ts imports "@bd/ui/build"');
      expect(found).toContain('web/src/core/catalog.ts imports "@bd/ui/catalog"');
      expect(found).toContain(
        'apps/web/src/cloudflare/local.ts imports "../local/catalog.tsx", which is in apps/web/src/local',
      );
    });

    test("only the pipeline imports @bd/mail; the mail package imports React, React Email and tokens only (#273, L7)", () => {
      const mail = 'import { renderConfirm } from "@bd/mail";';
      file("apps/pipeline/src/core/mail-ok.ts", mail);
      file("apps/pipeline/src/cloudflare/mail-ok.ts", mail);
      for (const area of ["core", "local", "cloudflare", "queries"]) {
        file(`apps/web/src/${area}/mail.ts`, mail);
      }
      file("apps/local/mail.ts", mail);
      file("packages/ui/src/patterns/Mail/Mail.tsx", mail);
      file("packages/mail/src/ok.tsx", 'import { render } from "@react-email/render";');
      file("packages/mail/src/tokens.ts", 'import { colorOf } from "@bd/ui/tokens";');
      file("packages/mail/src/preact.tsx", 'import { h } from "preact";');
      file("packages/mail/src/patterns.tsx", 'import { Band } from "@bd/ui/patterns";');
      const found = all();
      expect(found).not.toContain("apps/pipeline/src/core/mail-ok.ts");
      expect(found).not.toContain("apps/pipeline/src/cloudflare/mail-ok.ts");
      expect(found).not.toContain("packages/mail/src/ok.tsx");
      expect(found).not.toContain("packages/mail/src/tokens.ts");
      for (const area of ["core", "local", "cloudflare", "queries"]) {
        expect(found).toContain(`apps/web/src/${area}/mail.ts imports "@bd/mail"`);
      }
      expect(found).toContain('apps/local/mail.ts imports "@bd/mail"');
      expect(found).toContain('packages/ui/src/patterns/Mail/Mail.tsx imports "@bd/mail"');
      expect(found).toContain('packages/mail/src/preact.tsx imports "preact"');
      expect(found).toContain('packages/mail/src/patterns.tsx imports "@bd/ui/patterns"');
    });
  });

  // #321, ADR 0021 section 6: each runtime's adapter is for that runtime only.
  describe("database adapters", () => {
    const bun = 'import { sqliteDatabase } from "@bd/db/bun";';
    const d1 = 'import { d1Database } from "@bd/db/d1";';

    test("an adapter is refused in the other runtime's code, the cores and the queries", () => {
      const planted: string[] = [];
      const plant = (path: string, spec: string) => {
        file(path, `import { x } from "${spec}";`);
        planted.push(`${path} imports "${spec}"`);
      };
      for (const app of ["web", "pipeline"]) {
        plant(`apps/${app}/src/local/adapter-d1.ts`, "@bd/db/d1");
        plant(`apps/${app}/src/cloudflare/adapter-bun.ts`, "@bd/db/bun");
        plant(`apps/${app}/src/core/adapter-bun.ts`, "@bd/db/bun");
        plant(`apps/${app}/src/core/adapter-d1.ts`, "@bd/db/d1");
      }
      plant("packages/queries/src/adapter-bun.ts", "@bd/db/bun");
      plant("packages/queries/src/adapter-d1.ts", "@bd/db/d1");
      plant("packages/db/src/d1/sqlite.ts", "bun:sqlite");
      plant("packages/db/src/d1/fs.ts", "node:fs");
      plant("packages/db/src/bun/drizzle.ts", "drizzle-orm");
      // select.ts is shared by both site adapters, so it takes neither.
      file("apps/web/src/select.ts", `${bun}\n${d1}`);
      planted.push('apps/web/src/select.ts imports "@bd/db/bun"');
      planted.push('apps/web/src/select.ts imports "@bd/db/d1"');
      const heads = violations(root, RULES).map((line) => line.replace(/ \(.*$/, ""));
      expect(planted.filter((head) => !heads.includes(head))).toEqual([]);
    });

    test("an adapter passes in its own runtime's code", () => {
      const ok = {
        "packages/db/src/bun/fs.ts": 'import { statSync } from "node:fs";',
        "packages/db/src/bun/sqlite.ts": 'import { Database } from "bun:sqlite";',
        "apps/web/src/local/adapter-bun.ts": bun,
        "apps/pipeline/src/local/adapter-bun.ts": bun,
        "apps/web/src/cloudflare/adapter-d1.ts": d1,
        "apps/pipeline/src/cloudflare/adapter-d1.ts": d1,
      };
      for (const [path, source] of Object.entries(ok)) file(path, source);
      const found = violations(root, RULES);
      const reported = Object.keys(ok).filter((p) =>
        found.some((line) => line.startsWith(`${p} `)),
      );
      expect(reported).toEqual([]);
    });

    test("the areas of @bd/db do not import each other by relative path", () => {
      file("packages/db/src/bun/a.ts", "export const a = 1;");
      file("packages/db/src/d1/a.ts", 'import { a } from "../bun/a.ts";');
      file("packages/db/src/up.ts", 'import { a } from "./bun/a.ts";');
      const found = relativeViolations(root, RULES).join("\n");
      expect(found).toContain(
        'packages/db/src/d1/a.ts imports "../bun/a.ts", which is in packages/db/src/bun',
      );
      expect(found).toContain(
        'packages/db/src/up.ts imports "./bun/a.ts", which is in packages/db/src/bun',
      );
    });
  });

  describe("every source file is under a rule (#210)", () => {
    test("a source file no rule covers fails and names the fix", () => {
      file("apps/pipeline/src/util.ts", "export const u = 1;");
      file("apps/pipeline/src/core/covered.ts", "export const c = 1;");
      const found = uncovered(root, RULES).join("\n");
      expect(found).toContain("apps/pipeline/src/util.ts is under no check-deps rule");
      expect(found).toContain("add a rule for it or move it under one");
      expect(found).not.toContain("core/covered.ts");
    });

    test(".mts and .cts files are checked too (#214 review)", () => {
      file("apps/pipeline/src/util.mts", "export const u = 1;");
      file("apps/web/src/local/y.mts", 'export { judge } from "@bd/judge";');
      file("apps/web/src/core/z.cts", 'export * from "../local/x.ts";');
      file("apps/pipeline/src/util2.cts", "export const u = 2;");
      // A ruled .ts importing through a .mts (#214 review).
      file("apps/web/src/core/via-mts.ts", 'export * from "./w.mts";');
      file("apps/web/src/core/w.mts", 'export * from "../local/x.ts";');
      const missing = uncovered(root, RULES).join("\n");
      expect(missing).toContain("apps/pipeline/src/util.mts is under no");
      expect(missing).toContain("apps/pipeline/src/util2.cts is under no");
      expect(relativeViolations(root, RULES).join("\n")).toContain(
        'apps/web/src/core/w.mts imports "../local/x.ts"',
      );
      expect(violations(root, RULES).join("\n")).toContain(
        'apps/web/src/local/y.mts imports "@bd/judge"',
      );
      expect(relativeViolations(root, RULES).join("\n")).toContain(
        'apps/web/src/core/z.cts imports "../local/x.ts"',
      );
    });

    test("a package with no src folder is not an error", () => {
      file("apps/nosrc/start.ts", "export {};");
      expect(uncovered(root, RULES).join("\n")).not.toContain("apps/nosrc");
    });

    test("a ruled file may not import code that no rule covers", () => {
      file("apps/pipeline/test/helper.ts", 'export * from "../src/local/x.ts";');
      file("apps/pipeline/src/core/through.ts", 'import { x } from "../../test/helper.ts";');
      const found = relativeViolations(root, RULES).join("\n");
      expect(found).toContain('apps/pipeline/src/core/through.ts imports "../../test/helper.ts"');
      expect(found).toContain("which no check-deps rule covers");
      expect(found).toContain("move it into a ruled area (#210)");
    });
  });
});
