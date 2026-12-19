/**
 * The contract checks. The same list runs against the fixture query layer
 * and the database query layer (#57), and against `/api/v1` (#68) later:
 * each implementation passes when every check's result parses.
 */
import {
  ArchiveSchema,
  CorrectionTopicsSchema,
  DeskCorrectionsSchema,
  DeskMailSchema,
  type DeskQueries,
  DeskSettingsSchema,
  EditionListSchema,
  EditionSchema,
  type ReadQueries,
  ReportKindSchema,
  ReportSchema,
  ScanLogSchema,
  SearchResultSchema,
  ShareCardDataSchema,
  type ShareCardKey,
  ShareCardKeySchema,
  SiteMetaSchema,
  SourceDetailSchema,
  SourceListSchema,
  TopicLookupSchema,
  WavesFormedSchema,
} from "@bd/contracts";
import { type FixtureSetName, RAW_SETS } from "./sets.ts";

/**
 * The sea state of a run, by the design's rule (`design/system/README.md`,
 * "数据驱动的规则"; #109): four or more waves formed today is choppy, two or
 * three moderate, otherwise calm. "flat" is what a page shows before any
 * run, never a run's own state.
 */
export function seaStateFor(formedToday: number): "calm" | "moderate" | "choppy" {
  if (formedToday >= 4) return "choppy";
  if (formedToday >= 2) return "moderate";
  return "calm";
}

/**
 * An edition whose sea state follows `seaStateFor` and whose early signals
 * (#677) are highest score first, or no edition.
 */
const EditionWithSea = EditionSchema.refine((e) => e.seaState === seaStateFor(e.formedToday), {
  message: "seaState does not follow the rule for formedToday",
  path: ["seaState"],
}).refine((e) => e.early.every((s, i) => i === 0 || (e.early[i - 1]?.score ?? 0) >= s.score), {
  message: "early signals are not highest score first",
  path: ["early"],
});

/** The calendar day of an instant in `timeZone`; Swedish writes a date as the contracts do. */
const dayIn = (at: string, timeZone: string) =>
  new Date(at).toLocaleDateString("sv-SE", { timeZone });

/**
 * The latest edition's day (null with no edition) is not before every day the
 * list offers: the limit `ReadQueries.edition` states. A day after them all
 * passes: a run dated ahead of the site's today is not older.
 */
const NotOlderThanOffered = {
  parse(value: unknown): unknown {
    const { day, days } = value as { day: string | null; days: string[] };
    if (day !== null && days.every((offered) => day < offered)) {
      throw new Error(`edition() is of ${day}: older than the days editionList() offers`);
    }
    return value;
  },
};

/**
 * The report of the latest run's period, or none: its waves are tallest
 * first, no more than it counts; the latest edition's tallest wave is in
 * it, so it peaks at least that high; a limit is kept; and asking for its
 * period by name gives the same report.
 */
const ReportOfLatest = {
  parse(value: unknown): unknown {
    const { kind, latest, report, again, named } = value as {
      kind: string;
      latest: unknown;
      report: unknown;
      again: unknown;
      named: unknown;
    };
    const edition = EditionSchema.nullable().parse(latest);
    const r = ReportSchema.nullable().parse(report);
    const one = ReportSchema.nullable().parse(again);
    const top = edition?.ranking[0];
    const fail = (why: string) => {
      throw new Error(`report(${kind}): ${why}`);
    };
    if (r === null) {
      if (top !== undefined) fail("none, though the latest edition has a wave");
      return value;
    }
    if (r.kind !== kind) fail(`is of kind ${r.kind}`);
    if (Date.parse(r.from) >= Date.parse(r.to)) fail("ends before it begins");
    if (r.waves.length > r.waveCount || r.formedCount > r.waveCount)
      fail("lists more than it counts");
    if (r.waves.some((w, i) => i > 0 && (r.waves[i - 1]?.peak ?? 0) < w.peak)) {
      fail("is not tallest first");
    }
    if (top !== undefined && (r.waves[0]?.peak ?? -1) < top.height) {
      fail("peaks lower than the latest edition's tallest wave");
    }
    if ((one?.waves.length ?? 0) > 1) fail("lists more than the limit of 1");
    if (JSON.stringify(ReportSchema.nullable().parse(named)) !== JSON.stringify(r)) {
      fail("differs when its period is named");
    }
    return value;
  },
};

export interface ContractCheck {
  name: string;
  schema: { parse(value: unknown): unknown };
  run(): Promise<unknown>;
}

/** Which keys to ask for. A real implementation passes keys it knows exist. */
export interface ReadProbes {
  /** The `editionDays` setting the query layer reads: the days a list names. */
  editionDays: number;
  slots: string[];
  days: string[];
  slugs: string[];
  groupIds: string[];
  queries: string[];
  shareCards: ShareCardKey[];
}

export function readContractChecks(q: ReadQueries, probes: ReadProbes): ContractCheck[] {
  const EditionListOfSetting = EditionListSchema.refine(
    (list) => list.days.length === probes.editionDays,
    { message: "the number of days is not the editionDays setting", path: ["days"] },
  );
  const checks: ContractCheck[] = [
    { name: "siteMeta()", schema: SiteMetaSchema, run: () => q.siteMeta() },
    { name: "edition()", schema: EditionWithSea.nullable(), run: () => q.edition() },
    { name: "editionList()", schema: EditionListOfSetting.nullable(), run: () => q.editionList() },
    {
      name: "edition() is not older than the offered days",
      schema: NotOlderThanOffered,
      async run() {
        const latest = await q.edition();
        const list = await q.editionList();
        const { timeZone } = await q.siteMeta();
        return {
          day: latest === null ? null : dayIn(latest.startsAt, timeZone),
          days: list?.days.map((d) => d.day) ?? [],
        };
      },
    },
    { name: "wavesFormed()", schema: WavesFormedSchema, run: () => q.wavesFormed() },
    {
      name: "wavesFormed(limit 1)",
      schema: WavesFormedSchema.refine((w) => w.waves.length <= 1),
      run: () => q.wavesFormed({ limit: 1 }),
    },
    { name: "sources()", schema: SourceListSchema, run: () => q.sources() },
    { name: "search(no match)", schema: SearchResultSchema, run: () => q.search("zzzz-no-match") },
    { name: "archive()", schema: ArchiveSchema.nullable(), run: () => q.archive() },
    {
      name: "archive(each day it lists)",
      schema: ArchiveSchema.array(),
      async run() {
        const latest = await q.archive();
        return Promise.all((latest?.days ?? []).map((d) => q.archive({ day: d.day })));
      },
    },
    ...ReportKindSchema.options.map((kind) => ({
      name: `report(${kind})`,
      schema: ReportOfLatest,
      async run() {
        const [latest, report, again] = await Promise.all([
          q.edition(),
          q.report({ kind }),
          q.report({ kind, limit: 1 }),
        ]);
        const named = report === null ? null : await q.report({ kind, period: report.period });
        return { kind, latest, report, again, named };
      },
    })),
    {
      name: "report(a period that is none of its kind)",
      schema: {
        parse(value: unknown): unknown {
          if (!Array.isArray(value) || value.some((r) => r !== null)) {
            throw new Error("a report for a period that is none of its kind");
          }
          return value;
        },
      },
      run: () =>
        Promise.all([
          q.report({ kind: "daily", period: "2026-12" }),
          q.report({ kind: "monthly", period: "2026-12-19" }),
          q.report({ kind: "monthly", period: "2026-13" }),
          // 2026-12-15 is a Tuesday.
          q.report({ kind: "weekly", period: "2026-12-15" }),
          q.report({ kind: "daily", period: "2999-01-01" }),
        ]),
    },
  ];
  for (const slot of probes.slots) {
    checks.push({
      name: `edition(${slot})`,
      schema: EditionWithSea,
      run: () => q.edition({ slot }),
    });
  }
  for (const day of probes.days) {
    checks.push({
      name: `editionList(${day})`,
      schema: EditionListOfSetting,
      run: () => q.editionList({ day }),
    });
  }
  for (const slug of probes.slugs) {
    checks.push({ name: `topic(${slug})`, schema: TopicLookupSchema, run: () => q.topic(slug) });
  }
  for (const id of probes.groupIds) {
    checks.push({ name: `source(${id})`, schema: SourceDetailSchema, run: () => q.source(id) });
  }
  for (const query of probes.queries) {
    checks.push({
      name: `search(${query})`,
      schema: SearchResultSchema,
      run: () => q.search(query),
    });
  }
  for (const key of probes.shareCards) {
    checks.push({
      name: `shareCard(${JSON.stringify(key)})`,
      schema: ShareCardDataSchema,
      run: () => q.shareCard(key),
    });
  }
  return checks;
}

export function deskContractChecks(q: DeskQueries): ContractCheck[] {
  return [
    { name: "desk.settings()", schema: DeskSettingsSchema, run: () => q.settings() },
    {
      name: "desk.correctionTopics()",
      schema: CorrectionTopicsSchema,
      run: () => q.correctionTopics(),
    },
    { name: "desk.corrections()", schema: DeskCorrectionsSchema, run: () => q.corrections() },
    { name: "desk.scanLog()", schema: ScanLogSchema, run: () => q.scanLog() },
    { name: "desk.mail()", schema: DeskMailSchema, run: () => q.mail() },
  ];
}

/** Probes for a fixture set: every key it has. */
export function fixtureProbes(name: FixtureSetName): ReadProbes {
  const set = RAW_SETS[name];
  const shareCards = Object.keys(set.shareCards).map((key) => {
    const [kind, id, lang] = key.split(":");
    const raw = kind === "topic" ? { kind, slug: id, lang } : { kind, card: id, lang };
    return ShareCardKeySchema.parse(raw);
  });
  return {
    editionDays: set.deskSettings.current.editionDays,
    slots: Object.keys(set.editions),
    days: Object.keys(set.editionLists),
    slugs: Object.keys(set.topics),
    groupIds: Object.keys(set.sourceDetails),
    queries: Object.keys(set.search),
    shareCards,
  };
}
