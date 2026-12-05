/**
 * Helper for the checks (not a check). Starts the real local site, the same
 * site core the Cloudflare adapter runs, over the `busy` fixture set on a free
 * localhost port. Prints one JSON line: the site's URL, a topic slug, and the
 * read models the fixture query layer returns, which `/api/v1` must serve
 * unchanged (ADR 0017). Runs until its stdin closes.
 */
import { startSite } from "../../apps/web/src/local/index.ts";
// Relative: the workspace links packages per app, not at the root.
import { createFixtureReadQueries, RAW_SETS } from "../../packages/fixtures/src/index.ts";

const site = startSite({ port: 0, vars: { READ_SOURCE: "fixtures" }, log: () => {} });
const q = createFixtureReadQueries("busy");

let slug = "";
for (const candidate of Object.keys(RAW_SETS.busy.topics)) {
  const found = await q.topic(candidate);
  if (found?.kind === "topic") {
    slug = candidate;
    break;
  }
}

const expected = {
  board: await q.edition(),
  changes: await q.changes(),
  topic: await q.topic(slug),
  trackRecord: await q.trackRecord(),
};
process.stdout.write(`${JSON.stringify({ url: site.url, slug, expected })}\n`);

for await (const _ of Bun.stdin.stream()) {
  // keep serving until stdin closes
}
await site.stop();
process.exit(0);
