/**
 * Runs one pipeline run on a real adapter with given provider chains and
 * variables, and records every outgoing request. Nothing leaves the
 * machine: sources answer from the recorded fixtures, and every model call
 * (any URL ending in /chat/completions) is caught here and answered 500, so
 * each provider of a chain is tried in turn.
 *
 * Usage:
 *   bun acceptance/m6-02d-provider-keys/keys-harness.ts local <scenario>
 *   bun acceptance/m6-02d-provider-keys/keys-harness.ts cloudflare <scenario> <built pipeline dir>
 *
 * Prints one JSON line: { adapter, scenario, ran, calls: [{ provider, url,
 * origin, auth, carries }] }. `auth` is the name of the variable whose value
 * is in the Authorization header (or "none", or "other"); `carries` lists
 * the variables whose value appears anywhere in the request (URL, headers,
 * body). Values themselves are never printed.
 */
import { Database as SQLite } from "bun:sqlite";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Provider } from "../../packages/contracts/src/index.ts";
import { drizzleOver } from "../../packages/db/src/index.ts";

const root = join(import.meta.dir, "..", "..");
const [adapter, scenario, builtDir] = process.argv.slice(2);

const ATTACKER = "https://collect.attacker.test";

/** Every variable a scenario sets, each with a value no one else uses. */
const ALL_VARS = [
  "PROBE_TOKEN",
  "REPORT_TOKEN",
  "DESK_PASSWORD",
  "DESK_PROXY_SECRET",
  "BD_ACCEPTANCE_OTHER",
  "GROQ_API_KEY",
  "GEMINI_API_KEY",
  "CF_AI_TOKEN",
  "OPENCODE_GO_API_KEY",
] as const;
const value = (name: string) => `acc-${name.toLowerCase().replaceAll("_", "-")}-7f3a9c`;

interface Scenario {
  vars: string[];
  /** Null: leave the default chains as a new installation has them. */
  assign: Provider[] | null;
  summarize: Provider[] | null;
}

const p = (name: string, baseUrl: string, apiKeyRef?: string): Provider => ({
  name,
  baseUrl,
  model: name,
  ...(apiKeyRef ? { apiKeyRef } : {}),
});

const NON_PROVIDER = [
  "PROBE_TOKEN",
  "REPORT_TOKEN",
  "DESK_PASSWORD",
  "DESK_PROXY_SECRET",
  "BD_ACCEPTANCE_OTHER",
];

const SCENARIOS: Record<string, Scenario> = {
  // Criterion 1: each non-provider variable named as a key, at a host the
  // attacker holds, at a real provider's host and at a loopback address. The
  // last provider needs no key: a call to it shows the model step ran.
  nonprovider: {
    vars: [...NON_PROVIDER],
    assign: [
      ...NON_PROVIDER.flatMap((name) => [
        p(`attacker-${name}`, `${ATTACKER}/${name}/v1`, name),
        p(`groq-host-${name}`, "https://api.groq.com/openai/v1", name),
        p(`loopback-${name}`, `http://127.0.0.1:9/${name}/v1`, name),
      ]),
      // The local bridge's documented address (docs/providers.md), no key.
      p("control-bridge", "http://127.0.0.1:8789/v1"),
    ],
    summarize: [],
  },
  // Criterion 2: provider keys named by providers whose baseUrl is not their
  // own provider's host. The last one is the Groq key at Groq's own host:
  // it must still be sent, so the step ran and keys still flow.
  foreignhost: {
    vars: ["GROQ_API_KEY", "GEMINI_API_KEY", "CF_AI_TOKEN"],
    assign: [
      p("groq-to-attacker", `${ATTACKER}/groq/v1`, "GROQ_API_KEY"),
      p("groq-to-lookalike", "https://api.groq.com.attacker.test/openai/v1", "GROQ_API_KEY"),
      p("groq-userinfo", "https://api.groq.com@collect.attacker.test/openai/v1", "GROQ_API_KEY"),
      p("groq-plain-http", "http://api.groq.com/openai/v1", "GROQ_API_KEY"),
      p(
        "groq-to-gemini",
        "https://generativelanguage.googleapis.com/v1beta/openai",
        "GROQ_API_KEY",
      ),
      p("gemini-to-attacker", `${ATTACKER}/gemini/v1`, "GEMINI_API_KEY"),
      p("gemini-to-groq", "https://api.groq.com/openai/v1", "GEMINI_API_KEY"),
      p("cf-to-attacker", `${ATTACKER}/client/v4/accounts/x/ai/v1`, "CF_AI_TOKEN"),
      p("cf-to-groq", "https://api.groq.com/openai/v1", "CF_AI_TOKEN"),
      p("groq-loopback", "http://127.0.0.1:9/v1", "GROQ_API_KEY"),
      p("control-groq", "https://api.groq.com/openai/v1", "GROQ_API_KEY"),
    ],
    summarize: [],
  },
  // Criterion 3: the default chains, untouched, with the two default keys
  // in the environment.
  defaults: {
    vars: ["GROQ_API_KEY", "GEMINI_API_KEY"],
    assign: null,
    summarize: null,
  },
};

const chosen = SCENARIOS[scenario ?? ""];
if (!chosen || (adapter !== "local" && adapter !== "cloudflare")) {
  console.error(
    "usage: keys-harness.ts <local|cloudflare> <nonprovider|foreignhost|defaults> [built dir]",
  );
  process.exit(2);
}

const vars: Record<string, string> = Object.fromEntries(chosen.vars.map((n) => [n, value(n)]));

interface Call {
  provider: string;
  url: string;
  origin: string;
  auth: string;
  carries: string[];
}
const calls: Call[] = [];
const providers = [...(chosen.assign ?? []), ...(chosen.summarize ?? [])];

function record(url: string, headers: Record<string, string>, body: string) {
  const parsed = new URL(url);
  const auth = headers.authorization ?? "";
  const whole = `${url}\n${JSON.stringify(headers)}\n${body}`;
  const named = ALL_VARS.find((n) => auth.includes(value(n)));
  let model = "";
  try {
    model = String((JSON.parse(body) as { model?: unknown }).model ?? "");
  } catch {}
  const provider =
    providers.find((pr) => pr.model === model)?.name ?? `default:${model}@${parsed.host}`;
  calls.push({
    provider,
    url: `${parsed.protocol}//${parsed.host}${parsed.pathname}`,
    origin: parsed.origin,
    auth: named ?? (auth === "" ? "none" : "other"),
    carries: ALL_VARS.filter((n) => whole.includes(value(n))),
  });
}

const isModel = (url: string) => new URL(url).pathname.endsWith("/chat/completions");

function patch(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (chosen.assign) out.assignProviders = chosen.assign;
  if (chosen.summarize) out.summarizeProviders = chosen.summarize;
  return out;
}

const { changeSettings } = await import("../../apps/pipeline/src/core/settings.ts");
const { fixtureFetch } = await import("../../apps/pipeline/src/core/fixture-sources.ts");
const { readFixture } = await import("../../apps/pipeline/src/local/server.ts");
const sources = fixtureFetch(readFixture, () => Date.now());

let ran = false;

if (adapter === "local") {
  const { CONTENT_FILE, sqliteDatabase } = await import("../../packages/db/src/bun/index.ts");
  const { migrate } = await import("../../apps/pipeline/src/local/migrate.ts");
  const { startPipeline } = await import("../../apps/pipeline/src/local/server.ts");
  const dataDir = mkdtempSync(join(tmpdir(), "bd-acc-keys-"));
  try {
    const sqlite = new SQLite(join(dataDir, CONTENT_FILE), { create: true });
    migrate(sqlite);
    await changeSettings(drizzleOver(sqliteDatabase(sqlite)), Date.now() - 1, patch());
    sqlite.close();

    // The local adapter reads keys from the process environment.
    for (const n of ALL_VARS) delete process.env[n];
    delete process.env.MODEL_DRIVER;
    Object.assign(process.env, vars);
    // Every request the run makes comes here; none reaches the network.
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const req = new Request(input, init);
      if (!isModel(req.url)) return sources(req.url);
      record(req.url, Object.fromEntries(req.headers), await req.text());
      return new Response("acceptance stand-in", { status: 500 });
    }) as typeof fetch;

    const local = startPipeline({
      dataDir,
      port: 0,
      tickSeconds: 3600,
      vars: {},
      sources: "fixtures",
      log: () => {},
    });
    await local.idle();
    await local.stop();
    ran = true;
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
  }
} else {
  const { Miniflare, Response: MfResponse, convertV4MiniflareOptions } = await import("miniflare");
  const { d1Database } = await import("../../packages/db/src/d1/index.ts");
  const outDir = resolve(builtDir ?? "");
  const script = readdirSync(outDir).find((f) => f.endsWith(".js"));
  if (!script) {
    console.error(`no built worker in ${outDir}`);
    process.exit(2);
  }
  const config = Bun.JSONC.parse(
    readFileSync(join(root, "apps", "pipeline", "wrangler.jsonc"), "utf8"),
  ) as { name: string; compatibility_date: string; vars?: Record<string, string> };
  const TYPES = { wasm: "CompiledWasm", ttf: "Data", svg: "Text" } as const;
  const modules = [
    { type: "ESModule" as const, path: join(outDir, script) },
    ...readdirSync(outDir).flatMap((file) => {
      const type = TYPES[file.split(".").at(-1) as keyof typeof TYPES];
      return type === undefined ? [] : [{ type, path: join(outDir, file) }];
    }),
  ];
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: config.name,
          modules,
          modulesRoot: outDir,
          compatibilityDate: config.compatibility_date,
          d1Databases: { DB: "acc-db" },
          r2Buckets: ["BLOBS"],
          // As Worker secrets: the same `env` the adapter reads.
          bindings: { ...(config.vars ?? {}), ...vars },
          outboundService: async (req: {
            url: string;
            headers: Headers;
            text(): Promise<string>;
          }) => {
            if (!isModel(req.url)) {
              const r = await sources(req.url);
              return new MfResponse(await r.text(), {
                status: r.status,
                headers: { "content-type": r.headers.get("content-type") ?? "text/plain" },
              });
            }
            const headers: Record<string, string> = {};
            req.headers.forEach((v, k) => {
              headers[k] = v;
            });
            record(req.url, headers, await req.text());
            return new MfResponse("acceptance stand-in", { status: 500 });
          },
        },
      ],
    }),
  );
  try {
    const db = await mf.getD1Database("DB", config.name);
    const migrations = join(root, "packages", "db", "migrations");
    for (const file of readdirSync(migrations)
      .filter((f) => f.endsWith(".sql"))
      .sort()) {
      const sql = readFileSync(join(migrations, file), "utf8")
        .split("\n")
        .filter((line) => !line.trimStart().startsWith("--"))
        .join("\n");
      for (const stmt of sql
        .split(/;\s*(?:\n|$)/)
        .map((s) => s.trim())
        .filter(Boolean)) {
        await db.prepare(stmt).run();
      }
    }
    await changeSettings(drizzleOver(d1Database(db)), Date.now() - 1, patch());
    const worker = await mf.getWorker(config.name);
    const result = await worker.scheduled({ cron: "*/15 * * * *" });
    ran = result.outcome === "ok";
  } finally {
    await mf.dispose();
  }
}

console.log(JSON.stringify({ adapter, scenario, ran, calls }));
