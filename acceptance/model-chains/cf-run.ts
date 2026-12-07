/**
 * Helper for check 1: one cron run of the built bd-pipeline Worker in the
 * Workers runtime (miniflare, no account, no network), as deployed:
 *
 * - The Worker is built by `wrangler deploy --dry-run` into a temporary
 *   folder, as CI builds it for its smoke test.
 * - Bindings and vars come from `apps/pipeline/wrangler.jsonc`. Its Workers
 *   AI binding (`ai.binding`) is bound to a stand-in Worker whose `run(model,
 *   inputs)` is reached over RPC, as `env.AI.run` is. The stand-in records
 *   each call and answers an assign request with a valid answer that gives
 *   every echo of the batch one new topic.
 * - No secret is set: no CF_AI_TOKEN and no provider key. Every outbound
 *   fetch answers 404 and is recorded.
 * - Two synthetic echoes without a topic are stored before the run, so the
 *   assign step has work. The settings are those the Worker seeds itself.
 *
 * Prints JSON. Leaves nothing behind.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { convertV4MiniflareOptions, Miniflare, Response as MfResponse } from "miniflare";
import { slotId } from "../../packages/core/src/index.ts";

const root = join(import.meta.dir, "..", "..");
const config = JSON.parse(
  readFileSync(join(root, "apps/pipeline/wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, ""),
) as {
  name: string;
  compatibility_date: string;
  compatibility_flags?: string[];
  ai?: { binding?: string };
  d1_databases?: { binding: string; database_id?: string }[];
  r2_buckets?: { binding: string }[];
  vars?: Record<string, string>;
};
const aiBinding = config.ai?.binding ?? null;

const STUB = `
import { WorkerEntrypoint } from "cloudflare:workers";
export default class extends WorkerEntrypoint {
  async run(model, inputs, options) {
    const msgs = Array.isArray(inputs?.messages) ? inputs.messages : null;
    const text = msgs ? msgs.map((m) => (typeof m?.content === "string" ? m.content : "")).join("\\n")
      : JSON.stringify(inputs ?? null);
    const m = /<echoes>\\n([\\s\\S]*?)\\n<\\/echoes>/.exec(text);
    let ids = [];
    try { ids = m ? JSON.parse(m[1]).map((e) => e.id) : []; } catch {}
    await this.env.CALLS.prepare(
      "INSERT INTO calls (model, input_keys, roles, option_keys, echo_ids) VALUES (?, ?, ?, ?, ?)"
    ).bind(
      String(model),
      JSON.stringify(Object.keys(inputs ?? {})),
      JSON.stringify(msgs ? msgs.map((x) => x?.role ?? null) : null),
      JSON.stringify(Object.keys(options ?? {})),
      JSON.stringify(ids),
    ).run();
    const content = ids.length
      ? JSON.stringify({ assignments: ids.map((id) => ({ echoId: id, newTopic: { name: "Harbor bridge reopens" } })) })
      : "";
    return {
      response: content,
      choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
      output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: content }] }],
      output_text: content,
      usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
    };
  }
  async fetch() { return new Response("stand-in"); }
}
`;

function statements(sql: string): string[] {
  return sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

async function migrate(db: D1Database, pkg: string) {
  const dir = join(root, "packages", pkg, "migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    for (const sql of statements(readFileSync(join(dir, file), "utf8"))) await db.prepare(sql).run();
  }
}

const out = mkdtempSync(join(tmpdir(), "bd-model-chains-cf-"));
const result: Record<string, unknown> = { aiBinding };
let mf: Miniflare | null = null;
try {
  const build = spawnSync(
    "bun",
    ["x", "--bun", "wrangler", "deploy", "--dry-run", "--outdir", out],
    { cwd: join(root, "apps/pipeline"), encoding: "utf8", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } },
  );
  if (build.status !== 0) {
    result.buildError = `${build.stdout}\n${build.stderr}`.trim().split("\n").slice(-15).join("\n");
    throw new Error("build failed");
  }
  const script = readdirSync(out).find((f) => f.endsWith(".js"));
  const TYPES = { wasm: "CompiledWasm", ttf: "Data", svg: "Text" } as const;
  const modules = [
    { type: "ESModule" as const, path: join(out, script as string) },
    ...readdirSync(out).flatMap((f) => {
      const type = TYPES[f.split(".").at(-1) as keyof typeof TYPES];
      return type ? [{ type, path: join(out, f) }] : [];
    }),
  ];
  const outbound: string[] = [];
  const binding = aiBinding ?? "AI";
  const vars = { ...(config.vars ?? {}) };
  delete vars.CF_AI_TOKEN;
  mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: config.name,
          modules,
          modulesRoot: out,
          compatibilityDate: config.compatibility_date,
          ...(config.compatibility_flags ? { compatibilityFlags: config.compatibility_flags } : {}),
          d1Databases: Object.fromEntries(
            (config.d1_databases ?? []).map((d) => [d.binding, d.database_id ?? d.binding]),
          ),
          r2Buckets: (config.r2_buckets ?? []).map((r) => r.binding),
          bindings: vars,
          serviceBindings: { [binding]: { name: "workers-ai-stand-in" } },
          outboundService: (req: Request) => {
            outbound.push(req.url);
            return new MfResponse("no network in this check", { status: 404 });
          },
        },
        {
          name: "workers-ai-stand-in",
          modules: true,
          script: STUB,
          compatibilityDate: config.compatibility_date,
          d1Databases: { CALLS: "calls-db" },
        },
      ],
    }),
  );
  const db = (await mf.getD1Database("DB", config.name)) as unknown as D1Database;
  await migrate(db, "db");
  if ((config.d1_databases ?? []).some((d) => d.binding === "PRIVATE_DB")) {
    await migrate((await mf.getD1Database("PRIVATE_DB", config.name)) as unknown as D1Database, "private-db");
  }
  const calls = (await mf.getD1Database("CALLS", "workers-ai-stand-in")) as unknown as D1Database;
  await calls
    .prepare(
      "CREATE TABLE calls (model TEXT, input_keys TEXT, roles TEXT, option_keys TEXT, echo_ids TEXT)",
    )
    .run();

  const now = Date.now();
  const slot = slotId(now, 60);
  const echoes = [
    ["acc-echo-1", "https://example.org/a", "hackernews", "Harbor bridge reopens after repairs"],
    ["acc-echo-2", "https://example.net/b", "lobsters", "Harbor bridge reopens to traffic"],
  ];
  for (const [id, url, group, title] of echoes) {
    await db
      .prepare(
        "INSERT INTO echoes (id, url, group_id, title, lang, first_seen_at, first_slot) VALUES (?, ?, ?, ?, 'en', ?, ?)",
      )
      .bind(id, url, group, title, now, slot)
      .run();
  }

  const worker = await mf.getWorker(config.name);
  const run = await worker.scheduled({ cron: "*/15 * * * *" });
  result.outcome = run.outcome;
  result.steps = (
    await db.prepare("SELECT step, status, output FROM run_steps").all<{
      step: string;
      status: string;
      output: string | null;
    }>()
  ).results;
  result.echoes = (
    await db
      .prepare("SELECT id, topic_id FROM echoes WHERE id LIKE 'acc-echo-%' ORDER BY id")
      .all<{ id: string; topic_id: string | null }>()
  ).results;
  result.calls = (await calls.prepare("SELECT * FROM calls").all()).results;
  result.outbound = outbound;
} catch (err) {
  result.error = err instanceof Error ? err.message : String(err);
} finally {
  if (mf) await mf.dispose();
  rmSync(out, { recursive: true, force: true });
}
console.log(JSON.stringify(result));
