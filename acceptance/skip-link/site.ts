/**
 * Helper for the skip-link checks (not a check). Starts, in process, the
 * local site of the checkout at argv[2] (this checkout when absent) twice on
 * free localhost ports: once over the "busy" fixtures (`?set=` picks
 * another set) and once with no query layer (the placeholder page). Prints
 * one JSON line `{ url, placeholder, sets }` and stops when stdin closes or
 * on SIGTERM.
 */
import { join, resolve } from "node:path";

const root = resolve(process.argv[2] ?? join(import.meta.dir, "../.."));
const { startSite } = await import(join(root, "apps/web/src/local/server.ts"));
const { FIXTURE_SET_NAMES } = await import(join(root, "packages/fixtures/src/index.ts"));

const site = startSite({
  port: 0,
  vars: { READ_SOURCE: "fixtures", FIXTURE_SET: "busy" },
  log: () => {},
});
const placeholder = startSite({ port: 0, vars: {}, log: () => {} });
console.log(
  JSON.stringify({ url: site.url, placeholder: placeholder.url, sets: FIXTURE_SET_NAMES }),
);

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await Promise.all([site.stop(), placeholder.stop()]);
  process.exit(0);
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
process.stdin.on("end", stop);
process.stdin.on("close", stop);
process.stdin.resume();
