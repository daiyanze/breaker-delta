// Criterion: "Pages are served from cache and database reads stay within
// expectations."
//
// Real surface: the repository's traffic drill, `bun run drill`, run twice
// from the repository root, each in its own process group, with a free pair
// of ports, a temporary data folder and no network sources (BD_SOURCES=
// fixtures, MODEL_DRIVER=fake) offered through the environment.
//
// The check does not trust what the drill prints. A Bun preload, given to
// every Bun process the drill starts (BUN_OPTIONS), counts on its own:
// - page requests the site's page cache was asked for (`get` of the cache
//   from `apps/web/src/core/cache.ts`, M3-15) and how many it answered;
// - statements prepared on any SQLite database (every read of the content
//   database goes through `Database.prototype.prepare`, `@bd/db/bun`).
//
// Run 1, cache as built: the drill must exit 0 (it stayed within the
// expectation it states), the site must have been asked for at least 300
// cacheable pages, at least 80% of them answered from the cache, and the
// content database must have been read.
// Run 2, the same drill with the cache broken by the preload (`get` never
// finds a page, so every request renders and reads the database): the drill
// must exit non-zero (its expectation catches a site with no cache), and the
// database must have been read at least once more per page request than in
// run 1 (the reads it guards are the site's, over a real database).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);

const MIN_PAGES = 300;
const MIN_HIT_RATIO = 0.8;
const RUN_TIMEOUT_MS = 8 * 60 * 1000;

class Fail extends Error {}

const PRELOAD = `
import { plugin } from "bun";
import { Database } from "bun:sqlite";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
const dir = process.env.ACCEPT_DRILL_COUNTS;
const broken = process.env.ACCEPT_DRILL_BREAK_CACHE === "1";
const counts = { gets: 0, hits: 0, prepares: 0, wrapped: 0 };
globalThis.__acceptDrill = counts;
const prepare = Database.prototype.prepare;
Database.prototype.prepare = function (...args) {
  counts.prepares++;
  return prepare.apply(this, args);
};
const flush = () => {
  if (dir && (counts.gets || counts.prepares || counts.wrapped)) {
    try { writeFileSync(join(dir, String(process.pid) + ".json"), JSON.stringify(counts)); } catch {}
  }
};
setInterval(flush, 100).unref();
process.on("exit", flush);
plugin({
  name: "accept-drill",
  setup(build) {
    build.onLoad({ filter: /apps[\\\\/]web[\\\\/]src[\\\\/]core[\\\\/]cache\\.ts$/ }, async (args) => {
      const src = await Bun.file(args.path).text();
      const head = "export function createPageCache(";
      if (!src.includes(head)) throw new Error("accept-drill: createPageCache not found in " + args.path);
      const wrapped = src.replace(head, "function __acceptOriginalPageCache(") + \`
export function createPageCache(...args: any[]) {
  const inner = (__acceptOriginalPageCache as any)(...args);
  const c = (globalThis as any).__acceptDrill;
  c.wrapped++;
  return {
    get(key: string, maxAgeMs: number) {
      c.gets++;
      if (\${broken}) return null;
      const found = inner.get(key, maxAgeMs);
      if (found !== null) c.hits++;
      return found;
    },
    put: (...a: any[]) => inner.put(...a),
    purge: (...a: any[]) => inner.purge(...a),
  };
}
\`;
      return { loader: "ts", contents: wrapped };
    });
  },
});
`;

function freePort() {
  return new Promise((ok, no) => {
    const s = createServer();
    s.unref();
    s.on("error", no);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
}

function killGroup(child) {
  try {
    process.kill(-child.pid, "SIGKILL");
  } catch {}
}

async function runDrill(work, broken) {
  const counts = join(work, broken ? "counts-broken" : "counts");
  const data = join(work, broken ? "data-broken" : "data");
  for (const d of [counts, data]) rmSync(d, { recursive: true, force: true });
  await import("node:fs").then((fs) => {
    fs.mkdirSync(counts);
    fs.mkdirSync(data);
  });
  const env = {
    ...process.env,
    BUN_OPTIONS: `${process.env.BUN_OPTIONS ?? ""} --preload=${join(work, "preload.ts")}`.trim(),
    ACCEPT_DRILL_COUNTS: counts,
    ACCEPT_DRILL_BREAK_CACHE: broken ? "1" : "0",
    BD_DATA_DIR: data,
    BD_SOURCES: "fixtures",
    MODEL_DRIVER: "fake",
    BD_SETUP: "skip",
    BD_PORT: String(await freePort()),
    BD_WEB_PORT: String(await freePort()),
    BD_BRIDGE_PORT: String(await freePort()),
    NO_COLOR: "1",
  };
  const child = spawn("bun", ["run", "drill"], {
    cwd: ROOT,
    env,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (b) => {
    output += b;
  });
  child.stderr.on("data", (b) => {
    output += b;
  });
  const code = await new Promise((ok) => {
    const timer = setTimeout(() => {
      killGroup(child);
      ok("timeout");
    }, RUN_TIMEOUT_MS);
    child.on("error", () => {
      clearTimeout(timer);
      ok("spawn-error");
    });
    child.on("exit", (c, sig) => {
      clearTimeout(timer);
      ok(c ?? sig);
    });
  });
  killGroup(child); // anything the drill left running
  await new Promise((r) => setTimeout(r, 300)); // last flushes
  const sum = { gets: 0, hits: 0, prepares: 0, wrapped: 0 };
  for (const f of readdirSync(counts)) {
    const c = JSON.parse(readFileSync(join(counts, f), "utf8"));
    for (const k of Object.keys(sum)) sum[k] += c[k] ?? 0;
  }
  return { code, output, ...sum };
}

const tail = (s) => s.trim().split("\n").slice(-8).join("\n");

const work = mkdtempSync(join(tmpdir(), "accept-drill-"));
const cleanup = () => rmSync(work, { recursive: true, force: true });
process.on("SIGINT", () => {
  cleanup();
  process.exit(130);
});
process.on("SIGTERM", () => {
  cleanup();
  process.exit(143);
});

try {
  if (!existsSync(join(ROOT, "apps/web/src/core/cache.ts"))) {
    throw new Error("setup: apps/web/src/core/cache.ts is missing (M3-15)");
  }
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  if (typeof pkg.scripts?.drill !== "string") {
    throw new Fail("there is no traffic drill: package.json has no `drill` script (`bun run drill`)");
  }
  writeFileSync(join(work, "preload.ts"), PRELOAD);

  const on = await runDrill(work, false);
  if (on.code !== 0) {
    throw new Fail(`\`bun run drill\` with the cache as built ended with ${on.code}:\n${tail(on.output)}`);
  }
  if (on.wrapped === 0) {
    throw new Fail("the drill never started a site with the page cache of apps/web/src/core/cache.ts");
  }
  if (on.gets < MIN_PAGES) {
    throw new Fail(`the drill asked the site for ${on.gets} cacheable pages; launch-day traffic needs at least ${MIN_PAGES}`);
  }
  const ratio = on.hits / on.gets;
  if (ratio < MIN_HIT_RATIO) {
    throw new Fail(`only ${on.hits} of ${on.gets} pages (${(ratio * 100).toFixed(1)}%) came from the cache; at least ${MIN_HIT_RATIO * 100}% expected`);
  }
  if (on.prepares === 0) {
    throw new Fail("the drill never read a SQLite database: it did not run over a real content database");
  }

  const off = await runDrill(work, true);
  if (off.code === 0) {
    throw new Fail(`with the page cache broken (no page ever found) \`bun run drill\` still ended with 0: its expectation does not catch database reads going up (${off.prepares} statements vs ${on.prepares} with the cache)`);
  }
  if (off.gets === 0) {
    throw new Fail(`with the page cache broken the drill ended with ${off.code} before sending traffic:\n${tail(off.output)}`);
  }
  if (off.prepares - on.prepares < off.gets) {
    throw new Fail(`breaking the cache added only ${off.prepares - on.prepares} database statements for ${off.gets} page requests: the drill's pages do not read the content database`);
  }

  console.log(
    `bun run drill: ${on.hits}/${on.gets} pages from cache (${(ratio * 100).toFixed(1)}%), ${on.prepares} database statements, exit 0; with the cache broken ${off.prepares} statements and the drill fails (exit ${off.code})`,
  );
  cleanup();
  process.exit(0);
} catch (err) {
  cleanup();
  if (err instanceof Fail) {
    console.log(`FAIL: ${err.message}`);
    process.exit(1);
  }
  console.log(`ERROR (setup): ${err?.stack ?? err}`);
  process.exit(2);
}
