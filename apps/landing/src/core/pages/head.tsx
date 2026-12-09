/** @jsxImportSource preact */
/**
 * What every landing page adds to the `<head>` (#488): `noindex` until
 * launch, as the site's pages (`apps/web/src/core/pages/head.tsx`), the
 * product's icons, the canonical address and the page in each language.
 */
import type { Language } from "@bd/contracts";
import type { VNode } from "preact";
import { alternates, pathIn } from "../languages.ts";

/** The site's icons (`apps/web/src/core/icon.ts`), served from `/icons/`. */
export const ICON_LINKS = [
  { rel: "icon", href: "/icons/favicon.svg", type: "image/svg+xml" },
  { rel: "icon", href: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
  { rel: "icon", href: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
  { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
  { rel: "manifest", href: "/icons/manifest.webmanifest" },
] as const;

export function landingHead(path: string, lang: Language, origin: string): VNode {
  return (
    <>
      <meta name="robots" content="noindex" />
      <link rel="canonical" href={origin + pathIn(path, lang)} />
      {ICON_LINKS.map((link) => (
        <link key={link.href} {...link} />
      ))}
      {alternates(path, origin).map((l) => (
        <link key={l.hreflang} rel="alternate" hreflang={l.hreflang} href={l.href} />
      ))}
    </>
  );
}
