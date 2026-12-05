/**
 * Helper for the checks (not a check). Starts the real local site over the
 * `busy` fixture set on a free localhost port, with the pipeline's real
 * share cards (`localShareCards`) over a fresh temporary data directory, as
 * `bun run local` wires them. Prints one JSON line: the site's URL, the data
 * directory, a topic slug and that topic's card data per language. Runs until
 * its stdin closes, then deletes the data directory.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localShareCards } from "../../apps/pipeline/src/local/index.ts";
import { startSite } from "../../apps/web/src/local/index.ts";
// Relative: the workspace links packages per app, not at the root.
import { createFixtureReadQueries, RAW_SETS } from "../../packages/fixtures/src/index.ts";

const dataDir = mkdtempSync(join(tmpdir(), "bd-m3-14-"));
let site: ReturnType<typeof startSite> | null = null;
try {
  site = startSite({
    port: 0,
    vars: { READ_SOURCE: "fixtures", FIXTURE_SET: "busy" },
    cards: localShareCards(dataDir),
    log: () => {},
  });
  const q = createFixtureReadQueries("busy");
  const meta = await q.siteMeta();
  let slug = "";
  const cards: Record<string, unknown> = {};
  for (const candidate of Object.keys(RAW_SETS.busy.topics)) {
    const found = await q.topic(candidate);
    if (found?.kind !== "topic") continue;
    if ((await q.shareCard({ kind: "topic", slug: candidate, lang: "en" })) === null) continue;
    slug = candidate;
    for (const lang of meta.languages) {
      cards[lang] = await q.shareCard({ kind: "topic", slug, lang });
    }
    break;
  }
  const info = {
    url: site.url,
    dataDir,
    slug,
    siteName: meta.siteName,
    defaultLanguage: meta.defaultLanguage,
    cards,
  };
  process.stdout.write(`${JSON.stringify(info)}\n`);
  for await (const _ of Bun.stdin.stream()) {
    // keep serving until stdin closes
  }
} finally {
  await site?.stop();
  rmSync(dataDir, { recursive: true, force: true });
}
process.exit(0);
