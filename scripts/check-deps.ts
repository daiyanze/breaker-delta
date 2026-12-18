/**
 * Dependency-direction check. Fails CI when a package imports something its
 * role forbids. Rules mirror AGENTS.md "Architecture map".
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

interface Rule {
  dir: string;
  /** Bare specifiers allowed. */
  allow: RegExp[];
  /**
   * Other rules' areas in the same package that this area may import by
   * relative path (#209). Its own files are always allowed.
   */
  reach?: string[];
  /**
   * Data files outside its own area and the areas it reaches that this
   * area may import by relative path (#269), as globs from the repository
   * root (`Bun.Glob`): `design/system/tokens.json`,
   * `packages/db/migrations/*.sql`. Data files in its own area or one it
   * reaches pass; any other data file, in its package or not, fails.
   */
  data?: string[];
  /**
   * Bare specifiers allowed only to the files under one of its sub-areas,
   * as a path from the repository root: what that sub-area's own rule
   * allows, so this rule does not open them to its other files (#327).
   */
  allowUnder?: { dir: string; allow: RegExp[] }[];
  /** Even data in its own area and the areas it reaches must match `data` (#275 review). */
  onlyListedData?: true;
  why: string;
}

const PORTS = /^@bd\/ports(\/conformance)?$/;
/** Drizzle core and its proxy driver only: native drivers would bind one runtime. */
const DRIZZLE = /^drizzle-orm(\/sqlite-core|\/sqlite-proxy)?$/;
/** The Database adapters, each for its own runtime's adapters only (ADR 0021, section 6). */
const DB_BUN = /^@bd\/db\/bun$/;
const DB_D1 = /^@bd\/db\/d1$/;
/** Preact itself, its hooks and its JSX runtime; not `preact/compat` (ADR 0020, section 2). */
const PREACT = /^preact(\/hooks|\/jsx-runtime)?$/;
const UI = "packages/ui/src";
/** The parts of `@bd/ui` the site's pages are made from (ADR 0020, sections 1 and 3). */
const UI_SITE = /^@bd\/ui\/(tokens|runtime|primitives|patterns)$/;
/** The local site adapter also builds and checks the client files (ADR 0020, section 11). */
const UI_CLIENT = /^@bd\/ui\/(build|styles)$/;
/** `/_catalog` is a route of the local site adapter only (ADR 0020, section 12; #258). */
const UI_CATALOG = /^@bd\/ui\/catalog$/;

/** The share card engine's wasm files, which each pipeline adapter loads its own way (#129). */
const CARD_WASM = /^(@resvg\/resvg-wasm\/index_bg|satori\/yoga)\.wasm$/;
const CARD_FILES = ["apps/pipeline/fonts/*.ttf", "apps/web/public/icons/icon.svg"];

export const RULES: Rule[] = [
  { dir: "packages/contracts/src", allow: [/^zod$/], why: "contracts hold schemas only" },
  { dir: "packages/ports/src", allow: [], why: "ports are interfaces: no imports" },
  {
    dir: "packages/core/src",
    // ADR 0037: the rules come from radar's topic rules, pure as well.
    // ADR 0038: and from radar's event model, its pure core and contracts.
    allow: [/^@bd\/contracts$/, /^@breakerdelta\/radar\/(?:topic|core|contracts)$/, /^bun:test$/],
    why: "core is pure: no IO",
  },
  // ADR 0032: Simplified to Traditional Chinese. Pure, and only OpenCC's
  // dictionaries; the pipeline and the generating scripts import it.
  {
    dir: "packages/zh-hant/src",
    allow: [/^opencc-js\/cn2t$/, /^bun:test$/],
    why: "the conversion is pure: OpenCC's dictionaries and nothing else",
  },
  {
    dir: "packages/judge/src",
    allow: [/^@bd\/contracts$/, /^bun:test$/],
    why: "judge talks HTTP only; no database, no tools",
  },
  // ADR 0024: the read query layer (#57), shared by the site and the
  // pipeline's emails. The only code outside `packages/db` that names a
  // content table; it never writes (invariant 7).
  {
    dir: "packages/queries/src",
    allow: [/^@bd\/(contracts|core|db)$/, PORTS, DRIZZLE, /^bun:test$/],
    why: "the query layer reads the content database through the port: no pages, no runtime APIs (ADR 0018, 0024)",
  },
  {
    dir: "packages/fixtures/src",
    allow: [/^@bd\/contracts$/, /^bun:test$/],
    data: ["packages/fixtures/sets/**/*.json"],
    why: "fixtures are data behind the read contracts: no database, no IO",
  },
  {
    dir: "packages/db/src",
    // `bun:sqlite` and `node:` are for `bun/`, which this rule covers too.
    // Directly under `src`, the package's `types: []` refuses both.
    allow: [/^@bd\/contracts$/, PORTS, DRIZZLE, /^bun:(test|sqlite)$/, /^node:/],
    why: "db holds schema and queries, on the Database port",
  },
  // ADR 0021, section 6: one Database adapter per runtime.
  {
    dir: "packages/db/src/bun",
    allow: [PORTS, /^bun:(test|sqlite)$/, /^node:/],
    why: "the bun:sqlite adapter: the port, SQLite and files only (ADR 0021)",
  },
  {
    dir: "packages/db/src/d1",
    allow: [PORTS],
    why: "the D1 adapter: the port only, no Bun APIs (ADR 0021)",
  },
  // #18: only code with its own rule allowing `@bd/private-db` may name the
  // private tables. No content-database rule allows it.
  {
    dir: "packages/private-db/src",
    allow: [/^@bd\/contracts$/, DRIZZLE, /^bun:test$/],
    why: "the private schema is subscriber data only; it knows nothing of the content database",
  },
  // ADR 0020, section 3: four layers, each importing only the ones before
  // it, and three areas that serve them. Nothing in @bd/ui imports an app.
  {
    dir: `${UI}/tokens`,
    allow: [/^bun:test$/],
    // ADR 0020 section 5: no data file but tokens.json, not even its own.
    data: ["design/system/tokens.json"],
    onlyListedData: true,
    why: "tokens hold values only: no JSX, no DOM, no runtime API (ADR 0020)",
  },
  {
    dir: `${UI}/runtime`,
    allow: [PREACT, /^preact-render-to-string$/, /^bun:test$/],
    reach: [`${UI}/tokens`],
    why: "the runtime renders documents and islands on tokens (ADR 0020)",
  },
  {
    dir: `${UI}/primitives`,
    allow: [PREACT, /^bun:test$/],
    reach: [`${UI}/tokens`, `${UI}/runtime`],
    why: "primitives build on tokens and the runtime only (ADR 0020)",
  },
  {
    dir: `${UI}/patterns`,
    allow: [PREACT, /^@bd\/contracts$/, /^bun:test$/],
    reach: [`${UI}/tokens`, `${UI}/runtime`, `${UI}/primitives`],
    why: "patterns build on the layers before them and contract types (ADR 0020)",
  },
  {
    dir: `${UI}/styles`,
    allow: [/^bun:test$/],
    reach: [`${UI}/tokens`],
    data: [`${UI}/primitives/**/*.css`, `${UI}/patterns/**/*.css`],
    why: "styles join the tokens and the components' .css files (ADR 0020)",
  },
  {
    dir: `${UI}/catalog`,
    allow: [PREACT, /^bun:test$/],
    reach: [`${UI}/tokens`, `${UI}/runtime`, `${UI}/primitives`, `${UI}/patterns`],
    why: "the catalog lists the components' states (ADR 0020)",
  },
  {
    dir: `${UI}/build`,
    allow: [/^bun(:.+)?$/, /^node:/],
    reach: [
      `${UI}/tokens`,
      `${UI}/runtime`,
      `${UI}/primitives`,
      `${UI}/patterns`,
      `${UI}/styles`,
      `${UI}/catalog`,
    ],
    why: "the build bundles the client files with Bun (ADR 0020)",
  },
  // ADR 0020 section 7 (#273): the emails, in React and React Email, with
  // literal values from the tokens. Only `apps/pipeline` imports `@bd/mail`.
  {
    dir: "packages/mail/src",
    allow: [/^react(\/jsx-runtime)?$/, /^@react-email\/render$/, /^@bd\/ui\/tokens$/, /^bun:test$/],
    why: "emails are React with literal token values; React never reaches a browser (ADR 0020)",
  },
  // #129: the share card engine draws what it is given and stores it. It
  // reaches no database and no model, and only it names its packages.
  {
    dir: "apps/pipeline/src/cards",
    allow: [
      /^@bd\/contracts$/,
      /^@bd\/ui\/tokens$/,
      PORTS,
      /^satori\/standalone$/,
      /^@resvg\/resvg-wasm$/,
      /^uqr$/,
      /^bun:test$/,
    ],
    why: "share cards are drawn from contract data and tokens: no database, no model (ADR 0022)",
  },
  // ADR 0018: app cores run on any runtime, so no `cloudflare:*` and no Bun APIs.
  {
    dir: "apps/pipeline/src/core",
    // `@bd/queries`: the read query layer, for the emails' content (ADR 0024).
    // `@bd/zh-hant`: Traditional Chinese rows from the Simplified ones (ADR 0032).
    allow: [/^@bd\/(contracts|core|db|judge|mail|queries|zh-hant)$/, PORTS, DRIZZLE, /^bun:test$/],
    // #81: the subscription flow alone names the private tables (#18).
    // #157: so does the send queue.
    allowUnder: [
      { dir: "apps/pipeline/src/core/subscribe", allow: [/^@bd\/private-db$/] },
      { dir: "apps/pipeline/src/core/mail", allow: [/^@bd\/private-db$/] },
    ],
    reach: ["apps/pipeline/src/sources"],
    why: "the pipeline core depends on ports only (ADR 0018)",
  },
  {
    dir: "apps/pipeline/src/sources",
    allow: [/^@bd\/(contracts|core)$/, PORTS, /^fast-xml-parser$/, /^bun:test$/],
    why: "source adapters use standard fetch and one XML parser only (ADR 0018)",
  },
  {
    dir: "apps/pipeline/src/cloudflare",
    allow: [
      /^@bd\/(contracts|core|db|judge|mail)$/,
      DB_D1,
      PORTS,
      DRIZZLE,
      /^cloudflare:/,
      CARD_WASM,
      /^bun:test$/,
    ],
    reach: ["apps/pipeline/src/core", "apps/pipeline/src/cards"],
    data: CARD_FILES,
    why: "the Cloudflare adapter maps bindings onto ports; no Bun APIs (ADR 0018)",
  },
  {
    dir: "apps/pipeline/src/local",
    allow: [/^@bd\/(contracts|core|db)$/, DB_BUN, PORTS, CARD_WASM, /^bun:/, /^node:/],
    reach: ["apps/pipeline/src/core", "apps/pipeline/src/cards"],
    data: [
      "packages/db/migrations/*.sql",
      // #81: the private database's own file, migrated by the local adapter.
      "packages/private-db/migrations/*.sql",
      "apps/pipeline/src/sources/fixtures/*",
      ...CARD_FILES,
    ],
    why: "the local adapter runs on Bun, never on Cloudflare APIs (ADR 0018)",
  },
  {
    dir: "apps/web/src/select.ts",
    // The database query layer it picks (ADR 0021, section 7; ADR 0024).
    allow: [/^@bd\/(contracts|fixtures|queries)$/, PORTS],
    reach: ["apps/web/src/core"],
    why: "the query-layer choice is shared by both adapters: no runtime APIs (ADR 0018)",
  },
  {
    dir: "apps/web/src/local",
    allow: [
      /^@bd\/(contracts|fixtures)$/,
      DB_BUN,
      UI_SITE,
      UI_CLIENT,
      UI_CATALOG,
      PORTS,
      /^bun:/,
      /^node:/,
    ],
    reach: ["apps/web/src/core", "apps/web/src/select.ts"],
    data: [
      "apps/web/public/fonts/*.woff2",
      "apps/web/public/fonts/noto/*.woff2",
      "apps/web/public/icons/*",
    ],
    why: "the local site adapter runs on Bun, never on Cloudflare APIs (ADR 0018)",
  },
  {
    dir: "apps/local",
    allow: [/^@bd\/(pipeline|web)\/local$/, /^@bd\/judge$/, /^bun:/, /^node:/],
    why: "local mode starts the local adapters only: no wrangler, no Cloudflare (ADR 0018); the job runner answers with the judge's tool-less chain over the bridge (ADR 0025)",
  },
  {
    dir: "apps/web/src/core",
    // Pages are Preact components; `renderDocument` in `@bd/ui/runtime` is
    // what turns them into HTML, so not `preact-render-to-string` (ADR 0020).
    allow: [/^@bd\/contracts$/, UI_SITE, PREACT, PORTS, /^bun:test$/],
    why: "the site core reads through the read contracts only (ADR 0018)",
  },
  {
    dir: "apps/web/src/cloudflare",
    // No UI_CLIENT (the Worker serves the built files as static assets), no
    // UI_CATALOG (the Cloudflare adapter never has `/_catalog`, #258) and no
    // PREACT (it renders nothing; the core's pages do).
    allow: [/^@bd\/(contracts|db|fixtures)$/, DB_D1, UI_SITE, PORTS, /^cloudflare:/, /^bun:test$/],
    reach: ["apps/web/src/core", "apps/web/src/select.ts"],
    why: "the Cloudflare site adapter serves the site core: no catalog, no client build (ADR 0020)",
  },
  {
    dir: "apps/web/src",
    // UI_CLIENT, UI_CATALOG and DB_BUN for `src/local`, DB_D1 for
    // `src/cloudflare`, PREACT for `src/core`, `@bd/queries` for
    // `src/select.ts` (ADR 0024), which this rule covers too; each has its
    // own rule above. `@bd/core`, `@bd/db` and DRIZZLE are for the tests.
    allow: [
      /^@bd\/(contracts|core|db|fixtures|queries)$/,
      DB_BUN,
      DB_D1,
      DRIZZLE,
      UI_SITE,
      UI_CLIENT,
      UI_CATALOG,
      PREACT,
      PORTS,
      /^cloudflare:/,
      /^bun:test$/,
    ],
    // `src/local`'s rule allows `bun:` and `node:` (its tests make content
    // databases, #327); no other file of `apps/web/src` may use them.
    allowUnder: [{ dir: "apps/web/src/local", allow: [/^bun:/, /^node:/] }],
    reach: ["apps/web/src/core", "apps/web/src/select.ts"],
    why: "web is read-only: no judge, no pipeline code",
  },
  // ADR 0026 (#479): the official root domain's landing page. Not part of
  // an instance: it reads the beat's public read API only (over HTTP or a
  // service binding), so no database, no query layer, no judge, no mail and
  // no other app.
  {
    dir: "apps/landing/src/core",
    // `zod`: the beat list is checked when it loads (#480).
    allow: [/^@bd\/contracts$/, /^zod$/, UI_SITE, PREACT, /^bun:test$/],
    why: "the landing core reads the beat's public API only: no database, no other app (ADR 0026)",
  },
  {
    dir: "apps/landing/src/local",
    allow: [/^@bd\/contracts$/, UI_SITE, UI_CLIENT, /^bun:/, /^node:/],
    reach: ["apps/landing/src/core"],
    why: "the local landing adapter runs on Bun, never on Cloudflare APIs (ADR 0018, ADR 0026)",
  },
  {
    dir: "apps/landing/src/cloudflare",
    allow: [/^@bd\/contracts$/, UI_SITE, /^cloudflare:/, /^bun:test$/],
    reach: ["apps/landing/src/core"],
    why: "the Cloudflare landing adapter serves the core; its files are static assets (ADR 0026)",
  },
  // ADR 0028 (#561): the docs. Not part of an instance: no database, no
  // query layer, no judge, no mail, no other app. Its pages are data
  // (`content.gen.ts`), parsed from Markdown by a script, not at run time.
  {
    dir: "apps/docs/src/core",
    allow: [/^@bd\/contracts$/, UI_SITE, PREACT, /^bun:test$/],
    why: "the docs core renders its pages from data: no database, no other app (ADR 0028)",
  },
  {
    dir: "apps/docs/src/local",
    allow: [UI_SITE, UI_CLIENT, /^bun:/, /^node:/],
    reach: ["apps/docs/src/core"],
    why: "the local docs adapter runs on Bun, never on Cloudflare APIs (ADR 0018, ADR 0028)",
  },
  {
    dir: "apps/docs/src/cloudflare",
    allow: [UI_SITE, /^cloudflare:/, /^bun:test$/],
    reach: ["apps/docs/src/core"],
    why: "the Cloudflare docs adapter serves the core; its files are static assets (ADR 0028)",
  },
];

/**
 * Package imports are read with this pattern, so a type-only import of a
 * forbidden package fails too: import statements, and `import(...)` or
 * `require(...)` calls whose first argument is a string or a template
 * without `${}`. A call must not follow a name character or a dot, so
 * `loader.require("x")` is not one; `import.meta.require("x")` is. Relative
 * imports are read by Bun's own parser instead (`relativeImports`, L14).
 */
/** A template's text with no substitution: any character but a backtick or `${`. */
const TPL = String.raw`(?:[^\x60$]|\$(?!\{))`;

const IMPORT = new RegExp(
  [
    String.raw`(?:import|export)\s+(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]`,
    String.raw`(?:^|[^\w$.])(?:import|require)\(\s*(?:['"]([^'"]+)['"]|\x60(${TPL}+)\x60)\s*[,)]`,
    String.raw`import\.meta\.require\(\s*(?:['"]([^'"]+)['"]|\x60(${TPL}+)\x60)`,
  ].join("|"),
  "gm",
);

/** The specifier an IMPORT match captured. */
const specOf = (m: RegExpMatchArray) => m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5];

function files(dir: string): string[] {
  let out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out = out.concat(files(path));
    else if (CODE.test(name)) out.push(path);
  }
  return out;
}

export function violations(root: string, rules: Rule[] = RULES): string[] {
  const found: string[] = [];
  for (const rule of rules) {
    const target = join(root, rule.dir);
    if (!existsSync(target)) continue; // not created yet
    // A rule names a directory or a single file.
    const list = statSync(target).isDirectory() ? files(target) : [target];
    for (const file of list) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(IMPORT)) {
        const spec = specOf(match);
        if (!spec || spec.startsWith(".")) continue;
        const path = relative(root, file);
        const under = (rule.allowUnder ?? []).some(
          (u) => path.startsWith(`${u.dir}/`) && u.allow.some((re) => re.test(spec)),
        );
        if (!under && !rule.allow.some((re) => re.test(spec))) {
          found.push(`${relative(root, file)} imports "${spec}" (${rule.why})`);
        }
      }
    }
  }
  return found;
}

/** A TypeScript source file. */
const CODE = /\.[cm]?tsx?$/;

/** One parser per loader: a tsx parser rejects valid `.ts` such as `<T>(x: T) => x`. */
const TS = new Bun.Transpiler({ loader: "ts" });
const TSX = new Bun.Transpiler({ loader: "tsx" });

/**
 * Two forms Bun's parser drops that still load at run time: a brace import
 * or export whose first name is `type` (verbatimModuleSyntax keeps it as
 * `import {} from`, so the target is bundled), and `import.meta.require`.
 */
const KEPT = new RegExp(
  [
    String.raw`(?:^|[;\s])(?:import|export)\s*\{\s*type\s[^}]*\}\s*from\s*['"](\.[^'"]*)['"]`,
    String.raw`import\.meta\.require\(\s*(?:['"](\.[^'"]*)['"]|\x60(\.${TPL}*)\x60)`,
  ].join("|"),
  "gm",
);

/**
 * Relative imports that load at run time, resolved to real paths. Bun's
 * parser reads statements, `import()` and `require()` (with options or a
 * template without `${}`), and skips comments, strings and type-only
 * imports; `KEPT` adds the two forms it drops. Bun's resolver maps `./x.js`
 * to `x.ts`, finds `x.tsx` and an index, and follows symlinks. A path it
 * cannot resolve is kept as written. Throws when the file does not parse.
 */
function relativeImports(file: string): { spec: string; target: string }[] {
  const source = readFileSync(file, "utf8");
  const parser = /\.tsx$/.test(file) ? TSX : TS;
  // Bun's scanImports rejects a `#!` line that the runtime accepts.
  const code = source.replace(/^#!.*/, (line) => " ".repeat(line.length));
  const specs = new Set(parser.scanImports(code).map((i) => i.path));
  for (const m of source.matchAll(KEPT)) specs.add((m[1] ?? m[2] ?? m[3]) as string);
  const out: { spec: string; target: string }[] = [];
  for (const spec of specs) {
    if (!spec.startsWith(".")) continue;
    let target: string;
    try {
      target = Bun.resolveSync(spec, dirname(file));
    } catch {
      target = resolve(dirname(file), spec);
    }
    out.push({ spec, target: existsSync(target) ? realpathSync(target) : target });
  }
  return out;
}

/**
 * Issue #210: every source file under `packages/<x>/src` or `apps/<x>/src`
 * falls under a rule, so none of them is outside the dependency check.
 */
export function uncovered(root: string, rules: Rule[] = RULES): string[] {
  const found: string[] = [];
  for (const group of ["packages", "apps"]) {
    if (!existsSync(join(root, group))) continue;
    for (const name of readdirSync(join(root, group))) {
      const src = join(root, group, name, "src");
      if (!existsSync(src) || !statSync(src).isDirectory()) continue;
      for (const file of files(src)) {
        const path = relative(root, file);
        if (!areaOf(path, rules)) {
          const fix = "add a rule for it or move it under one (#210)";
          found.push(`${path} is under no check-deps rule: ${fix}`);
        }
      }
    }
  }
  return found;
}

/** For the lesson-L1 check; a file that does not parse is reported by relativeViolations. */
function runtimeImports(file: string): string[] {
  try {
    return relativeImports(file).map((i) => i.target);
  } catch {
    return [];
  }
}

/**
 * A specifier with an extension that is not a script's, and that does not
 * resolve to a `.ts`/`.tsx` file, is a data file: JSON, SQL, a font.
 */
const DATA = /\.(?!(?:[cm]?[jt]sx?)$)[A-Za-z0-9]+$/;

/** The most specific rule whose area holds `path` (relative to the root). */
function areaOf(path: string, rules: Rule[]): Rule | undefined {
  return rules
    .filter((r) => path === r.dir || path.startsWith(`${r.dir}/`))
    .sort((a, b) => b.dir.length - a.dir.length)[0];
}

/**
 * Whether `rule` may import the data file at `path` (relative to the root):
 * it is in the rule's own area or one it reaches (unless the rule allows
 * only listed data), or a `data` glob matches.
 */
function allowedData(rule: Rule, path: string, rules: Rule[]): boolean {
  const area = areaOf(path, rules);
  const reached = area !== undefined && (area === rule || rule.reach?.includes(area.dir));
  if (reached && !rule.onlyListedData) return true;
  return (rule.data ?? []).some((glob) => new Bun.Glob(glob).match(path));
}

/** `packages/<x>` or `apps/<x>`, the workspace package a path is in. */
function packageOf(path: string): string | undefined {
  const [group, name] = path.split("/");
  return (group === "packages" || group === "apps") && name ? `${group}/${name}` : undefined;
}

/**
 * Issue #209: relative imports follow the dependency rules too. Code in
 * another workspace package must be imported by its package name, so that
 * package's rule applies; inside a package, an area may import another
 * rule's area only if its rule lists it in `reach`. Data files are not
 * code: they pass inside their own package, and from outside it only when
 * the rule lists them in `data` (#269). A file no rule covers is not checked itself, but an
 * import into one from a ruled file fails here (#210).
 */
export function relativeViolations(root: string, rules: Rule[] = RULES): string[] {
  const found: string[] = [];
  const real = realpathSync(root);
  for (const rule of rules) {
    const dir = join(root, rule.dir);
    if (!existsSync(dir)) continue;
    const list = statSync(dir).isDirectory() ? files(dir) : [dir];
    for (const file of list) {
      const from = relative(root, file);
      if (areaOf(from, rules) !== rule) continue; // checked under its most specific rule
      let imports: { spec: string; target: string }[];
      try {
        imports = relativeImports(file);
      } catch (error) {
        const why = error instanceof Error ? error.message : String(error);
        found.push(`${from} could not be parsed: ${why}`);
        continue;
      }
      for (const { spec, target } of imports) {
        // Resolved through any symlink, so a link cannot carry an import elsewhere.
        const to = existsSync(target) ? relative(real, target) : relative(root, target);
        const pkg = packageOf(to);
        const head = `${from} imports "${spec}"`;
        if (DATA.test(spec) && !CODE.test(target)) {
          if (allowedData(rule, to, rules)) continue;
          const fix = "list it in the rule's data (#269)";
          found.push(
            `${head}, a data file outside the areas ${rule.dir} reaches that it does not list: ${fix}`,
          );
          continue;
        }
        if (pkg !== packageOf(from)) {
          const fix = "import it by its package name so its rule applies (#209)";
          found.push(`${head}, code in ${pkg ?? to}: ${fix}`);
          continue;
        }
        const area = areaOf(to, rules);
        if (!area) {
          // Code no rule covers would be an unchecked way between two areas.
          const fix = "nothing checks what it imports; move it into a ruled area (#210)";
          found.push(`${head}, which no check-deps rule covers, so ${fix}`);
          continue;
        }
        if (area === rule || rule.reach?.includes(area.dir)) continue;
        const may = rule.reach?.length ? `only ${rule.reach.join(", ")}` : "none";
        const limit = `${rule.dir} may reach ${may} by relative path`;
        found.push(`${head}, which is in ${area.dir}; ${limit} (${rule.why})`);
      }
    }
  }
  return found;
}

/**
 * Lesson L1 (docs/lessons.md): a module must not import its own package's
 * `index.ts` when that entry, directly or through re-exports, imports the
 * module back. That is an ES module cycle, and one side reads the other's
 * exports before they are defined.
 */
export function selfImports(root: string): string[] {
  const found: string[] = [];
  for (const group of ["packages", "apps"]) {
    let names: string[];
    try {
      names = readdirSync(join(root, group));
    } catch {
      continue;
    }
    for (const name of names) {
      let entry = join(root, group, name, "src", "index.ts");
      let list: string[];
      try {
        // Real paths, as relativeImports resolves them.
        list = files(dirname(entry)).map((f) => realpathSync(f));
        if (existsSync(entry)) entry = realpathSync(entry);
      } catch {
        continue;
      }
      // Everything the entry reaches at run time.
      const reached = new Set<string>();
      const queue = [entry];
      while (queue.length > 0) {
        const next = queue.pop() as string;
        if (reached.has(next) || !list.includes(next)) continue;
        reached.add(next);
        queue.push(...runtimeImports(next));
      }
      for (const file of list) {
        if (file === entry || !reached.has(file)) continue;
        if (runtimeImports(file).includes(entry)) {
          const at = relative(realpathSync(root), file);
          found.push(`${at} and its package entry import each other (lesson L1)`);
        }
      }
    }
  }
  return found;
}

const FIELDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];

/** Every workspace manifest: the root's, then each package's and app's. */
function manifests(root: string): string[] {
  const paths = [join(root, "package.json")];
  for (const group of ["packages", "apps"]) {
    if (!existsSync(join(root, group))) continue;
    for (const name of readdirSync(join(root, group))) {
      paths.push(join(root, group, name, "package.json"));
    }
  }
  return paths;
}

/** Each manifest's dependencies over every field, as [manifest path, name, spec]. */
function dependencies(root: string): [string, string, string][] {
  const found: [string, string, string][] = [];
  for (const path of manifests(root)) {
    let manifest: Record<string, unknown>;
    try {
      manifest = JSON.parse(readFileSync(path, "utf8"));
    } catch {
      continue;
    }
    for (const field of FIELDS) {
      const deps = (manifest[field] ?? {}) as Record<string, string>;
      for (const [dep, spec] of Object.entries(deps)) found.push([path, dep, spec]);
    }
  }
  return found;
}

/**
 * Issue #3: every dependency names a version range. `latest`, `*` or an
 * empty spec lets an install pick up a new major release unannounced.
 */
export function unpinned(root: string): string[] {
  return dependencies(root)
    .filter(([, , spec]) => spec === "latest" || spec === "*" || spec.trim() === "")
    .map(
      ([path, dep, spec]) =>
        `${relative(root, path)}: ${dep} is "${spec}"; name a version range (#3)`,
    );
}

/** `@babel/*`, `babel` and `babel-*`: the Babel family, by package name. */
const BABEL = /^(?:@babel\/|babel$|babel-)/;

/** The package name in `name@range`, `npm:name@range` or `name`, scoped or not. */
function packageName(spec: string): string {
  const bare = spec.startsWith("npm:") ? spec.slice(4) : spec;
  const at = bare.indexOf("@", 1);
  return at === -1 ? bare : bare.slice(0, at);
}

/**
 * Issue #302: no Babel-family tooling, directly or through another
 * package. A manifest may not name one (an `npm:` alias included), and
 * `bun.lock` may not hold one: each entry's value starts with the real
 * `name@version`, whatever its key (a nested `parent/child` or an alias).
 */
export function babel(root: string): string[] {
  const found = dependencies(root)
    .filter(
      ([, dep, spec]) =>
        BABEL.test(dep) || (spec.startsWith("npm:") && BABEL.test(packageName(spec))),
    )
    .map(([path, dep]) => `${relative(root, path)}: ${dep} is Babel-family tooling (#302)`);
  const lock = join(root, "bun.lock");
  if (existsSync(lock)) {
    const names = new Set<string>();
    for (const m of readFileSync(lock, "utf8").matchAll(/^\s*"([^"]+)": \["([^"]+)"/gm)) {
      const key = m[1] ?? "";
      const name = packageName(m[2] ?? "");
      if (BABEL.test(name)) names.add(name === key ? name : `${name} (as ${key})`);
    }
    for (const name of names) found.push(`bun.lock: ${name} is Babel-family tooling (#302)`);
  }
  return found;
}

if (import.meta.main) {
  const root = join(import.meta.dir, "..");
  const found = [
    ...violations(root),
    ...relativeViolations(root),
    ...uncovered(root),
    ...selfImports(root),
    ...unpinned(root),
    ...babel(root),
  ];
  if (found.length > 0) {
    console.error(`check-deps found:\n${found.map((v) => `  - ${v}`).join("\n")}`);
    process.exit(1);
  }
  console.log("dependency directions ok");
}
