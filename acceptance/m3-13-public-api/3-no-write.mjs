// Criterion: "There is no write endpoint."
// Starts the real local site. Every /api/v1 read endpoint must answer GET with
// 200 JSON; POST, PUT, PATCH and DELETE with a JSON body, on those endpoints
// and on /api/v1 and /api/v1/topics, must answer 4xx, and reading each
// endpoint back afterwards must give the same body as before.
import { deepStrictEqual } from "node:assert";
import { ENDPOINTS, findEndpoint, startSite } from "./site.mjs";

const METHODS = ["POST", "PUT", "PATCH", "DELETE"];
const site = await startSite();
const failures = [];
let attempts = 0;
try {
  const found = [];
  for (const paths of [
    ENDPOINTS.board,
    ENDPOINTS.changes,
    ENDPOINTS.topic(site.slug),
    ENDPOINTS.trackRecord,
  ]) {
    const f = await findEndpoint(site.url, paths);
    if (f.path === null) failures.push(`no readable endpoint among [${f.tried.join("; ")}]`);
    else found.push(f);
  }
  if (failures.length === 0) {
    const targets = [...found.map((f) => f.path), "/api/v1", "/api/v1/topics"];
    const body = JSON.stringify({ slug: "written-by-check", headline: "written", ok: true });
    for (const path of targets) {
      for (const method of METHODS) {
        attempts += 1;
        const res = await fetch(site.url + path, {
          method,
          headers: { "content-type": "application/json" },
          body,
        });
        await res.arrayBuffer();
        if (res.status < 400 || res.status >= 500) {
          failures.push(`${method} ${path} answered ${res.status}`);
        }
      }
    }
    for (const f of found) {
      const res = await fetch(site.url + f.path);
      if (res.status !== 200) {
        failures.push(`GET ${f.path} after the writes answered ${res.status}`);
        await res.arrayBuffer();
        continue;
      }
      try {
        deepStrictEqual(await res.json(), f.body);
      } catch {
        failures.push(`GET ${f.path} changed after the write attempts`);
      }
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
  `PASS: ${attempts} POST/PUT/PATCH/DELETE requests on /api/v1 were all refused with 4xx and the four read models read back unchanged`,
);
