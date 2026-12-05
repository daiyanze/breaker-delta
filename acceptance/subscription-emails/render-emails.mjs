// Helper, run with Bun by the checks (Bun reads the TypeScript workspace):
//   bun acceptance/subscription-emails/render-emails.mjs '<options JSON>'
// Renders the three subscriber emails through the pipeline, the way the
// pipeline would, and prints one JSON object on stdout.
//
// The surface it calls: `apps/pipeline/src/core/mail.ts`, where the pipeline
// renders its emails (#273). Its exported functions are found by name:
//   confirm  - a function whose name has "confirm"  (today: confirmEmail)
//   morning  - a function whose name has "morning" or "daily"
//   weekly   - a function whose name has "weekly"
// Each is called with one input object and must resolve to
// { html: string, text: string }. The input holds:
//   lang      the subscriber's language ("en", "zh", "ja")
//   siteName  "Breaker Delta"
//   origin    "https://breakerdelta.test"
//   href      the confirmation link (a marker URL)
//   queries   a ReadQueries (@bd/contracts) over the `busy` fixture set
//             (@bd/fixtures, #162); the edition is the one queries.edition() returns
//   now       epoch milliseconds, one hour after that edition starts
// and any other string field the function reads gets a marker URL of its
// own, `https://breakerdelta.test/k/<field>` (an unsubscribe link, say).
//
// Options: { kinds?: string[], langs?: string[], summaries?: "unverified" | "verified" }
// With `summaries`, every published topic's summary is replaced by marker text
// (`QQSUM<n>QQ` in title and body, one per topic and language), labelled
// "unverified" or not.
import { existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const MAIL = join(ROOT, "apps/pipeline/src/core/mail.ts");
const opts = JSON.parse(process.argv[2] ?? "{}");

function out(value) {
  process.stdout.write(`${JSON.stringify(value)}\n`);
  process.exit(0);
}

if (!existsSync(MAIL)) out({ error: "apps/pipeline/src/core/mail.ts does not exist" });
let mail;
try {
  mail = await import(MAIL);
} catch (err) {
  out({ error: `cannot import apps/pipeline/src/core/mail.ts: ${err?.message ?? err}` });
}
const fixtures = await import(join(ROOT, "packages/fixtures/src/index.ts"));

const PATTERNS = { confirm: /confirm/i, morning: /morning|daily/i, weekly: /weekly/i };
const fns = {};
for (const [kind, re] of Object.entries(PATTERNS)) {
  const found = Object.entries(mail).filter(([n, v]) => typeof v === "function" && re.test(n));
  if (found.length === 1) fns[kind] = found[0];
  else if (found.length > 1)
    out({
      error: `mail.ts exports more than one ${kind} function: ${found.map(([n]) => n).join(", ")}`,
    });
}

const SKIP = new Set([
  "then",
  "toJSON",
  "constructor",
  "valueOf",
  "toString",
  "toLocaleString",
  "hasOwnProperty",
  "isPrototypeOf",
  "propertyIsEnumerable",
  "asymmetricMatch",
  "nodeType",
  "key",
  "ref",
]);
const extras = new Set();
function withFallback(data) {
  return new Proxy(data, {
    get(target, key, receiver) {
      if (typeof key === "symbol" || key in target) return Reflect.get(target, key, receiver);
      if (SKIP.has(key) || key.startsWith("_") || key.startsWith("$")) return undefined;
      extras.add(key);
      return `https://breakerdelta.test/k/${key}`;
    },
  });
}

const allMarks = new Set();
function queriesFor(mode) {
  const base = fixtures.createFixtureReadQueries("busy");
  if (!mode) return base;
  const topic = async (slug) => {
    const found = await base.topic(slug);
    if (found?.kind !== "topic" || found.topic.summary.status !== "published") return found;
    const s = found.topic.summary;
    const texts = ["en", "zh", "ja"].map((lang) => {
      const m = `QQSUM${allMarks.size}QQ`;
      allMarks.add(m);
      return { lang, title: `${m} title`, body: `${m} body` };
    });
    return {
      ...found,
      topic: {
        ...found.topic,
        summary: { ...s, labels: mode === "unverified" ? ["unverified"] : [], texts },
      },
    };
  };
  return { ...base, topic };
}

const kinds = opts.kinds ?? ["confirm", "morning", "weekly"];
const langs = opts.langs ?? ["en", "zh", "ja"];
const missing = kinds.filter((k) => !fns[k]);
const exportsList = Object.keys(mail).join(", ");

const plain = fixtures.createFixtureReadQueries("busy");
const edition = await plain.edition();
const now = Date.parse(edition.startsAt) + 3600_000;

const topLookup = await plain.topic(edition.ranking[0].slug);
const topSummary =
  topLookup?.kind === "topic" && topLookup.topic.summary.status === "published"
    ? topLookup.topic.summary.texts
    : [];

const emails = [];
const errors = [];
for (const kind of kinds) {
  if (!fns[kind]) continue;
  const [name, fn] = fns[kind];
  for (const lang of langs) {
    const queries = opts.summaries ? queriesFor(opts.summaries) : plain;
    const input = withFallback({
      lang,
      siteName: "Breaker Delta",
      origin: "https://breakerdelta.test",
      href: `https://breakerdelta.test/confirm/QQCONFIRM-${lang}`,
      queries,
      now,
    });
    try {
      const r = await fn(input);
      if (!r || typeof r.html !== "string" || typeof r.text !== "string") {
        errors.push(`${name}(${lang}) did not resolve to { html: string, text: string }`);
        continue;
      }
      emails.push({ kind, name, lang, html: r.html, text: r.text });
    } catch (err) {
      errors.push(`${name}(${lang}) threw: ${err?.stack ?? err}`.slice(0, 1500));
    }
  }
}

out({
  emails,
  missing,
  errors,
  exports: exportsList,
  extras: [...extras],
  marks: [...allMarks],
  edition: { top: edition.ranking[0], topSummary },
});
