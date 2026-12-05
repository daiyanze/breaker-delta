// Criterion: "All four are readable." (board, changes, topics, track record)
// Starts the real local site over the `busy` fixtures and GETs each one under
// /api/v1. Each must answer 200 JSON whose body is the public read model the
// fixture query layer returns, unchanged (ADR 0017, #162), so it passes the
// same contract checks that layer passes.
import { deepStrictEqual } from "node:assert";
import { ENDPOINTS, findEndpoint, startSite } from "./site.mjs";

const site = await startSite();
const failures = [];
const used = [];
try {
  const wanted = {
    board: ENDPOINTS.board,
    changes: ENDPOINTS.changes,
    topic: ENDPOINTS.topic(site.slug),
    trackRecord: ENDPOINTS.trackRecord,
  };
  for (const [name, paths] of Object.entries(wanted)) {
    const found = await findEndpoint(site.url, paths);
    if (found.path === null) {
      failures.push(`${name}: no 200 JSON at any of [${found.tried.join("; ")}]`);
      continue;
    }
    try {
      deepStrictEqual(found.body, site.expected[name]);
      used.push(found.path);
    } catch {
      failures.push(`${name}: ${found.path} is not the ${name} read model unchanged`);
    }
  }
} finally {
  await site.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: ${failures.join(" | ")}`);
  process.exit(1);
}
console.log(
  `PASS: board, changes, topic and track record are served as their read models unchanged at ${used.join(", ")}`,
);
