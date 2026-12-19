/**
 * Fixture-backed query layer (issue #162). Same signatures as the database
 * query layer (#57), so a page can be built and previewed before any pipeline
 * code exists. Every value is validated against its read contract on read.
 */
import {
  type Archive,
  ArchiveSchema,
  CorrectionTopicsSchema,
  DeskCorrectionsSchema,
  DeskMailSchema,
  type DeskQueries,
  DeskSettingsSchema,
  EditionListSchema,
  EditionSchema,
  type ReadQueries,
  ScanLogSchema,
  SearchResultSchema,
  ShareCardDataSchema,
  type ShareCardKey,
  SiteMetaSchema,
  SourceDetailSchema,
  SourceListSchema,
  type TopicLookup,
  TopicLookupSchema,
  WavesFormedSchema,
} from "@bd/contracts";
import { fixtureReport } from "./report.ts";
import { FIXTURE_SET_NAMES, type FixtureSetName, RAW_SETS } from "./sets.ts";

export type { FixtureSetName };
export { FIXTURE_SET_NAMES, RAW_SETS };

/** The set used when none is named: a busy day in three languages. */
export const DEFAULT_FIXTURE_SET: FixtureSetName = "busy";

export function isFixtureSetName(name: string): name is FixtureSetName {
  return (FIXTURE_SET_NAMES as string[]).includes(name);
}

/** Key of a share card in `share-cards.json`. */
export function shareCardKey(key: ShareCardKey): string {
  return key.kind === "topic" ? `topic:${key.slug}:${key.lang}` : `site:${key.card}:${key.lang}`;
}

function entry<T>(map: Record<string, T>, key: string): T | undefined {
  return Object.hasOwn(map, key) ? map[key] : undefined;
}

export function createFixtureReadQueries(name: FixtureSetName = DEFAULT_FIXTURE_SET): ReadQueries {
  const set = RAW_SETS[name];
  const editions: Record<string, unknown> = set.editions;
  const editionLists: Record<string, unknown> = set.editionLists;
  const topics: Record<string, unknown> = set.topics;
  const details: Record<string, unknown> = set.sourceDetails;
  const searches: Record<string, unknown> = set.search;
  const cards: Record<string, unknown> = set.shareCards;

  return {
    async siteMeta() {
      return SiteMetaSchema.parse(set.siteMeta);
    },
    async edition(opts) {
      const slot = opts?.slot ?? set.siteMeta.lastSlot;
      const raw = slot === null ? undefined : entry(editions, slot);
      return raw === undefined ? null : EditionSchema.parse(raw);
    },
    async editionList(opts) {
      const day = opts?.day ?? Object.keys(editionLists).sort().at(-1);
      const raw = day === undefined ? undefined : entry(editionLists, day);
      return raw === undefined ? null : EditionListSchema.parse(raw);
    },
    async wavesFormed(opts) {
      const all = WavesFormedSchema.parse(set.wavesFormed);
      return { waves: all.waves.slice(0, opts?.limit ?? 100) };
    },
    async topic(slug) {
      const raw = entry(topics, slug);
      return raw === undefined ? null : TopicLookupSchema.parse(raw);
    },
    async sources() {
      return SourceListSchema.parse(set.sources);
    },
    async source(groupId) {
      const raw = entry(details, groupId);
      return raw === undefined ? null : SourceDetailSchema.parse(raw);
    },
    async search(query) {
      const key = query.trim().toLowerCase();
      const raw = entry(searches, key);
      if (raw !== undefined) return SearchResultSchema.parse(raw);
      return {
        query,
        counts: { waves: 0, echoes: 0, sources: 0 },
        waves: [],
        echoes: [],
        sources: [],
      };
    },
    async shareCard(key) {
      const raw = entry(cards, shareCardKey(key));
      return raw === undefined ? null : ShareCardDataSchema.parse(raw);
    },
    async archive(opts) {
      return fixtureArchive(
        Object.values(topics).map((raw) => TopicLookupSchema.parse(raw)),
        SiteMetaSchema.parse(set.siteMeta).timeZone,
        opts?.day,
      );
    },
    async report(opts) {
      const { lastSlot } = set.siteMeta;
      const latest = lastSlot === null ? undefined : entry(editions, lastSlot);
      return fixtureReport(
        Object.values(editions).map((raw) => EditionSchema.parse(raw)),
        latest === undefined ? null : EditionSchema.parse(latest),
        opts,
      );
    },
  };
}

/**
 * The archive before 1.0 from a set's imported topics (ADR 0029): each
 * appearance is an entry of the old edition at its instant, titled by the
 * topic's headlines (a set keeps no text per appearance).
 */
function fixtureArchive(
  lookups: readonly TopicLookup[],
  timeZone: string,
  day: string | undefined,
): Archive | null {
  const all = lookups.flatMap((l) =>
    l.kind !== "imported"
      ? []
      : l.topic.appearances.map((a) => ({
          at: a.at,
          day: new Date(a.at).toLocaleDateString("sv-SE", { timeZone }),
          slot: new Date(a.at).toISOString().slice(0, 16).replace(/[-:]/g, ""),
          entry: { slug: l.topic.slug, version: a.version, headlines: l.topic.headlines },
        })),
  );
  if (all.length === 0) return null;
  const counts = new Map<string, number>();
  for (const a of all) counts.set(a.day, (counts.get(a.day) ?? 0) + 1);
  const days = [...counts]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([d, appearances]) => ({ day: d, appearances }));
  const shown = day ?? days[0]?.day;
  const editions: Archive["editions"][number][] = [];
  for (const a of all.filter((x) => x.day === shown).sort((x, y) => (x.at < y.at ? -1 : 1))) {
    const found = editions.find((e) => e.slot === a.slot);
    if (found === undefined) editions.push({ slot: a.slot, at: a.at, entries: [a.entry] });
    else found.entries.push(a.entry);
  }
  if (shown === undefined || editions.length === 0) return null;
  return ArchiveSchema.parse({ days, day: shown, editions });
}

export function createFixtureDeskQueries(name: FixtureSetName = DEFAULT_FIXTURE_SET): DeskQueries {
  const set = RAW_SETS[name];
  return {
    async settings() {
      return DeskSettingsSchema.parse(set.deskSettings);
    },
    async correctionTopics() {
      return CorrectionTopicsSchema.parse(set.deskCorrectionTopics);
    },
    async corrections() {
      return DeskCorrectionsSchema.parse(set.deskCorrections);
    },
    async scanLog() {
      return ScanLogSchema.parse(set.deskScanLog);
    },
    async mail() {
      return DeskMailSchema.parse(set.deskMail);
    },
  };
}
