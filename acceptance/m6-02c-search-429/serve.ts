/**
 * Helper for the checks (not a check). Starts the real local site (the site
 * core the Cloudflare adapter runs too) over fixture data on a free
 * localhost port, prints one JSON line with its URL, and runs until its
 * stdin closes.
 */
import { startSite } from "../../apps/web/src/local/index.ts";

const site = startSite({ port: 0, vars: { READ_SOURCE: "fixtures" }, log: () => {} });
process.stdout.write(`${JSON.stringify({ url: site.url })}\n`);

for await (const _ of Bun.stdin.stream()) {
  // keep serving until stdin closes
}
await site.stop();
process.exit(0);
