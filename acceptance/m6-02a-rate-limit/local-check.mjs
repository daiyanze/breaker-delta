// Helper (not a check), run with Bun by 2-local-mode-no-binding.mjs.
// Criterion: "Local mode keeps working with no Cloudflare binding
// (invariant 8)."
//
// Real surface: bd-web's local adapter (`startSite`, the server `bun run
// local` starts), reading the fixtures, with no Cloudflare binding. Over
// HTTP on localhost, each scenario in a fresh process (local-probe.mjs):
// - the front page `/` is 200;
// - `/api/v1/board`: the `apiRateLimit` setting's requests are 200, the next
//   is 429 (the in-memory limiter is kept for local mode);
// - `/search?q=chip`: served (200 first, never an error) and, like the API,
//   limited: a 429 by request apiRateLimit + 1 at the latest. The request
//   applies the limit to `/api/v1` and `/search` and keeps the in-memory
//   limiter for local mode, so local mode limits both without a binding.
import { spawn } from "bun";

const ROOT = process.cwd();
const HERE = `${ROOT}/acceptance/m6-02a-rate-limit`;

const fail = (message) => {
  console.error(`FAIL: ${message}`);
  process.exit(1);
};

const fixtures = await import(`${ROOT}/packages/fixtures/src/index.ts`);
const limit = (await fixtures.createFixtureReadQueries(fixtures.DEFAULT_FIXTURE_SET).siteMeta())
  .apiRateLimit;

async function probe(plan) {
  const proc = spawn(["bun", `${HERE}/local-probe.mjs`, JSON.stringify(plan)], {
    cwd: ROOT,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  const line = out.trim().split("\n").at(-1) ?? "";
  if (code !== 0 || !line.startsWith("[")) {
    fail(
      `the local site did not run (exit ${code}): ${err.trim().split("\n").slice(-5).join(" | ")}`,
    );
  }
  return Object.fromEntries(JSON.parse(line).map((r) => [r.path, r.statuses]));
}

const runs = limit + 1;
const a = await probe([
  { path: "/", times: 1 },
  { path: "/api/v1/board", times: runs },
]);
const b = await probe([{ path: "/search?q=chip", times: runs }]);

if (a["/"][0] !== 200) fail(`the front page got ${a["/"][0]}, not 200`);
const api = a["/api/v1/board"];
const apiBad = api.slice(0, limit).findIndex((s) => s !== 200);
if (apiBad >= 0) fail(`/api/v1/board request ${apiBad + 1} got ${api[apiBad]}, not 200`);
if (api[limit] !== 429) fail(`/api/v1/board request ${limit + 1} got ${api[limit]}, not 429`);
const search = b["/search?q=chip"];
if (search[0] !== 200) fail(`/search request 1 got ${search[0]}, not 200`);
const odd = search.findIndex((s) => s !== 200 && s !== 429);
if (odd >= 0) fail(`/search request ${odd + 1} got ${search[odd]}`);
const first429 = search.indexOf(429);
if (first429 < 0) {
  fail(`/search has no limit in local mode: ${runs} requests from one client, no 429`);
}
if (search.slice(first429).some((s) => s !== 429)) {
  fail(`/search served again after its first 429: ${search.slice(first429).join(",")}`);
}
console.log(
  `Local mode with no Cloudflare binding serves pages, /api/v1 (429 after ${limit}) and /search ` +
    `(429 from request ${first429 + 1}) from the in-memory limiter`,
);
