// Helper (not a check), run with Bun: starts bd-web's local adapter
// (`startSite` from apps/web/src/local/server.ts) on a free localhost port,
// reading the fixtures, with no Cloudflare binding of any kind, sends the
// requests given, and prints their statuses as one JSON line. Each run is
// its own process, so in-memory counts start at zero.
//
// argv[2] (JSON): [{ path, times }]
import { startSite } from "../../apps/web/src/local/server.ts";

const plan = JSON.parse(process.argv[2]);
const site = startSite({ port: 0, vars: { READ_SOURCE: "fixtures" }, log: () => {} });
const out = [];
try {
  for (const { path, times } of plan) {
    const statuses = [];
    for (let i = 0; i < times; i++) {
      const res = await fetch(`${site.url}${path}`);
      await res.arrayBuffer();
      statuses.push(res.status);
    }
    out.push({ path, statuses });
  }
} finally {
  await site.stop();
}
console.log(JSON.stringify(out));
process.exit(0);
