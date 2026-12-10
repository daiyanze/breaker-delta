/**
 * Helper for check 2 (not a check). Starts the real local site (fixtures,
 * `busy`) on a free localhost port and:
 *
 * 1. requests the board (`/`) and the latest edition page over HTTP, then
 *    calls the site's internal purge (in process) and notes what it dropped
 *    (`baseline`);
 * 2. requests the same pages again, then sends every public request a purge
 *    could hide behind (purge-like paths and query strings, with GET, POST,
 *    PURGE, DELETE, PUT and PATCH, with and without purge headers), then
 *    calls the internal purge again and notes what it dropped (`after`).
 *
 * If no public request dropped anything, `after` is at least `baseline`.
 * Prints one JSON line with the counts and each public request's status.
 */
import { startSite } from "../../apps/web/src/local/index.ts";
import { createFixtureReadQueries } from "../../packages/fixtures/src/index.ts";

const site = startSite({
  port: 0,
  vars: { READ_SOURCE: "fixtures", FIXTURE_SET: "busy" },
  log: () => {},
});

const PATHS = [
  "/",
  "/purge",
  "/__purge",
  "/_purge",
  "/api/purge",
  "/api/v1/purge",
  "/__cache",
  "/__cache/purge",
  "/cache/purge",
  "/_cache/purge",
  "/__internal/purge",
  "/internal/purge",
  "/?purge=1",
  "/?purge=all",
  "/?cache=purge",
];
const METHODS = ["GET", "POST", "PURGE", "DELETE", "PUT", "PATCH"];
const BODY = JSON.stringify({ slot: "20261119T0500", topicIds: [] });

let output: Record<string, unknown> = {};
try {
  const latest = await createFixtureReadQueries("busy").edition();
  const slot = latest?.slot ?? "20261119T0500";
  const pages = ["/", `/edition/${slot}`];
  const warm = async () => {
    for (const page of pages) await (await fetch(site.url + page)).arrayBuffer();
  };

  await warm();
  const baseline = (await site.purge({ slot, topicIds: [] })).purged;

  await warm();
  const publicRequests: { method: string; path: string; status: number }[] = [];
  for (const path of PATHS) {
    for (const method of METHODS) {
      for (const headers of [{}, { "x-purge": "1", "cache-control": "no-cache" }]) {
        const hasBody = method !== "GET";
        const res = await fetch(site.url + path, {
          method,
          headers: { ...headers, ...(hasBody ? { "content-type": "application/json" } : {}) },
          ...(hasBody ? { body: BODY } : {}),
        });
        await res.arrayBuffer();
        publicRequests.push({ method, path, status: res.status });
      }
    }
  }
  const after = (await site.purge({ slot, topicIds: [] })).purged;
  output = { slot, pages, baseline, after, publicRequests: publicRequests.length };
} finally {
  await site.stop();
}
process.stdout.write(`${JSON.stringify(output)}\n`);
process.exit(0);
