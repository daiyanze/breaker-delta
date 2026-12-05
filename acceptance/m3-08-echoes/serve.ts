/**
 * Helper for the checks (not a check). Starts the real local site, the same
 * site core the Cloudflare adapter runs, over the fixtures on a free
 * localhost port. Prints one JSON line: the site's URL and, per fixture
 * set, its languages, the texts a model wrote, the texts sources wrote, and the
 * echoes not yet in a wave that the Echoes read model returns. Runs until
 * its stdin closes.
 *
 * Model-written, per the read contracts (`packages/contracts/src/read.ts`):
 * a topic's `headlines` and `shortTitles`, a summary's `title` and `body`,
 * a summary version's `texts`, and a prediction's `criterion`.
 * Source-written: every `{ lang, text }` that is an original text (an echo's
 * `title`, a topic's `sourceHeadline`) and every `groupName`.
 */
import { startSite } from "../../apps/web/src/local/index.ts";
// Relative: the workspace links packages per app, not at the root.
import {
  createFixtureReadQueries,
  FIXTURE_SET_NAMES,
  RAW_SETS,
} from "../../packages/fixtures/src/index.ts";

type Json = unknown;

function walk(value: Json, model: Set<string>, original: Set<string>, key = ""): void {
  if (Array.isArray(value)) {
    for (const v of value) walk(v, model, original, key);
    return;
  }
  if (value === null || typeof value !== "object") return;
  const o = value as Record<string, Json>;
  const textOf = (v: Json) =>
    v !== null && typeof v === "object" && typeof (v as { text?: unknown }).text === "string"
      ? (v as { text: string }).text
      : null;
  for (const [k, v] of Object.entries(o)) {
    if (k === "headlines" || k === "shortTitles" || k === "criterion") {
      for (const item of Array.isArray(v) ? v : [v]) {
        const t = textOf(item);
        if (t !== null) model.add(t);
      }
    } else if (k === "texts" && Array.isArray(v)) {
      for (const item of v) {
        if (item === null || typeof item !== "object") continue;
        const i = item as Record<string, Json>;
        for (const f of ["title", "body", "text"]) {
          if (typeof i[f] === "string") model.add(i[f] as string);
        }
      }
    } else if (k === "title" || k === "sourceHeadline") {
      const t = textOf(v);
      if (t !== null) original.add(t);
    } else if (k === "groupName" && typeof v === "string") {
      original.add(v);
    }
    walk(v, model, original, k);
  }
}

const site = startSite({ port: 0, vars: { READ_SOURCE: "fixtures" }, log: () => {} });

const sets: Record<string, Json> = {};
for (const name of FIXTURE_SET_NAMES) {
  const model = new Set<string>();
  const original = new Set<string>();
  walk(RAW_SETS[name], model, original);
  const q = createFixtureReadQueries(name);
  const echoes = await q.echoes();
  const meta = await q.siteMeta();
  sets[name] = {
    languages: meta.languages,
    defaultLanguage: meta.defaultLanguage,
    model: [...model],
    original: [...original],
    single: echoes.single.items.map((e) => ({ url: e.url, title: e.title.text })),
  };
}

process.stdout.write(`${JSON.stringify({ url: site.url, sets })}\n`);

for await (const _ of Bun.stdin.stream()) {
  // keep serving until stdin closes
}
await site.stop();
process.exit(0);
