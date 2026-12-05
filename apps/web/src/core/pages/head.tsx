/** @jsxImportSource preact */
/** What every page of the site adds to the `<head>` after the stylesheet, and its language menu. */
import type { SiteMeta } from "@bd/contracts";
import { LanguageMenu } from "@bd/ui/patterns";
import type { VNode } from "preact";
import { CARD_SIZE, type SiteCardName, siteCardPath } from "../card-path.ts";
import { FEED_PATH } from "../files.ts";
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

/**
 * Sections whose pages show the front page's card: the front page, and the
 * ones board 47 names (Changes, Echoes, Sources, Search). An edition departs
 * from the board: its catch-all ("any page without a card of its own") would
 * give it the About card. Showing the front page's is the agent's choice,
 * left for the owner.
 */
const FRONT_SECTIONS = ["", "edition", "changes", "echoes", "sources", "search"];

/**
 * Which of the site's own cards a page without one of its own shows (#154):
 * the track record's on the track record; the front page's on the front page
 * and on Changes, Echoes, Sources and Search (board 47), and on an edition
 * (the agent's choice, departing from the board's catch-all); About's on every other page, a topic with no card of
 * its own included (board 47: "any page without a card of its own").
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
 * language plus `x-default`, the Atom feed in the page's language (#67),
 * and links to the same page, query included, in each language. No menu when one language is enabled.
 *
 * Where the site has cards (`ctx.cards`), the head names the page's preview
 * image (#154): `card`, the page's own path under `/og/`, or else the site
 * card `siteCardOf` picks, in the page's language. Without cards (a preview
 * with no pipeline) there is none.
 *
 * `title`, when given, is the shared link's title (`og:title`, #69). The
 * topic page passes its own `<title>`, so a preview names the topic, with
 * cards or without.
 */
export function pageLanguages(
  ctx: Pick<RouteContext, "url" | "lang"> & Partial<Pick<RouteContext, "cards">>,
  meta: Pick<SiteMeta, "languages" | "defaultLanguage">,
  card?: string,
  title?: string,
): { head: VNode; menu: VNode | null } {
  const at = locate(ctx.url.pathname, meta);
  const path = (at.kind === "page" ? at.path : at.location) + ctx.url.search;
  const image = card ?? siteCardPath(siteCardOf(at.kind === "page" ? at.path : "/"), ctx.lang);
  const head = (
    <>
      {siteHead(alternates(path, ctx.url.origin, meta))}
      <link
        rel="alternate"
        type="application/atom+xml"
        title={translator(ctx.lang)("changes.filter.wave_formed")}
        href={pathIn(FEED_PATH, ctx.lang, meta)}
      />
      {ctx.cards === true ? cardHead(ctx.url.origin + image) : null}
      {title === undefined ? null : <meta property="og:title" content={title} />}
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
