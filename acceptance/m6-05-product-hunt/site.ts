/**
 * Helper for the m6-05 checks (not a check). Starts, in process, the local
 * site of this checkout on a free localhost port over the fixture read
 * models (`READ_SOURCE=fixtures`; `?set=` picks a set). Prints one JSON line
 * `{ url, sets }` and stops when stdin closes or on SIGTERM.
 */
import { join } from "node:path";

const root = join(import.meta.dir, "../..");
const { startSite } = await import(join(root, "apps/web/src/local/server.ts"));
const { FIXTURE_SET_NAMES, DEFAULT_FIXTURE_SET } = await import(
  join(root, "packages/fixtures/src/index.ts")
);

const site = startSite({
  port: 0,
  vars: { READ_SOURCE: "fixtures" },
  log: () => {},
});
console.log(JSON.stringify({ url: site.url, sets: FIXTURE_SET_NAMES, base: DEFAULT_FIXTURE_SET }));

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await site.stop();
  process.exit(0);
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
process.stdin.on("end", stop);
process.stdin.on("close", stop);
process.stdin.resume();
