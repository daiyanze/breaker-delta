/** @jsxImportSource preact */
/**
 * The track record page's overview (#130, boards 06 to 08): the header with
 * the overall score, "Every wave so far" and "How a verdict is made", with
 * the ledger, the overdue tests and the scores by writer between the last
 * two (#131, `ledger.tsx`).
 *
 * The score is the read contract's `score.rate` and nothing else: while it
 * is null the page shows no percentage, and says when the first test comes
 * due instead. Days are counted from the edition's own start, never the
 * clock, in the site's time zone.
 */
import type { Edition, Language, SiteMeta, TrackRecord } from "@bd/contracts";
import { RecordHero, type RecordHeroProps, VerdictSteps, WaveField } from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { API_PREFIX } from "../api.ts";
import type { RouteContext } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { siteFooter } from "./footer.tsx";
import { organizationId, pageLanguages, siteBase } from "./head.tsx";
import { ledgerSections } from "./ledger.tsx";
import { pageMasthead } from "./masthead.tsx";
import { localTime, pageStrip } from "./strip.tsx";
import { stampDate } from "./verdicts.tsx";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Calendar days from `from` to `to` in `timeZone`: 0 on the same day, negative when `to` is past. */
export function daysUntil(from: string, to: string, timeZone: string): number {
  const day = (at: string) => {
    const d = localTime(new Date(at), timeZone);
    return Date.UTC(d.year, d.month - 1, d.day);
  };
  return Math.round((day(to) - day(from)) / DAY_MS);
}

/** Sentences as one paragraph: a space between two, none in Chinese and Japanese. */
const join = (sentences: readonly string[], lang: Language) =>
  sentences.join(lang === "en" ? " " : "");

/** When the first test comes due: the date, and how far off it is when an edition gives the day. */
export function firstDue(
  firstDueAt: string,
  now: string | null,
  lang: Language,
  timeZone: string,
  t: Translate,
): string {
  const date = stampDate(firstDueAt, lang, timeZone);
  if (now === null) return t("verdicts.firstDue", { date });
  const days = daysUntil(now, firstDueAt, timeZone);
  if (days < 0) return t("record.due.past", { date });
  if (days === 0) return t("record.due.today", { date });
  if (days === 1) return t("record.due.tomorrow", { date });
  return t("record.due.days", { date, days });
}

/** The score, or what stands in its place, with its small print. */
export function overallScore(
  record: Pick<TrackRecord, "score" | "registered" | "firstDueAt">,
  now: string | null,
  lang: Language,
  timeZone: string,
  t: Translate,
): Pick<RecordHeroProps, "score" | "none" | "detail"> {
  const { rate, hit, partial, miss, undetermined } = record.score;
  if (rate === null) {
    if (undetermined > 0) return { none: t("record.noRate"), detail: t("record.allUndecided") };
    const none = t("record.none");
    if (record.registered === 0) return { none, detail: t("verdicts.noneRegistered") };
    const { registered, firstDueAt } = record;
    const sentences = [
      t(registered === 1 ? "record.registered.one" : "record.registered.other", {
        count: registered,
      }),
      ...(firstDueAt === null ? [] : [firstDue(firstDueAt, now, lang, timeZone, t)]),
      t("record.until"),
    ];
    return { none, detail: join(sentences, lang) };
  }
  // The rate's own denominator (VerdictMark README): undecided is not in it.
  const decided = hit + partial + miss;
  const sentences = [
    t("record.counts", {
      hits: t(hit === 1 ? "record.hits.one" : "record.hits.other", { count: hit }),
      partial,
      misses: t(miss === 1 ? "record.misses.one" : "record.misses.other", { count: miss }),
    }),
    t("record.half"),
    ...(undetermined === 0
      ? []
      : [
          t(undetermined === 1 ? "record.leftOut.one" : "record.leftOut.other", {
            count: undetermined,
          }),
        ]),
  ];
  return {
    score: {
      value: t("record.rate", { percent: Math.round(rate * 100) }),
      label: t(decided === 1 ? "record.held.one" : "record.held.other", { count: decided }),
    },
    none: t("record.none"),
    detail: join(sentences, lang),
  };
}

function overview(
  record: TrackRecord,
  edition: Edition | null,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
): VNode {
  const count = record.marks.length;
  return (
    <>
      <RecordHero
        title={t("verdicts.name")}
        note={t("record.note", { days: meta.reviewWindowDays })}
        {...overallScore(record, edition?.startsAt ?? null, lang, meta.timeZone, t)}
      />
      <WaveField
        id="waves"
        name={t("record.field.name")}
        {...(count === 0 ? {} : { note: t("record.field.note", { count }) })}
        field={{
          label: t(count === 1 ? "record.field.label.one" : "record.field.label.other", { count }),
          marks: record.marks.map((m) => ({ id: m.predictionId, mark: m.mark })),
          legend: {
            hit: t("mark.hit"),
            partial: t("mark.partial"),
            miss: t("mark.miss"),
            undetermined: t("mark.undetermined"),
            under_review: t("mark.under_review"),
            waiting: t("mark.waiting"),
          },
        }}
        empty={t("record.field.empty")}
      />
      {ledgerSections(record, meta, lang, t)}
      <VerdictSteps
        name={t("record.steps.name")}
        art={t("record.steps.art")}
        steps={[t("record.steps.1"), t("record.steps.2"), t("record.steps.3"), t("record.steps.4")]}
      />
    </>
  );
}

/** The track record data's license (owner, 2026-12-14; #647). */
export const TRACK_RECORD_LICENSE = "https://www.apache.org/licenses/LICENSE-2.0";

export async function recordPage(ctx: RouteContext): Promise<{ document: VNode }> {
  const [meta, edition, record] = await Promise.all([
    ctx.queries.siteMeta(),
    ctx.queries.edition(),
    ctx.queries.trackRecord(),
  ]);
  const t = translator(ctx.lang);
  const title = `${t("nav.record")} · ${meta.siteName}`;
  const description = t("meta.record", { site: meta.siteName });
  const base = siteBase(ctx.url, meta);
  const languages = pageLanguages(ctx, meta, {
    title,
    description,
    // The track record is the site's own data (#647): a dataset, read whole at the read API.
    node: {
      "@type": "Dataset",
      creator: { "@id": organizationId(base) },
      isAccessibleForFree: true,
      // The track record's license (owner, 2026-12-14).
      license: TRACK_RECORD_LICENSE,
      distribution: [
        {
          "@type": "DataDownload",
          encodingFormat: "application/json",
          contentUrl: `${base}${API_PREFIX}/record`,
        },
      ],
    },
  });
  return {
    document: (
      <Document
        lang={ctx.lang}
        skip={t("skip.main")}
        title={title}
        head={languages.head}
        data={languages.data}
      >
        {pageMasthead({
          lang: ctx.lang,
          site: meta,
          here: ctx.url.origin,
          current: "record",
          name: meta.siteName,
          strip: pageStrip(ctx, meta, edition, languages.menu),
        })}
        <main class="page" id={MAIN_ID} tabIndex={-1}>
          {overview(record, edition, meta, ctx.lang, t)}
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
  };
}
