/**
 * Smoke test for the Cloudflare adapter (#173), run by CI after
 * `wrangler deploy --dry-run` has built bd-pipeline. It loads the built
 * Worker into the Workers runtime (miniflare, no account) and checks:
 *
 *   1. the D1 Database adapter passes the same port checks as bun:sqlite,
 *      and the R2 Blobs adapter the same checks as a directory;
 *   2. the cron handler runs the whole run, publish's RPC to bd-web
 *      included, and a slot runs once; and a preview, which binds no site,
 *      finishes its runs too;
 *   3. the site's database query layer passes its checks on D1, the same
 *      list `bun test` runs on bun:sqlite (#57);
 *   4. the built bd-web answers its front page with 200 and its heading,
 *      and, bound to the D1 database bd-pipeline writes, makes it from
 *      that database (#327);
 *      and `client/ui.css` is in its static assets (wrangler's build
 *      command writes it, #270);
 *   5. bd-web answers share cards drawn by bd-pipeline over RPC, the same
 *      bytes local mode draws, one stored file each; a preview has none;
 *      and the built bd-pipeline is under 3.25 MB compressed (#129);
 *   6. bd-pipeline's `MailEntrypoint` renders the confirm email in each
 *      language in workerd, the same HTML and text Bun renders (#273).
 *
 * Cloudflare tooling stays out of `bun test` (ADR 0018): only this script,
 * in its own CI job, needs miniflare.
 *
 * Usage: bun scripts/cloudflare-smoke.ts <built pipeline dir> [<built web dir>]
 * The web dir defaults to `web` next to the pipeline dir.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { convertV4MiniflareOptions, Miniflare, Response as MiniflareResponse } from "miniflare";
import { r2Blobs } from "../apps/pipeline/src/cloudflare/r2.ts";
import { confirmEmail } from "../apps/pipeline/src/core/mail.ts";
import { localShareCards } from "../apps/pipeline/src/local/cards.ts";
import { handle } from "../apps/web/src/select.ts";
import { queryChecks } from "../apps/web/test/checks.ts";
import { d1Database } from "../packages/db/src/d1/index.ts";
import { blobsChecks, databaseChecks } from "../packages/ports/src/conformance.ts";

const root = join(import.meta.dir, "..");
const outDir = resolve(process.argv[2] ?? join(root, ".wrangler-dist", "pipeline"));
const script = readdirSync(outDir).find((f) => f.endsWith(".js"));
if (!script) throw new Error(`no built worker in ${outDir}`);

const failures: string[] = [];
function record(name: string, ok: boolean, note = "") {
  console.log(`[cloudflare] ${ok ? "PASS" : "FAIL"} ${name}${note ? `: ${note}` : ""}`);
  if (!ok) failures.push(name);
}

/** Split a migration file into statements; D1 runs one statement at a time. */
function statements(sql: string): string[] {
  return sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

// 1. D1 against the Database port checks, R2 against the Blobs port checks.
// One empty database or bucket per check.
let conformance: Miniflare | null = null;
let next = 0;
const d1Checks = databaseChecks(async () => {
  if (!conformance) throw new Error("miniflare not started");
  return d1Database(await conformance.getD1Database(`C${next++}`));
});
let nextBucket = 0;
const r2Checks = blobsChecks(async () => {
  if (!conformance) throw new Error("miniflare not started");
  // Miniflare types the bucket with undici's Headers, not the Workers' own;
  // the object is the runtime's R2 binding either way.
  const bucket = await conformance.getR2Bucket(`B${nextBucket++}`);
  return r2Blobs(bucket as unknown as R2Bucket);
});
// Miniflare 5 nests worker options under `config`; convertV4MiniflareOptions
// accepts the flat v4 shape, which is the documented one.
conformance = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: "export default { fetch() { return new Response('ok'); } };",
    compatibilityDate: "2026-11-01",
    d1Databases: d1Checks.map((_, i) => `C${i}`),
    r2Buckets: r2Checks.map((_, i) => `B${i}`),
  }),
);
for (const [label, checks] of [
  ["D1", d1Checks],
  ["R2", r2Checks],
] as const) {
  for (const check of checks) {
    try {
      await check.run();
      record(`${label}: ${check.name}`, true);
    } catch (err) {
      record(`${label}: ${check.name}`, false, err instanceof Error ? err.message : String(err));
    }
  }
}
await conformance.dispose();

/** Every migration of a database (the content one by default), applied to a D1 database. */
async function migrateD1(db: Pick<D1Database, "prepare">, pkg = "db") {
  const migrations = join(root, "packages", pkg, "migrations");
  const files = readdirSync(migrations).filter((f) => f.endsWith(".sql"));
  for (const file of files.sort()) {
    for (const sql of statements(readFileSync(join(migrations, file), "utf8"))) {
      await db.prepare(sql).run();
    }
  }
}

// 2. The built Worker: migrations, cron, a slot runs once, the whole run.
// Bindings, vars and the compatibility date come from wrangler.jsonc, so the
// test fails if the config and the Worker drift apart. Twice: as deployed,
// with bd-web behind the `SITE` service binding, so the publish step's RPC to
// `SiteCacheEntrypoint` really runs (#36); and as a preview, with the
// `previews` bindings and no `SITE`, which must still finish its runs.
// Outbound fetches answer 404 (not retried): the scan step tries every
// source and reaches none, so nothing real is fetched in CI.
interface ServiceConfig {
  binding: string;
  service: string;
  entrypoint?: string;
}
interface Bindings {
  d1_databases?: { binding: string; database_id?: string }[];
  r2_buckets?: { binding: string }[];
  services?: ServiceConfig[];
  vars?: Record<string, string>;
}
interface WranglerConfig extends Bindings {
  name: string;
  compatibility_date: string;
  previews?: Bindings;
}
const readConfig = (app: string) =>
  JSON.parse(
    readFileSync(join(root, "apps", app, "wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, ""),
  ) as WranglerConfig;
const config = readConfig("pipeline");
const webConfig = readConfig("web");
const webDir = resolve(process.argv[3] ?? join(outDir, "..", "web"));
const webScript = readdirSync(webDir).find((f) => f.endsWith(".js"));
if (!webScript) throw new Error(`no built bd-web worker in ${webDir}`);

/** Each D1 binding to its database's id, so Workers naming one database share it. */
const d1Of = (bindings: Bindings) =>
  Object.fromEntries(
    (bindings.d1_databases ?? []).map((d) => [d.binding, d.database_id ?? d.binding]),
  );

/**
 * The built pipeline's modules, the script first: wrangler writes the share
 * cards' wasm, fonts and icon beside it, typed by `rules` in wrangler.jsonc.
 */
const MODULE_TYPES = { wasm: "CompiledWasm", ttf: "Data", svg: "Text" } as const;
const modules = [
  { type: "ESModule" as const, path: join(outDir, script) },
  ...readdirSync(outDir).flatMap((file) => {
    const type = MODULE_TYPES[file.split(".").at(-1) as keyof typeof MODULE_TYPES];
    return type === undefined ? [] : [{ type, path: join(outDir, file) }];
  }),
];

async function smoke(label: string, bindings: Bindings) {
  const services = bindings.services ?? [];
  const pipelineWorker = {
    name: config.name,
    modules,
    modulesRoot: outDir,
    compatibilityDate: config.compatibility_date,
    d1Databases: d1Of(bindings),
    r2Buckets: (bindings.r2_buckets ?? []).map((r) => r.binding),
    bindings: { ...bindings.vars, PROBE_TOKEN: "smoke" },
    serviceBindings: Object.fromEntries(
      services.map((s) => [
        s.binding,
        { name: s.service, ...(s.entrypoint ? { entrypoint: s.entrypoint } : {}) },
      ]),
    ),
    outboundService: () => new MiniflareResponse("no network in the smoke test", { status: 404 }),
  };
  const webWorker = {
    name: webConfig.name,
    modules: true,
    modulesRoot: webDir,
    scriptPath: join(webDir, webScript as string),
    compatibilityDate: webConfig.compatibility_date,
    // As deployed, bd-web binds the database bd-pipeline writes (#327).
    d1Databases: d1Of(webConfig),
  };
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: services.length > 0 ? [pipelineWorker, webWorker] : [pipelineWorker],
    }),
  );
  try {
    const db = await mf.getD1Database("DB", config.name);
    await migrateD1(db);
    // As deployed, bd-private is migrated too (`wrangler d1 migrations apply bd-private`).
    if ("PRIVATE_DB" in d1Of(bindings)) {
      await migrateD1(await mf.getD1Database("PRIVATE_DB", config.name), "private-db");
    }

    const worker = await mf.getWorker(config.name);
    type Health = { lastRun: { slot: string; status: string } | null };
    async function health(): Promise<Health> {
      const res = await worker.fetch("http://bd.test/health");
      return (await res.json()) as Health;
    }

    record(`${label}: the Worker serves /health`, (await health()).lastRun === null);

    const first = await worker.scheduled({ cron: "*/15 * * * *" });
    const afterFirst = await health();
    record(
      `${label}: the cron handler runs the step runner`,
      first.outcome === "ok" && afterFirst.lastRun?.status === "done",
      JSON.stringify({ outcome: first.outcome, lastRun: afterFirst.lastRun }),
    );

    const steps = await db
      .prepare("SELECT step, status, output FROM run_steps ORDER BY finished_at, step")
      .all<{ step: string; status: string; output: string | null }>();
    const names = steps.results.map((r) => r.step);
    record(
      `${label}: every step ran and finished, publish and retention included`,
      ["scan", "compute", "publish", "retention"].every((n) => names.includes(n)) &&
        steps.results.every((r) => r.status === "done"),
      JSON.stringify(steps.results.map((r) => `${r.step}:${r.status}`)),
    );
    const publish = steps.results.find((r) => r.step === "publish");
    record(
      `${label}: publish ${services.length > 0 ? "reached bd-web over RPC" : "purged nothing, no SITE"}`,
      publish?.status === "done" && publish.output === '{"topics":0,"purged":0}',
      publish ? `${publish.status} ${publish.output}` : "no publish row",
    );

    // A second cron event and a manual tick must leave the run untouched.
    const snapshot = async () => {
      const runRows = await db.prepare("SELECT * FROM runs").all();
      const stepRows = await db.prepare("SELECT * FROM run_steps").all();
      return JSON.stringify([runRows.results, stepRows.results]);
    };
    const before = await snapshot();
    await worker.scheduled({ cron: "*/15 * * * *" });
    const tick = await worker.fetch("http://bd.test/__tick", {
      headers: { authorization: "Bearer smoke" },
    });
    const second = (await tick.json()) as { started: boolean; reason?: string };
    const unchanged = (await snapshot()) === before;
    const note = `tick ${JSON.stringify(second)}, runs and run_steps unchanged: ${unchanged}`;
    record(`${label}: a slot runs once`, second.started === false && unchanged, note);

    if (services.length > 0) {
      // bd-web reads the run from the same database: not the placeholder, not
      // fixtures, and a setting stored now shows on its next page.
      const web = await mf.getWorker(webConfig.name);
      const page = await web.fetch("http://bd.test/", { headers: { "accept-language": "en" } });
      const body = await page.text();
      const name = "Smoke Test Gazette";
      await db
        .prepare("INSERT OR REPLACE INTO settings (id, json, updated_at) VALUES (1, ?, 0)")
        .bind(JSON.stringify({ siteName: name }))
        .run();
      const titled = await (await web.fetch("http://bd.test/")).text();
      record(
        "bd-web: the front page is from the database",
        page.status === 200 &&
          !body.includes('id="band-scaffold"') &&
          !body.includes("Fixture data.") &&
          titled.includes(`<title>${name}`),
        `${page.status}, placeholder ${body.includes('id="band-scaffold"')}, name ${titled.includes(name)}`,
      );
    }
  } catch (err) {
    record(
      `${label}: smoke test ran to the end`,
      false,
      err instanceof Error ? err.message : String(err),
    );
  } finally {
    await mf.dispose();
  }
}

await smoke("deployed", config);
await smoke("preview", config.previews ?? {});

// 3. The query layer (#57) on D1: the list `apps/web/test/queries.test.ts`
// runs on bun:sqlite. A check that changes rows opens a database of its own.
async function queryLayer() {
  const binding = (i: number) => `Q${i}`;
  let opened = 0;
  let mf: Miniflare | null = null;
  const checks = queryChecks(async () => {
    if (!mf) throw new Error("miniflare not started");
    const d1 = await mf.getD1Database(binding(opened++));
    await migrateD1(d1);
    return d1Database(d1);
  });
  mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: "export default { fetch() { return new Response('ok'); } };",
      compatibilityDate: "2026-11-01",
      d1Databases: checks.map((_, i) => binding(i)),
    }),
  );
  try {
    for (const check of checks) {
      try {
        await check.run();
        record(`queries on D1: ${check.name}`, true);
      } catch (err) {
        const note = err instanceof Error ? err.message : String(err);
        record(`queries on D1: ${check.name}`, false, note);
      }
    }
  } finally {
    await mf.dispose();
  }
}
await queryLayer();

// 4. The built bd-web (#270): its front page renders in the Workers runtime,
// and wrangler's build command wrote the client files into its static
// assets, which the Worker's pages link (`/client/ui.css`).
interface WebConfig {
  assets?: { directory: string };
}
async function webSmoke() {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      name: webConfig.name,
      modules: true,
      modulesRoot: webDir,
      scriptPath: join(webDir, webScript as string),
      compatibilityDate: webConfig.compatibility_date,
    }),
  );
  try {
    const res = await (await mf.getWorker(webConfig.name)).fetch("http://bd.test/");
    const body = await res.text();
    record(
      "bd-web: the front page answers 200 with its heading",
      // The masthead's wordmark is the front page's heading (#110).
      res.status === 200 &&
        body.includes('<span class="Masthead-name">Breaker Delta</span></a></h1>'),
      `${res.status}`,
    );
  } catch (err) {
    record(
      "bd-web: the front page renders",
      false,
      err instanceof Error ? err.message : String(err),
    );
  } finally {
    await mf.dispose();
  }
  const assets = (webConfig as WranglerConfig & WebConfig).assets?.directory;
  const css = assets ? join(root, "apps", "web", assets, "client", "ui.css") : null;
  const text = css && existsSync(css) ? readFileSync(css, "utf8") : null;
  record(
    "bd-web: client/ui.css is in the built assets",
    text?.includes("@layer tokens, base, primitives, patterns;") === true,
    css ?? "no assets directory in wrangler.jsonc",
  );
}
await webSmoke();

// 5. Share cards (#129): bd-web over its `CARDS` binding to bd-pipeline's
// `ShareCardsEntrypoint`, both as built, with the bindings wrangler.jsonc
// names. The site reads fixtures, as local mode's site does here.
async function cardsSmoke() {
  const binding = webConfig.services?.find((s) => s.binding === "CARDS");
  const worker = (bound: boolean) => ({
    name: webConfig.name,
    modules: true,
    modulesRoot: webDir,
    scriptPath: join(webDir, webScript as string),
    compatibilityDate: webConfig.compatibility_date,
    bindings: { READ_SOURCE: "fixtures" },
    ...(bound && binding
      ? {
          serviceBindings: {
            CARDS: {
              name: binding.service,
              ...(binding.entrypoint ? { entrypoint: binding.entrypoint } : {}),
            },
          },
        }
      : {}),
  });
  const pipelineWorker = {
    name: config.name,
    modules,
    modulesRoot: outDir,
    compatibilityDate: config.compatibility_date,
    r2Buckets: ["BLOBS"],
    outboundService: () => {
      throw new Error("a share card fetched something");
    },
  };
  const slug = "chipmaker-board-founder-ceo";
  const paths = ["en", "zh", "ja"].flatMap((lang) =>
    ["landscape", "tall"].map((o) => `/og/topic/${slug}/${lang}-${o}.png`),
  );
  const dir = mkdtempSync(join(tmpdir(), "cards-smoke-"));
  const mf = new Miniflare(convertV4MiniflareOptions({ workers: [worker(true), pipelineWorker] }));
  const preview = new Miniflare(convertV4MiniflareOptions({ workers: [worker(false)] }));
  try {
    const web = await mf.getWorker(webConfig.name);
    const local = localShareCards(dir);
    for (const path of paths) {
      // Two first requests at once, then one that storage answers.
      const [a, b] = await Promise.all([0, 1].map(() => web.fetch(`http://bd.test${path}`)));
      const c = await web.fetch(`http://bd.test${path}`);
      const bodies = await Promise.all(
        [a, b, c].map(async (r) => Bun.hash(await r!.arrayBuffer())),
      );
      const here = await handle(
        new Request(`http://bd.test${path}`),
        { READ_SOURCE: "fixtures" },
        undefined,
        { cards: local, desk: null },
      );
      const expected = Bun.hash(await here.arrayBuffer());
      record(
        `bd-web: ${path} is the card local mode draws`,
        a?.status === 200 && here.status === 200 && bodies.every((h) => h === expected),
        `${a?.status} ${c.headers.get("content-type")}`,
      );
    }
    const bucket = await mf.getR2Bucket("BLOBS", config.name);
    const keys = (await bucket.list()).objects.map((o) => o.key);
    record(
      "bd-pipeline: one stored file per topic, language and orientation",
      JSON.stringify(keys.sort()) === JSON.stringify(paths.map((p) => p.slice(1)).sort()),
      keys.join(" "),
    );
    const open = await (await mf.getWorker(config.name)).fetch(`http://bd.test${paths[0]}`);
    record("bd-pipeline: its public URL has no card route", open.status === 404, `${open.status}`);
    const none = await (await preview.getWorker(webConfig.name)).fetch(`http://bd.test${paths[0]}`);
    record("bd-web preview: no CARDS, no card", none.status === 404, `${none.status}`);
  } catch (err) {
    record("share cards", false, err instanceof Error ? err.message : String(err));
  } finally {
    await mf.dispose();
    await preview.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
}
await cardsSmoke();

// 6. Emails (#273): a caller Worker asks bd-pipeline's `MailEntrypoint`, as
// built, for the confirm email in each language. React Email renders in
// workerd, and the HTML and text match what Bun renders from the same source.
async function mailSmoke() {
  const caller = {
    name: "mail-caller",
    modules: true,
    script: `export default {
      async fetch(request, env) {
        const input = await request.json();
        try {
          return Response.json(await env.MAIL.confirmEmail(input));
        } catch (err) {
          return new Response(String(err && err.message || err), { status: 500 });
        }
      },
    };`,
    compatibilityDate: config.compatibility_date,
    serviceBindings: { MAIL: { name: config.name, entrypoint: "MailEntrypoint" } },
  };
  const pipelineWorker = {
    name: config.name,
    modules,
    modulesRoot: outDir,
    compatibilityDate: config.compatibility_date,
    outboundService: () => {
      throw new Error("an email render fetched something");
    },
  };
  const mf = new Miniflare(convertV4MiniflareOptions({ workers: [caller, pipelineWorker] }));
  try {
    const worker = await mf.getWorker("mail-caller");
    for (const lang of ["en", "zh", "ja"] as const) {
      const input = {
        lang,
        siteName: "Breaker Delta",
        origin: "https://bd.test",
        href: "https://bd.test/subscribe/confirm?t=smoke",
        unsubscribeHref: "https://bd.test/subscribe/stop?t=smoke",
        hours: 48,
      };
      const res = await worker.fetch("http://mail.test/", {
        method: "POST",
        body: JSON.stringify(input),
      });
      if (res.status !== 200) {
        record(
          `bd-pipeline: the ${lang} confirm email renders in workerd`,
          false,
          await res.text(),
        );
        continue;
      }
      const got = (await res.json()) as { html: string; text: string };
      const want = await confirmEmail(input);
      record(
        `bd-pipeline: the ${lang} confirm email renders in workerd as in Bun`,
        got.html === want.html && got.text === want.text,
        `${got.html.length} bytes of HTML`,
      );
    }
  } catch (err) {
    record("confirm email template", false, err instanceof Error ? err.message : String(err));
  } finally {
    await mf.dispose();
  }

  // Each module compressed on its own, as the upload's parts are. The budget
  // was 3,000,000 bytes, from a free-plan limit Cloudflare no longer
  // documents (ADR 0022); React Email's renderer took it past that (#273).
  // Traditional Chinese (ADR 0032) adds the share cards' Noto TC files and
  // the conversion dictionary, about 2 MB: the budget is 6,000,000, under
  // the paid plan's 10 MB.
  const LIMIT = 6_000_000;
  const size = readdirSync(outDir)
    .filter((f) => /\.(js|wasm|ttf|svg)$/.test(f))
    .reduce((sum, f) => sum + Bun.gzipSync(readFileSync(join(outDir, f))).length, 0);
  record(`bd-pipeline: under ${LIMIT} bytes compressed`, size < LIMIT, `${size}`);
}
await mailSmoke();

const summary = failures.length === 0 ? "all checks passed" : `${failures.length} failed`;
console.log(`[cloudflare] ${summary}`);
process.exit(failures.length === 0 ? 0 : 1);
