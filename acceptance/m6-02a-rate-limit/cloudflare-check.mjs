// Helper (not a check), run with Bun by 1-cloudflare-429-any-isolate.mjs.
// Criterion: "On Cloudflare, requests to `/api/v1` and `/search` past the
// limit get a 429 whichever isolate serves them."
//
// Real surface: bd-web's Cloudflare adapter, `worker.fetch(request, env, ctx)`,
// loaded in several separate Bun processes, each one a stand-in isolate with
// its own module state (isolate.mjs). Every isolate's `env` binds each
// `ratelimits` entry of `apps/web/wrangler.jsonc` to a fake Rate Limiting
// binding whose counts are shared by all isolates (here, in this process),
// as the real binding's are, with the `simple.limit` that entry configures.
// The site reads the fixtures (READ_SOURCE=fixtures).
//
// For `/api/v1/board` and for `/search?q=chip`, each from its own
// CF-Connecting-IP, requests go round robin over the isolates. There are
// enough isolates that none sees more than the `apiRateLimit` setting's
// requests from one client, so an in-memory count per isolate never trips.
// Proved:
// - requests before the binding refuses are served (no 429), the first is 200;
// - from the request the binding first refuses, every request is a 429, in
//   every isolate, and that comes no later than request limit+1;
// - a new isolate (a restart) still answers that client 429;
// - another client address, in a new isolate, is still served.
import { spawn } from "bun";

const ROOT = process.cwd();
const HERE = `${ROOT}/acceptance/m6-02a-rate-limit`;

const fail = (message) => {
  console.error(`FAIL: ${message}`);
  process.exit(1);
};

const wrangler = Bun.JSONC.parse(await Bun.file(`${ROOT}/apps/web/wrangler.jsonc`).text());
const entries = Array.isArray(wrangler.ratelimits) ? wrangler.ratelimits : [];
const limits = new Map();
for (const e of entries) {
  const limit = Number(e?.simple?.limit);
  if (typeof e?.name === "string" && Number.isInteger(limit) && limit > 0)
    limits.set(e.name, limit);
}

const fixtures = await import(`${ROOT}/packages/fixtures/src/index.ts`);
const perIsolate = (
  await fixtures.createFixtureReadQueries(fixtures.DEFAULT_FIXTURE_SET).siteMeta()
).apiRateLimit;

// With no binding configured, the request count still goes past the
// setting's limit summed over isolates' worth of one isolate, to show it.
const maxLimit = limits.size === 0 ? perIsolate : Math.max(...limits.values());

// The fake binding's shared counter: one count per binding and key, never
// reset during the check (it runs well inside one period).
const counts = new Map();
let calls = [];
const counter = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch(req) {
    const u = new URL(req.url);
    const name = u.searchParams.get("name") ?? "";
    const key = u.searchParams.get("key") ?? "";
    const id = `${name}\u0000${key}`;
    const n = (counts.get(id) ?? 0) + 1;
    counts.set(id, n);
    const success = n <= (limits.get(name) ?? 0);
    calls.push({ name, key, success });
    return Response.json({ success });
  },
});
const counterUrl = `http://127.0.0.1:${counter.port}`;

const children = [];
async function startIsolate() {
  const arg = JSON.stringify({
    env: { READ_SOURCE: "fixtures" },
    limiters: [...limits.keys()],
    counter: counterUrl,
  });
  const proc = spawn(["bun", `${HERE}/isolate.mjs`, arg], {
    cwd: ROOT,
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
  });
  children.push(proc);
  const reader = proc.stdout.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const nextLine = async () => {
    for (;;) {
      const at = buffer.indexOf("\n");
      if (at >= 0) {
        const line = buffer.slice(0, at);
        buffer = buffer.slice(at + 1);
        return line;
      }
      const { value, done } = await reader.read();
      if (done) {
        const err = await new Response(proc.stderr).text();
        throw new Error(`isolate exited: ${err.trim().split("\n").slice(-5).join(" | ")}`);
      }
      buffer += decoder.decode(value, { stream: true });
    }
  };
  for (;;) {
    const line = await nextLine();
    if (line === "ready") break;
  }
  return {
    async send(path, ip) {
      calls = [];
      proc.stdin.write(`${JSON.stringify({ path, ip })}\n`);
      proc.stdin.flush();
      for (;;) {
        const line = await nextLine();
        if (line.startsWith("{")) return { ...JSON.parse(line), calls };
      }
    },
  };
}

let failure = null;
let proved = null;
try {
  // Each isolate sees at most `perIsolate` requests from one client.
  const total = maxLimit + 1;
  let k = Math.max(2, Math.ceil((total + 4) / perIsolate));
  const overflow = k + 1;
  k = Math.max(k, Math.ceil((total + overflow) / perIsolate));
  const isolates = [];
  for (let i = 0; i < k; i++) isolates.push(await startIsolate());

  const paths = [
    { path: "/api/v1/board", ip: "203.0.113.10" },
    { path: "/search?q=chip", ip: "203.0.113.20" },
  ];
  const report = [];
  for (const { path, ip } of paths) {
    const results = [];
    for (let i = 0; i < total + overflow; i++) {
      const at = i % k;
      results.push({ at, ...(await isolates[at].send(path, ip)) });
    }
    const first429 = results.findIndex((r) => r.status === 429);
    const firstRefused = results.findIndex((r) => r.calls.some((c) => !c.success));
    if (limits.size === 0) {
      throw new Error(
        `apps/web/wrangler.jsonc has no ratelimits binding; ${path} from one client over ${k} isolates: ` +
          (first429 < 0
            ? `${results.length} requests, no 429`
            : `first 429 at request ${first429 + 1}`),
      );
    }
    if (results.some((r) => r.calls.length === 0)) {
      const n = results.findIndex((r) => r.calls.length === 0) + 1;
      throw new Error(`${path}: request ${n} did not ask the rate limiting binding`);
    }
    if (results[0].status !== 200) {
      throw new Error(`${path}: the first request got ${results[0].status}, not 200`);
    }
    if (firstRefused < 0) {
      throw new Error(`${path}: the binding never refused in ${results.length} requests`);
    }
    if (firstRefused > maxLimit) {
      throw new Error(
        `${path}: first refused at request ${firstRefused + 1}, past limit ${maxLimit}+1`,
      );
    }
    if (first429 >= 0 && first429 < firstRefused) {
      throw new Error(
        `${path}: a 429 at request ${first429 + 1}, before the binding refused (request ${firstRefused + 1})`,
      );
    }
    const after = results.slice(firstRefused);
    const not429 = after.find((r) => r.status !== 429);
    if (not429 !== undefined) {
      throw new Error(
        `${path}: past the limit, isolate ${not429.at + 1} answered ${not429.status}, not 429 ` +
          `(statuses past the limit: ${after.map((r) => r.status).join(",")})`,
      );
    }
    const servedBy = new Set(after.map((r) => r.at));
    if (servedBy.size < k) {
      throw new Error(`${path}: only ${servedBy.size} of ${k} isolates were asked past the limit`);
    }
    // A restarted isolate does not start the client at zero.
    const fresh = await startIsolate();
    const again = await fresh.send(path, ip);
    if (again.status !== 429) {
      throw new Error(
        `${path}: a new isolate answered the limited client ${again.status}, not 429`,
      );
    }
    // Another client is not held to this one's count.
    const other = await fresh.send(
      path,
      ip.replace(/\d+$/, (d) => String(Number(d) + 1)),
    );
    if (other.status === 429) {
      throw new Error(`${path}: another client address got a 429 too`);
    }
    report.push(`${path} 429 from request ${firstRefused + 1} in all ${k} isolates and a new one`);
  }
  proved =
    `On the Cloudflare adapter, past the rate limiting binding's limit, ${report.join("; ")}; ` +
    "another client is still served";
} catch (error) {
  failure = error instanceof Error ? error.message : String(error);
} finally {
  for (const c of children) {
    try {
      c.stdin.end();
    } catch {}
    c.kill();
  }
  counter.stop(true);
}
if (failure !== null) fail(failure);
console.log(proved);
