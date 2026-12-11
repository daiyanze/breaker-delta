/** @jsxImportSource preact */
/**
 * The visit counters on a public page (#155, board 48), placed right after
 * the skip link: the ones switched on with an ID in the desk's Settings,
 * read through `SiteMeta.analytics`. All three are off by default, so a
 * local install loads none until the editor turns one on.
 *
 * - Umami and Plausible set no cookies: their scripts load on every page,
 *   whatever the visitor's browser sends. Their own Do Not Track options
 *   stay off (`data-do-not-track` is not set), as the board says they keep
 *   counting.
 * - Google Analytics sets cookies, so it only gets the cookie choice bar
 *   (`ConsentBar`), which loads it after Allow and never under Do Not Track
 *   or Global Privacy Control. The footer then has a "Cookie choice" link
 *   (`footer.tsx`).
 *
 * The scripts are the hosted ones, Umami Cloud and plausible.io, unless the
 * operator runs their own counter and sets its script (`umamiScriptUrl`,
 * `plausibleScriptUrl`, read through `SiteMeta.counterScripts`). The site
 * then allows that origin in the page's CSP (`counterPolicy`, `site.ts`).
 */
import { PLAUSIBLE_CLOUD_SCRIPT, type SiteMeta, UMAMI_CLOUD_SCRIPT } from "@bd/contracts";
import { ConsentBar } from "@bd/ui/patterns";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext } from "../routes.ts";
import { translator } from "../strings/index.ts";
import { PRIVACY_PATH } from "./footer.tsx";

export const UMAMI_SCRIPT = UMAMI_CLOUD_SCRIPT;
export const PLAUSIBLE_SCRIPT = PLAUSIBLE_CLOUD_SCRIPT;

export function siteAnalytics(
  ctx: Pick<RouteContext, "lang">,
  meta: Pick<SiteMeta, "analytics" | "languages" | "defaultLanguage"> &
    Partial<Pick<SiteMeta, "counterScripts">>,
): VNode | null {
  const { umami, plausible, googleAnalytics } = meta.analytics;
  const scripts = meta.counterScripts ?? { umami: UMAMI_SCRIPT, plausible: PLAUSIBLE_SCRIPT };
  if (umami === null && plausible === null && googleAnalytics === null) return null;
  const t = translator(ctx.lang);
  // The bar names only the other counters that run (#155 review).
  const others = [umami === null ? null : "Umami", plausible === null ? null : "Plausible"].filter(
    (n): n is string => n !== null,
  );
  const why =
    others.length === 2
      ? t("consent.why")
      : others.length === 1
        ? t("consent.why.one", { name: others[0] ?? "" })
        : t("consent.why.none");
  return (
    <>
      {umami === null ? null : <script defer src={scripts.umami} data-website-id={umami} />}
      {plausible === null ? null : <script defer src={scripts.plausible} data-domain={plausible} />}
      {googleAnalytics === null ? null : (
        <ConsentBar
          label={t("consent.label")}
          question={t("consent.question")}
          why={why}
          privacy={{ href: pathIn(PRIVACY_PATH, ctx.lang, meta), label: t("consent.privacy") }}
          allow={t("consent.allow")}
          no={t("consent.no")}
          links={{
            ask: t("consent.link.ask"),
            allowed: t("consent.link.allowed"),
            declined: t("consent.link.declined"),
          }}
          measurementId={googleAnalytics}
        />
      )}
    </>
  );
}
