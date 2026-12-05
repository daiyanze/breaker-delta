/**
 * Helper for the text-pages checks: starts the local site in process on a
 * free localhost port, reading the "busy" fixture set (three languages),
 * prints its URL as one JSON line, and stops when stdin closes or on SIGTERM.
 */
import { startSite } from "../../apps/web/src/local/server.ts";

const site = startSite({
  port: 0,
  vars: { READ_SOURCE: "fixtures", FIXTURE_SET: "busy" },
  log: () => {},
});
console.log(JSON.stringify({ url: site.url }));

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
