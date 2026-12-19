/** @jsxImportSource preact */
/**
 * The front page's newspaper box (front page redesign, 2026-12; `NewsBox`
 * of `@bd/ui`): at the top of the front band's right rail, above the
 * index. Its window names the edition the page shows, with the tallest
 * wave's headline; its slot is the subscribe form, the footer's own texts
 * and fields with the box's button, shown only when the site sends email;
 * its rack holds the newest runs other than the page's, the next run, and
 * the link to the whole newsstand at the foot of the page.
 *
 * On the page that answers a post of the subscribe form (#81), the box
 * shows the answer, not the footer: it is where a reader looks first.
 */
import type { Edition, Language, ReadQueries, SiteMeta } from "@bd/contracts";
import { NewsBox } from "@bd/ui/patterns";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { Translate } from "../strings/index.ts";
import { type FooterAnswer, subscribeForm } from "./footer.tsx";
import { editionPath, lastRuns, NEWSSTAND_ANCHOR, nextEdition, paperOf } from "./newsstand.tsx";

/** Papers in the box's rack. */
export const NEWS_BOX_PAPERS = 3;

/** The id of the box's email field. */
export const NEWS_BOX_FIELD = "news-box-email";

export async function newsBox(
  edition: Pick<Edition, "slot" | "label" | "seaState" | "waveCount" | "formedToday">,
  /** The tallest wave's headline in the page's language; undefined with no wave up. */
  headline: { text: string; lang: string } | undefined,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
  queries: Pick<ReadQueries, "editionList">,
  answer?: FooterAnswer,
  /** Whether this page ends with the newsstand: an edition's own page does, the latest front page does not. */
  stand = true,
): Promise<VNode> {
  // One more than the rack holds: the page's own edition is left out.
  const runs = await lastRuns(queries, NEWS_BOX_PAPERS + 1);
  const newest = runs.at(-1);
  const papers =
    newest === undefined
      ? []
      : runs
          .filter((run) => run.slot !== edition.slot)
          .slice(-NEWS_BOX_PAPERS)
          .reverse()
          .map((run) => paperOf(run, newest, edition.slot, meta, lang, t));
  const form = subscribeForm(lang, meta);
  return (
    <NewsBox
      name={t("newsbox.name")}
      sign={t("newsbox.sign")}
      edition={{
        title: t("newsstand.title", { label: edition.label }),
        ...(headline === undefined ? {} : { headline }),
        facts: t("newsbox.facts", {
          sea: t(`sea.${edition.seaState}`),
          waves: edition.waveCount,
          formed: edition.formedToday,
        }),
      }}
      {...(edition.slot === meta.lastSlot
        ? {}
        : { back: { href: pathIn("/", lang, meta), label: t("newsstand.back") } })}
      {...(form === undefined
        ? {}
        : {
            subscribe: {
              ...form,
              id: NEWS_BOX_FIELD,
              button: t("newsbox.button"),
              art: t("newsbox.art"),
              ...(answer === undefined ? {} : answer),
            },
          })}
      rackLabel={t("newsstand.papers")}
      papers={papers}
      next={nextEdition(meta, t)}
      // The newsstand closes an edition's own page; the latest front page has
      // none (2026-12-19), so from there the link opens that edition's page.
      earlier={{
        href: !stand
          ? `${pathIn(editionPath(edition.slot), lang, meta)}#${NEWSSTAND_ANCHOR}`
          : `#${NEWSSTAND_ANCHOR}`,
        text: t("newsbox.earlier"),
      }}
    />
  );
}
