/** @jsxImportSource preact */
/** What every page of the site adds to the `<head>` after the stylesheet, and its language menu. */
import type { SiteMeta } from "@bd/contracts";
import { LanguageMenu } from "@bd/ui/patterns";
import type { VNode } from "preact";
import { CARD_SIZE, type SiteCardName, siteCardPath } from "../card-path.ts";
import { ICON_LINKS } from "../icon.ts";
import { alternates, locate, pathIn } from "../languages.ts";
import type { RouteContext } from "../routes.ts";
import { LANGUAGE_NAMES, translator } from "../strings/index.ts";
import { TRACK_RECORD_PATH } from "./verdicts.tsx";

/** Until launch, no page is indexed; then the icons, then the page in each language. */
export function siteHead(languages: readonly { hreflang: string; href: string }[] = []): VNode {
  return (
    <>
      <meta name="robots" content="noindex" />
      {ICON_LINKS.map((link) => (
        <link key={link.href} {...link} />
      ))}
      {languages.map((l) => (
        <link key={l.hreflang} rel="alternate" hreflang={l.hreflang} href={l.href} />
      ))}
    </>
  );
}

/** Sections whose pages show the front page's card: the board names Changes, Echoes, Sources and Search. */
const FRONT_SECTIONS = ["", "edition", "topic", "changes", "echoes", "sources", "search"];

/**
 * Which of the site's own cards a page without one of its own shows (#154,
 * board 47): the track record's on the track record, the front page's on the
 * front page, an edition, a topic with no card, and Changes, Echoes, Sources
 * and Search; About's on every other page (About, Privacy, Terms).
 */
export function siteCardOf(path: string): SiteCardName {
  if (path === TRACK_RECORD_PATH) return "track_record";
  return FRONT_SECTIONS.includes(path.split("/")[1] ?? "") ? "front" : "about";
}

/** The preview image of a shared link: a landscape card (#129, #154). */
function cardHead(href: string): VNode {
  const { width, height } = CARD_SIZE.landscape;
  return (
    <>
      <meta property="og:image" content={href} />
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content={String(width)} />
      <meta property="og:image:height" content={String(height)} />
      <meta name="twitter:card" content="summary_large_image" />
    </>
  );
}

/**
 * The page's head and language menu (#107): `hreflang` for every enabled
 * language plus `x-default`, and links to the same page, query included,
 * in each language. No menu when one language is enabled.
 *
 * Where the site has cards (`ctx.cards`), the head names the page's preview
 * image (#154): `card`, the page's own path under `/og/`, or else the site
 * card `siteCardOf` picks, in the page's language. Without cards (a preview
 * with no pipeline) there is none.
 */
export function pageLanguages(
  ctx: Pick<RouteContext, "url" | "lang"> & Partial<Pick<RouteContext, "cards">>,
  meta: Pick<SiteMeta, "languages" | "defaultLanguage">,
  card?: string,
): { head: VNode; menu: VNode | null } {
  const at = locate(ctx.url.pathname, meta);
  const path = (at.kind === "page" ? at.path : at.location) + ctx.url.search;
  const image = card ?? siteCardPath(siteCardOf(at.kind === "page" ? at.path : "/"), ctx.lang);
  const head = (
    <>
      {siteHead(alternates(path, ctx.url.origin, meta))}
      {ctx.cards === true ? cardHead(ctx.url.origin + image) : null}
    </>
  );
  if (meta.languages.length < 2) return { head, menu: null };
  const t = translator(ctx.lang);
  const menu = (
    <LanguageMenu
      label={t("language.menu", { language: LANGUAGE_NAMES[ctx.lang] })}
      links={meta.languages.map((lang) => ({
        href: pathIn(path, lang, meta),
        lang,
        name: LANGUAGE_NAMES[lang],
        current: lang === ctx.lang,
      }))}
    />
  );
  return { head, menu };
}
