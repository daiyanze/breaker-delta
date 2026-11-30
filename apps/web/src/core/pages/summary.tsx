/** @jsxImportSource preact */
/**
 * "What happened" on the topic page (#127, boards 03, 04 and 51): the
 * summary in the page's language with what readers need to judge it, or the
 * note in its place.
 *
 * Only a published summary brings model-written text to the page. A
 * withdrawn one is gone from all of it (ADR 0006: a wrong claim must be
 * removable), and its titles are the topic's model-written headlines, so
 * `named` takes those away too. Its corrections and earlier versions are
 * not listed either: a correction may quote what was withdrawn.
 */
import {
  type Language,
  type LocalizedText,
  type SiteMeta,
  type TopicPage,
  UNVERIFIED_WORDING,
} from "@bd/contracts";
import { Band, type SummaryLabel, type WhatHappenedProps } from "@bd/ui/patterns";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import { LANGUAGE_NAMES, type Translate } from "../strings/index.ts";
import { localTime } from "./strip.tsx";

/** The about page's "Who does what?" (board 09's `#who`). */
const WHO_DOES_WHAT = "/about";
const WHO_SECTION = "#who";

type Published = Extract<TopicPage["summary"], { status: "published" }>;

/** The text in `lang`, else in the site's default language, else the first there is. */
function inLanguage<T extends { lang: Language }>(
  texts: readonly T[],
  lang: Language,
  fallback: Language,
): T {
  const of = (l: Language) => texts.find((x) => x.lang === l);
  const found = of(lang) ?? of(fallback) ?? texts[0];
  // The read contracts give every such list at least one entry.
  if (found === undefined) throw new Error("a text in no language");
  return found;
}

/** An instant in the site's time zone, as a sentence has it: "Nov 18 at 09:30". */
function at(instant: string, timeZone: string, t: Translate): string {
  const local = localTime(new Date(instant), timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return t("summary.when", {
    month: t(`month.short.${local.month}`),
    day: local.day,
    time: `${pad(local.hour)}:${pad(local.minute)}`,
  });
}

/**
 * The topic as it may be named: with no published summary, by its first
 * source's own headline alone. The model's headlines are the summary's
 * titles, and its short titles are the model's too.
 */
export function named<T extends Pick<TopicPage, "summary" | "headlines" | "shortTitles">>(
  topic: T,
): T {
  return topic.summary.status === "published"
    ? topic
    : { ...topic, headlines: [], shortTitles: [] };
}

/** "Also in 中文 and 日本語.": every other enabled language the summary is written in. */
function alsoIn(
  summary: Published,
  shown: Language,
  path: string,
  meta: SiteMeta,
  t: Translate,
): WhatHappenedProps["also"] {
  const others = meta.languages.filter(
    (l) => l !== shown && summary.texts.some((x) => x.lang === l),
  );
  if (others.length === 0) return undefined;
  const links = others.flatMap((l, i) => [
    ...(i === 0 ? [] : [t("summary.also.and")]),
    { href: pathIn(path, l, meta), lang: l, text: LANGUAGE_NAMES[l] },
  ]);
  return [t("summary.also"), ...links, t("summary.also.end")];
}

/**
 * The labels, "unverified" first (board 51). The contract's own note for it
 * (`UNVERIFIED_WORDING`) is not used: its second sentence does not hold yet,
 * and the contract says nothing may show it until it does.
 */
function labels(summary: Published, lang: Language, t: Translate): SummaryLabel[] {
  const found: SummaryLabel[] = [];
  if (summary.labels.includes("unverified")) {
    found.push({ kind: "unverified", text: UNVERIFIED_WORDING[lang].label });
  }
  if (summary.labels.includes("source_text_not_read")) {
    found.push({ kind: "unread", text: t("summary.unread.label") });
  }
  return found;
}

/** The section for `topic` in `lang`; `path` is the topic's, without a language. */
export function whatHappened(
  topic: TopicPage,
  path: string,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
): WhatHappenedProps {
  const { summary } = topic;
  const base = { id: "summary", name: t("summary.name") };
  const when = (instant: string) => at(instant, meta.timeZone, t);
  const pick = (texts: readonly LocalizedText[]) => inLanguage(texts, lang, meta.defaultLanguage);

  if (summary.status === "withdrawn") {
    return {
      ...base,
      summary: {
        kind: "withdrawn",
        lead: t("summary.withdrawn", { when: when(summary.withdrawnAt) }),
        text: pick(summary.reason),
      },
    };
  }
  if (summary.status === "none") {
    if (summary.reason === "no_writer") {
      return {
        ...base,
        summary: {
          kind: "none",
          lead: t("summary.noWriter"),
          text: { lang, text: t("summary.noWriter.text") },
        },
      };
    }
    const formed = when(topic.formedAt);
    const text =
      summary.expectedAt === null
        ? t("summary.none.formed", { when: formed })
        : t("summary.none.next", { formed, when: when(summary.expectedAt) });
    return { ...base, summary: { kind: "none", lead: t("summary.none"), text: { lang, text } } };
  }

  const body = inLanguage(summary.texts, lang, meta.defaultLanguage);
  const also = alsoIn(summary, body.lang, path, meta, t);
  const { version } = summary;
  const corrections = [...topic.corrections].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return {
    ...base,
    note: t("summary.note"),
    ...(also === undefined ? {} : { also }),
    summary: {
      kind: "published",
      labels: labels(summary, lang, t),
      ...(summary.labels.includes("unverified") ? { caution: t("summary.unverified") } : {}),
      corrections: corrections.map((c) => ({
        id: c.id,
        title: t("summary.correction", { when: when(c.at) }),
        text: pick(c.texts),
        kept: t("summary.correction.kept"),
      })),
      body: { lang: body.lang, text: body.body },
      version: t(version === 1 ? "summary.version.first" : "summary.version.later", {
        version,
        when: when(summary.publishedAt),
      }),
      reason: pick(summary.reason),
      ...(summary.labels.includes("source_text_not_read") ? { basis: t("summary.unread") } : {}),
      model: {
        text: t(topic.state === "up" ? "summary.model.up" : "summary.model.flat"),
        link: {
          href: pathIn(WHO_DOES_WHAT, lang, meta) + WHO_SECTION,
          text: t("summary.model.link"),
        },
      },
      ...(topic.earlierVersions.length === 0
        ? {}
        : {
            earlier: {
              name: t("summary.earlier", { count: topic.earlierVersions.length }),
              versions: topic.earlierVersions.map((v) => ({
                version: v.version,
                text: t("summary.earlier.version", {
                  version: v.version,
                  when: when(v.publishedAt),
                }),
                reason: pick(v.reason),
                ...(v.corrections === 0
                  ? {}
                  : {
                      corrected:
                        v.corrections === 1
                          ? t("summary.corrected.one")
                          : t("summary.corrected.other", { count: v.corrections }),
                    }),
              })),
            },
          }),
    },
  };
}

/**
 * The echo list a topic with no summary to show still has: the sources' own
 * headlines, each linked to the echo. Bare on purpose, until the clippings
 * (#128) list every topic's echoes here.
 */
export function echoList(topic: TopicPage, t: Translate): VNode | null {
  if (topic.summary.status === "published") return null;
  return (
    <Band id="clippings" name={t("clippings.name")}>
      <ul>
        {topic.clippings.map((echo) => (
          <li key={echo.id}>
            {echo.groupName}:{" "}
            <a href={echo.url} lang={echo.title.lang}>
              {echo.title.text}
            </a>
          </li>
        ))}
      </ul>
    </Band>
  );
}
