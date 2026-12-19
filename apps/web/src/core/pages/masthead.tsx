/** @jsxImportSource preact */
/**
 * The masthead every public page opens with (#110): the `Masthead` of
 * `@bd/ui`, filled from the string tables in the page's language, each
 * section's link in that language too. Pages that are not built yet are
 * linked already, at the paths their issues will serve them on. A page with
 * the date strip (#109) puts it first in the same header. Before it come the
 * visit counters switched on, and the cookie choice bar (#155).
 *
 * It is the one-row masthead (`bar`; front page redesign, 2026-12): the
 * navigation and a subscribe link sit in the wordmark's row. The link jumps
 * to the footer's form on the same page, so it shows only where the site
 * sends email, as the form does.
 */
import type { Language, SiteMeta } from "@bd/contracts";
import { Masthead } from "@bd/ui/patterns";
import type { ComponentChildren, VNode } from "preact";
import { type Languages, pathIn } from "../languages.ts";
import { LOCAL_NAMES, type StringKey, translator } from "../strings/index.ts";
import { siteAnalytics } from "./analytics.tsx";
import { type Beats, beatMenu } from "./beats.ts";
import { SUBSCRIBE_ANCHOR } from "./footer.tsx";
import type { PageStrip } from "./strip.tsx";
import { TIDE_PATH } from "./tide.tsx";
import { WAVES_PATH } from "./waves-path.ts";

/** The site's sections, in the masthead's order. */
export const SECTIONS = [
  { section: "front", path: "/", label: "nav.front" },
  { section: "waves", path: WAVES_PATH, label: "nav.waves" },
  { section: "tide", path: TIDE_PATH, label: "nav.tide" },
  { section: "sources", path: "/sources", label: "nav.sources" },
  { section: "about", path: "/about", label: "nav.about" },
] as const satisfies readonly { section: string; path: string; label: StringKey }[];

export type Section = (typeof SECTIONS)[number]["section"];

export interface MastheadOptions {
  lang: Language;
  /**
   * The site's languages, which set each link's path; the placeholder has
   * none. With its visit counters (#155), they come first, right after the
   * skip link (`analytics.tsx`).
   */
  site?: Languages & { analytics?: SiteMeta["analytics"] } & Partial<Beats> &
    Partial<Pick<SiteMeta, "mail">>;
  /**
   * This site's origin, the request's: it marks this site's own beat in the
   * beat menu (#491). The menu shows when `site` lists another beat.
   */
  here?: string;
  /** The section the page belongs to, marked in the navigation. */
  current: Section | null;
  /** The wordmark: the site's name. */
  name: string;
  /** The wordmark is the page's heading: the front page's. It also gets the line saying what the site is (#66). */
  heading?: boolean;
  /**
   * That line, with this site's numbers (`whatItIs`, #647); left out, the
   * general one (the placeholder, which has no settings).
   */
  tagline?: string;
  /**
   * The language menu and the theme switch, for a page without the date
   * strip. A page with the strip passes them to it and leaves this out, so
   * each control is on the page once.
   */
  tools?: ComponentChildren;
  /**
   * The edition and the tools (`pageStrip`): in the masthead's row since
   * 2026-12-19, where the date strip (#109) stood above it before.
   */
  strip?: PageStrip;
}

export function pageMasthead(o: MastheadOptions): VNode {
  const t = translator(o.lang);
  const path = (p: string) => (o.site === undefined ? p : pathIn(p, o.lang, o.site));
  const analytics = o.site?.analytics;
  const menu = beatMenu(o.lang, o.site, o.here);
  const counters =
    o.site === undefined || analytics === undefined
      ? null
      : siteAnalytics({ lang: o.lang }, { ...o.site, analytics });
  return (
    <>
      {counters}
      <header class="page">
        <Masthead
          home={path("/")}
          name={o.name}
          {...(LOCAL_NAMES[o.lang] === undefined ? {} : { localName: LOCAL_NAMES[o.lang] })}
          navLabel={t("nav.label")}
          sectionsLabel={t("nav.sections")}
          links={SECTIONS.map((s) => ({
            href: path(s.path),
            label: t(s.label),
            current: s.section === o.current,
          }))}
          heading={o.heading === true}
          {...(o.heading === true ? { tagline: o.tagline ?? t("masthead.tagline") } : {})}
          tools={o.strip?.tools ?? o.tools}
          {...(o.strip === undefined ? {} : { edition: o.strip.edition })}
          bar
          {...(o.site?.mail?.enabled === true
            ? { action: { href: `#${SUBSCRIBE_ANCHOR}`, label: t("masthead.subscribe") } }
            : {})}
          {...(menu === undefined ? {} : { beats: menu })}
        />
      </header>
    </>
  );
}
