// Criterion: "The purge method cannot be called from the public internet."
// On the real local site (see probe.ts): the board and the latest edition
// page are requested over HTTP, so the site caches them, and the site's
// internal purge (the in-process method the pipeline calls) must drop at
// least one cached entry: the method exists and works. The pages are then
// cached again, and 180 public HTTP requests try to purge (purge-like paths
// and query strings, GET/POST/PURGE/DELETE/PUT/PATCH, with and without purge
// headers). The internal purge that follows must still find at least as many
// cached entries as the first time: nothing sent over HTTP dropped any.
// Today the site caches nothing, so its purge drops 0 and this fails.
import { runHelper } from "./bun-json.mjs";

const r = await runHelper("probe.ts");
const failures = [];
if (!(r.baseline >= 1)) {
  failures.push(
    `the internal purge dropped ${r.baseline} cached entries after ${r.pages.join(" and ")} were requested: the site caches nothing to purge`,
  );
} else if (!(r.after >= r.baseline)) {
  failures.push(
    `after ${r.publicRequests} public requests the internal purge dropped ${r.after}, fewer than ${r.baseline}: a public request purged the cache`,
  );
}

if (failures.length > 0) {
  console.error(`FAIL: ${failures.join(" | ")}`);
  process.exit(1);
}
console.log(
  `PASS: the site's internal purge drops its cached pages (${r.baseline} entries), and none of ${r.publicRequests} public HTTP purge attempts dropped any (${r.after} still cached)`,
);
