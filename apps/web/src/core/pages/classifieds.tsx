/** @jsxImportSource preact */
/**
 * The front page's classifieds (#124, boards 01 and 02): the echoes the
 * edition lists with one source so far, each linking to its own URL at its
 * source, and the link to the Echoes page.
 *
 * A title is the source's own, word for word, in its own language. A box's
 * time is when the echo was first seen, in the site's time zone, with the
 * day when that is not the edition's. Its icon is the generic one of the
 * source group's category; the read contract has no favicon. A group the
 * source list does not hold gets the newspaper, `kindOf`'s own default.
 *
 * The link's count is every echo of the day (`Echoes.total`), as the Echoes
 * page lists them, not the classifieds' own `total`.
 */
import type { Echoes, Edition, Language, SiteMeta, SourceList } from "@bd/contracts";
import { type ClassifiedEcho, Classifieds, kindOf } from "@bd/ui/patterns";
import type { ComponentChildren, VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { Translate } from "../strings/index.ts";
import { plainTitle } from "./echo-title.ts";
import { localClock } from "./tide.tsx";
import { stampDate } from "./verdicts.tsx";

/** The Echoes page (#135, `echoes.tsx`), at the masthead's path for it (`SECTIONS`). */
export const ECHOES_PATH = "/echoes";

/** The link's text: how many echoes the Echoes page lists. */
export function echoesLinkText(total: number, t: Translate): string {
  if (total === 0) return t("classifieds.link.none");
  return total === 1 ? t("classifieds.link.one") : t("classifieds.link", { count: total });
}

/** An echo's source and the time it was first seen; the day too when it is not `now`'s. */
export function sourceLine(
  echo: { groupName: string; firstSeenAt: string },
  now: string,
  lang: Language,
  timeZone: string,
  t: Translate,
): string {
  const source = echo.groupName;
  const time = localClock(echo.firstSeenAt, timeZone).at;
  const day = new Intl.DateTimeFormat("en-CA", { timeZone });
  if (day.format(Date.parse(echo.firstSeenAt)) === day.format(Date.parse(now))) {
    return t("classifieds.source", { source, time });
  }
  return t("classifieds.source.day", {
    source,
    day: stampDate(echo.firstSeenAt, lang, timeZone),
    time,
  });
}

/** What the band reads besides the edition. */
export interface ClassifiedsReads {
  echoes: () => Promise<Pick<Echoes, "total">>;
  sources: () => Promise<Pick<SourceList, "groups">>;
}

/** The band; `children` (the front page's fixture note) come after the boxes. */
export async function classifiedsBand(
  edition: Edition,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
  reads: ClassifiedsReads,
  children: ComponentChildren,
): Promise<VNode> {
  const [{ total }, { groups }] = await Promise.all([reads.echoes(), reads.sources()]);
  const category = new Map(groups.map((g) => [g.id, g.category]));
  const echoes: ClassifiedEcho[] = edition.classifieds.items.map((echo) => ({
    id: echo.id,
    href: echo.url,
    source: {
      name: sourceLine(echo, edition.startsAt, lang, meta.timeZone, t),
      kind: kindOf(category.get(echo.groupId) ?? "press"),
    },
    title: plainTitle(echo.title),
  }));
  return (
    <Classifieds
      name={t("classifieds.name")}
      note={t("classifieds.note")}
      link={{ href: pathIn(ECHOES_PATH, lang, meta), text: echoesLinkText(total, t) }}
      bottle={t("classifieds.bottle")}
      echoes={echoes}
      seeks={{
        plain: t("classifieds.seeks"),
        sun: t("classifieds.seeks.sun"),
        inverse: t("classifieds.seeks.inverse"),
      }}
      own={{
        href: `${pathIn("/about", lang, meta)}#own`,
        title: { text: t("classifieds.own"), lang },
        text: t("classifieds.own.text"),
      }}
      none={t("classifieds.none")}
    >
      {children}
    </Classifieds>
  );
}
