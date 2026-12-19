/** @jsxImportSource preact */
/**
 * What every landing page adds to the `<head>` (#488, #647): the robots
 * rule, the canonical address and the page in each language at the
 * official address (`LANDING`), the description and share tags, and the
 * product's icons. The page may be indexed only when it is served at
 * `LANDING`, so `workers.dev`, a preview and local mode stay `noindex`.
 */

import { LANGUAGE_TAGS, type Language } from "@bd/contracts";
import type { JsonLd } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { AI_CATALOG_PATH, LLMS_PATH } from "../files.ts";
import { alternates, pathIn } from "../languages.ts";
import { LANDING } from "../links.ts";

/** The site's icons (`apps/web/src/core/icon.ts`), served from `/icons/`. */
export const ICON_LINKS = [
  { rel: "icon", href: "/icons/favicon.svg", type: "image/svg+xml" },
  { rel: "icon", href: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
  { rel: "icon", href: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
  { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
  { rel: "manifest", href: "/icons/manifest.webmanifest" },
] as const;

/** What a page says about itself to search engines and link previews. */
export interface LandingMeta {
  /** The page's `<title>`, also `og:title`. */
  title: string;
  /** One or two sentences on the page (`description`, `og:description`). */
  description: string;
}

export function landingHead(
  path: string,
  lang: Language,
  origin: string,
  meta: LandingMeta,
): VNode {
  const url = LANDING + pathIn(path, lang);
  return (
    <>
      {origin === LANDING ? null : <meta name="robots" content="noindex" />}
      <link rel="canonical" href={url} />
      <meta name="description" content={meta.description} />
      <meta property="og:title" content={meta.title} />
      <meta property="og:description" content={meta.description} />
      <meta property="og:type" content="website" />
      <meta property="og:url" content={url} />
      <meta property="og:site_name" content="Breaker Delta" />
      <meta name="twitter:card" content="summary" />
      {ICON_LINKS.map((link) => (
        <link key={link.href} {...link} />
      ))}
      {alternates(path, LANDING).map((l) => (
        <link key={l.hreflang} rel="alternate" hreflang={l.hreflang} href={l.href} />
      ))}
      {/* For agents (AgentReady AR-READ-06): llms.txt and the AI Catalog. */}
      <link rel="alternate" type="text/markdown" title="llms.txt" href={LLMS_PATH} />
      <link rel="ai-catalog" type="application/ai-catalog+json" href={AI_CATALOG_PATH} />
    </>
  );
}

/** The page's structured data: the product's site, in the page's language. */
export function landingData(path: string, lang: Language, meta: LandingMeta): JsonLd {
  const url = LANDING + pathIn(path, lang);
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${LANDING}/#website`,
    name: "Breaker Delta",
    url,
    headline: meta.title,
    description: meta.description,
    inLanguage: LANGUAGE_TAGS[lang],
  };
}
