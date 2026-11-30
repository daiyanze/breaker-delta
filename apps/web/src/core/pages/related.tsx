/** @jsxImportSource preact */
/**
 * The topic page's "Also up right now" band (#128, boards 03 and 04): the
 * topic's related waves that are up, in the order the read model gives them.
 * A related wave does not say when it formed, so the edition's ranking does:
 * one the ranking does not list has no "New today", no red number, and no
 * line at all when it has no change either.
 *
 * On the page of a topic with no summary yet the waves go by their sources'
 * own headlines: board 51, "No model-written text anywhere on the page". On
 * any other page they have their own headlines. A `TopicRef` does not say
 * whether its topic's summary was withdrawn, so this cannot tell; the query
 * layer (#57) has to give such a topic no headlines.
 */
import type { Edition, Language, SiteMeta, TopicPage, TopicRef } from "@bd/contracts";
import { type RelatedWave, RelatedWaves } from "@bd/ui/patterns";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { Translate } from "../strings/index.ts";
import { change, headline } from "./front.tsx";

/** When a wave formed, counted from the edition's day. */
type Formed = (formedAt: string) => "today" | "yesterday" | "earlier";

function wave(
  ref: TopicRef,
  title: RelatedWave["title"],
  edition: Edition | null,
  formedOn: Formed,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
): RelatedWave {
  const row = edition?.ranking.find((r) => r.slug === ref.slug);
  const formed = row === undefined ? null : formedOn(row.formedAt);
  const { delta, fading } = change(ref, formed ?? "earlier", t);
  return {
    href: pathIn(`/topic/${ref.slug}`, lang, meta),
    title,
    height: ref.height,
    formedToday: formed === "today",
    fading,
    ...(ref.change24h === null && formed === null ? {} : { delta }),
  };
}

/** The band; null when no related wave is up. */
export function relatedBand(
  topic: Pick<TopicPage, "slug" | "related" | "summary">,
  edition: Edition | null,
  formedOn: Formed,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
): VNode | null {
  const up = topic.related.filter((r) => r.state === "up" && r.slug !== topic.slug);
  if (up.length === 0) return null;
  const title = (r: TopicRef) =>
    topic.summary.status === "none" ? r.sourceHeadline : headline(r, lang);
  return (
    <RelatedWaves
      id="related"
      name={t("related.name")}
      link={{ href: pathIn("/", lang, meta), text: t("related.link") }}
      waves={up.map((r) => wave(r, title(r), edition, formedOn, meta, lang, t))}
    />
  );
}
