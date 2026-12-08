/**
 * Helper for checks 2 and 4: one run of the local adapter (`startPipeline`,
 * as `bun run local` starts it) on a fresh data folder, with the recorded
 * fixture sources (no network) and the settings it seeds itself. Every
 * model request goes to a stub `fetch` that records it and never leaves the
 * machine.
 *
 * Usage: bun local-run.ts <keys> <answer>
 *   keys:   "all"         every provider key of the seeded chains is set,
 *                         and CF_AI_TOKEN too
 *           "no-deepseek" as "all", without DEEPSEEK_API_KEY
 *           "none"        no secret is set at all
 *   answer: "assign"      an assign request gets a valid answer that gives
 *                         every echo of the batch one new topic
 *           "fail"        every request gets 503, so a chain tries each of
 *                         its providers in turn
 *
 * Prints JSON: the seeded settings, every model request (url, whether it
 * carried a key, its body's model, whether its body held tools), and the
 * run's steps.
 */
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CONTENT_FILE } from "../../packages/db/src/bun/index.ts";
import { startPipeline } from "../../apps/pipeline/src/local/server.ts";

const [keys = "all", answer = "fail"] = process.argv.slice(2);

interface Call {
  url: string;
  keyed: boolean;
  model: string | null;
  tools: boolean;
  assign: boolean;
}
const calls: Call[] = [];

function assignAnswer(body: { messages?: { role: string; content: string }[] }): string | null {
  const user = body.messages?.find((m) => m.role === "user")?.content ?? "";
  const m = /<echoes>\n([\s\S]*?)\n<\/echoes>/.exec(user);
  if (!m?.[1]) return null;
  const echoes = JSON.parse(m[1]) as { id: string }[];
  return JSON.stringify({
    assignments: echoes.map((e) => ({ echoId: e.id, newTopic: { name: "Acceptance check story" } })),
  });
}

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const req = new Request(input, init);
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(await req.text());
  } catch {}
  const content = assignAnswer(body as never);
  calls.push({
    url: req.url,
    keyed: (req.headers.get("authorization") ?? "").length > "Bearer ".length,
    model: typeof body.model === "string" ? body.model : null,
    tools: "tools" in body || "functions" in body || "tool_choice" in body,
    assign: content !== null,
  });
  if (answer === "assign" && content !== null) {
    return Response.json({
      choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }],
    });
  }
  return new Response("{}", { status: 503 });
}) as typeof fetch;

const dataDir = mkdtempSync(join(tmpdir(), "bd-model-chains-"));
let seeded: Record<string, unknown> | null = null;
const secrets = new Map<string, string>();
try {
  // The seeded chains name the keys; read them from a first, model-less look.
  const { DEFAULT_ASSIGN_PROVIDERS, DEFAULT_SUMMARIZE_PROVIDERS } = await import(
    "../../packages/contracts/src/model.ts"
  );
  if (keys !== "none") {
    for (const p of [...DEFAULT_ASSIGN_PROVIDERS, ...DEFAULT_SUMMARIZE_PROVIDERS]) {
      if (p.apiKeyRef) secrets.set(p.apiKeyRef, `test-key-for-${p.apiKeyRef}`);
    }
    secrets.set("CF_AI_TOKEN", "test-key-for-CF_AI_TOKEN");
    if (keys === "no-deepseek") secrets.delete("DEEPSEEK_API_KEY");
  }
  const local = startPipeline({
    dataDir,
    port: 0,
    tickSeconds: 3600,
    vars: {},
    sources: "fixtures",
    secret: (name) => secrets.get(name),
    log: () => {},
  });
  await local.idle();
  await local.stop();
  const sqlite = new Database(join(dataDir, CONTENT_FILE), { readonly: true });
  const row = sqlite.query<{ json: string }, []>("SELECT json FROM settings").get();
  seeded = row ? JSON.parse(row.json) : null;
  const steps = sqlite
    .query<{ step: string; status: string; output: string | null }, []>(
      "SELECT step, status, output FROM run_steps",
    )
    .all();
  sqlite.close();
  console.log(JSON.stringify({ seeded, secrets: [...secrets.keys()], calls, steps }));
} finally {
  rmSync(dataDir, { recursive: true, force: true });
}
