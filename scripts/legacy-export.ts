/**
 * The pre-1.0 export (ADR 0029, decision 6): reads a checkout of the old
 * program's data repository (`daiyanze/breaker-delta-data`) and writes the
 * one JSON file the pipeline's import reads (`LegacyExportSchema` in
 * `apps/pipeline/src/core/legacy-import.ts`). It reads the old editions and
 * topic ledger only; it fetches nothing.
 *
 *   bun scripts/legacy-export.ts <data-repo-dir> <out.json>
 *
 * Topics are grouped and named exactly as the old site did, so each keeps
 * its old address: `buildTopics`, `makeTopicKeyer`, `publishTokens` and
 * `slugify` below are ported unchanged from the old engine (this
 * repository's history, `packages/core/src/{topics,tokens,slug}.ts` at
 * commit 9a669c7a), and editions are ordered as its loader did (date, then
 * pilot < morning < evening, then file name).
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  LEGACY_SOURCE,
  type LegacyExport,
  type LegacyText,
  parseLegacyExport,
} from "../apps/pipeline/src/core/legacy-import.ts";

// ------------------------------------------------- the old engine, ported

const RESERVED_FILES: ReadonlySet<string> = new Set([
  "index",
  "rising",
  "seeds",
  "echoes",
  "categories",
  "sources",
  "archive",
  "about",
  "feed",
  "sitemap",
  "robots",
  "llms",
  "track-record",
  "submit",
  "data",
]);

export function slugify(title: string | null | undefined, fallback: string): string {
  let s = (title ?? "").toLowerCase().replace(/[^a-z0-9一-鿿぀-ヿ가-힯]+/g, "-");
  s = s.replace(/-+/g, "-").replace(/^-+|-+$/g, "");
  s = [...s].slice(0, 48).join("");
  s = s.replace(/^-+|-+$/g, "");
  return s || fallback;
}

function publishTokens(s: string | null | undefined): Set<string> {
  return new Set((s ?? "").toLowerCase().match(/[A-Za-z0-9]+|[一-鿿]/g) ?? []);
}

function makeTopicKeyer(ledger: { name: string }[]): (title: string) => [string, string] {
  const tokenSets = ledger.map((t) => publishTokens(t.name));
  const byToken = new Map<string, number[]>();
  tokenSets.forEach((set, idx) => {
    for (const tok of set) {
      const list = byToken.get(tok);
      if (list) list.push(idx);
      else byToken.set(tok, [idx]);
    }
  });
  return (title) => {
    if (title.includes("Anthropic")) return ["arc:anthropic", "Anthropic IPO"];
    if (["黄仁勋", "英伟达", "Nvidia"].some((k) => title.includes(k))) {
      return ["arc:nvidia", "黄仁勋 / Nvidia 风波"];
    }
    const counts = new Map<number, number>();
    for (const tok of publishTokens(title)) {
      for (const idx of byToken.get(tok) ?? []) counts.set(idx, (counts.get(idx) ?? 0) + 1);
    }
    let best: { name: string } | null = null;
    let bestN = 0;
    for (let idx = 0; idx < ledger.length; idx++) {
      const n = counts.get(idx) ?? 0;
      if (n > bestN) {
        best = ledger[idx] ?? null;
        bestN = n;
      }
    }
    if (best !== null && bestN >= 6) return [`led:${best.name}`, best.name];
    return [`own:${title}`, title];
  };
}

/** `slotId(ms, 60)` of `@bd/core`: the UTC hour as `YYYYMMDDTHH00`. */
function hourSlot(ms: number): string {
  const d = new Date(Math.floor(ms / 3_600_000) * 3_600_000).toISOString();
  return `${d.slice(0, 4)}${d.slice(5, 7)}${d.slice(8, 10)}T${d.slice(11, 13)}00`;
}

const SLOT_ORDER: Record<string, number> = { pilot: 0, morning: 1, evening: 2 };

// ------------------------------------------------------------ the export

/** One old edition file, as read from `editions/`. */
export interface OldEditionFile {
  name: string;
  text: string;
}

interface OldItem {
  title?: string | null;
  body?: string | null;
  links?: string[] | null;
  i18n?: Record<string, { title?: string; body?: string } | undefined>;
}

/** The time an old edition was published, for its slot (ADR 0029, decision 5). */
function publishedAt(date: string, slot: string, published: unknown): number {
  if (typeof published === "string") {
    const ms = Date.parse(published);
    if (Number.isFinite(ms)) return ms;
  }
  // 06:00 for the pilot and morning editions, 18:00 for the evening, in Tokyo (UTC+9).
  const hour = slot === "evening" ? 18 : 6;
  return Date.parse(`${date}T${String(hour).padStart(2, "0")}:00:00+09:00`);
}

function textsOf(it: OldItem, fallback: string): LegacyText[] {
  const out: LegacyText[] = [
    { lang: "zh", title: it.title?.trim() || fallback, body: it.body?.trim() ?? "" },
  ];
  for (const lang of ["en", "ja"] as const) {
    const t = it.i18n?.[lang];
    if (t?.title?.trim()) out.push({ lang, title: t.title.trim(), body: t.body?.trim() ?? "" });
  }
  return out;
}

/** The export of the old editions, grouped with the old topic ledger's names. */
export function exportLegacy(files: OldEditionFile[], ledger: { name: string }[]): LegacyExport {
  const keyed = files.map((f) => {
    const m = /(\d{4}-\d{2}-\d{2})-(\w+)/.exec(f.name);
    if (!m) throw new Error(`edition filename does not parse: ${f.name}`);
    return { ...f, date: m[1] as string, slot: m[2] as string };
  });
  keyed.sort(
    (a, b) =>
      (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) ||
      (SLOT_ORDER[a.slot] ?? 9) - (SLOT_ORDER[b.slot] ?? 9) ||
      (a.name < b.name ? -1 : a.name > b.name ? 1 : 0),
  );
  const keyer = makeTopicKeyer(ledger);
  const topics = new Map<string, LegacyExport["topics"][number]>();
  const firstTitle = new Map<string, string>();
  const editions: LegacyExport["editions"] = [];
  for (const f of keyed) {
    const data = JSON.parse(f.text) as { items?: OldItem[]; published_at?: unknown };
    const id = `${f.date}-${f.slot}`;
    const at = publishedAt(f.date, f.slot, data.published_at);
    editions.push({ id, slot: hourSlot(at), at });
    for (const it of data.items ?? []) {
      const [key, name] = keyer(it.title ?? "");
      let t = topics.get(key);
      if (!t) {
        t = { key, slug: "", appearances: [] };
        topics.set(key, t);
        firstTitle.set(key, it.title ?? name);
      }
      t.appearances.push({
        edition: id,
        texts: textsOf(it, name),
        links: [...new Set((it.links ?? []).filter((l) => typeof l === "string"))],
      });
    }
  }
  const used = new Set<string>();
  [...topics.values()].forEach((t, idx) => {
    const base = slugify(firstTitle.get(t.key), `t${String(idx + 1).padStart(2, "0")}`);
    const prefixed = (x: string) =>
      ["edition-", "category-", "level-", "board-"].some((p) => x.startsWith(p));
    // The old loop never ends on such a base, so the old site had none.
    if (prefixed(base)) throw new Error(`old slug the old site could not have made: ${base}`);
    let slug = base;
    let n = 2;
    while (used.has(slug) || RESERVED_FILES.has(slug) || prefixed(slug)) {
      slug = `${base}-${n}`;
      n += 1;
    }
    used.add(slug);
    t.slug = slug;
  });
  return parseLegacyExport({ source: LEGACY_SOURCE, editions, topics: [...topics.values()] });
}

export function main(argv: string[]): number {
  const [dir, out] = argv;
  if (!dir || !out) {
    console.error("usage: bun scripts/legacy-export.ts <data-repo-dir> <out.json>");
    return 2;
  }
  const edDir = join(dir, "editions");
  const files = readdirSync(edDir)
    .filter((n) => n.endsWith(".json"))
    .map((name) => ({ name, text: readFileSync(join(edDir, name), "utf8") }));
  const ledger =
    (
      JSON.parse(readFileSync(join(dir, "state", "seen-topics.json"), "utf8")) as {
        topics?: { name: string }[];
      }
    ).topics ?? [];
  const exported = exportLegacy(files, ledger);
  writeFileSync(out, `${JSON.stringify(exported)}\n`);
  const appearances = exported.topics.reduce((n, t) => n + t.appearances.length, 0);
  console.log(
    `legacy export: ${exported.editions.length} editions, ${exported.topics.length} topics, ${appearances} appearances`,
  );
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
