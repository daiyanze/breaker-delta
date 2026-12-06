/** @jsxImportSource preact */
/**
 * The footer every public page ends with (#111), in the page's language.
 * The subscribe form shows only when the site sends email (`mail.enabled`;
 * #81 hides it when no delivery method is set up) and posts to
 * `/subscribe`, which #81 serves; the form checks the address and shows
 * "Sending…" itself (#145), and #81 passes its answer. Three links go to sections of the about
 * page (board 09: `#height`, `#own`, `#open`), the fourth to the source.
 * The bar ends with links to the privacy policy and the terms (#150, board
 * 48), in the page's language, and with Google Analytics on, the "Cookie
 * choice" link (#155).
 */
import type { SiteMeta } from "@bd/contracts";
import { CHOICE_HREF, Footer } from "@bd/ui/patterns";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext } from "../routes.ts";
import { translator } from "../strings/index.ts";

/** Where Breaker Delta's source is; a copy run by someone else is still this project. */
export const REPOSITORY = "https://github.com/daiyanze/breaker-delta";

/** The text pages the footer's bar links to (`text.tsx`, #150). */
export const PRIVACY_PATH = "/privacy";
export const TERMS_PATH = "/terms";

export function siteFooter(
  ctx: Pick<RouteContext, "lang">,
  meta: Pick<SiteMeta, "languages" | "defaultLanguage" | "mail" | "analytics">,
): VNode {
  const t = translator(ctx.lang);
  const about = (section: string) => `${pathIn("/about", ctx.lang, meta)}#${section}`;
  return (
    <Footer
      {...(meta.mail.enabled
        ? {
            subscribe: {
              action: pathIn("/subscribe", ctx.lang, meta),
              label: t("footer.subscribe"),
              placeholder: t("footer.email"),
              button: t("footer.submit"),
              sending: t("footer.sending"),
              invalid: t("footer.invalid"),
            },
          }
        : {})}
      navLabel={t("footer.nav")}
      links={[
        { href: about("height"), label: t("footer.scoring"), short: t("footer.scoring.short") },
        { href: about("own"), label: t("footer.own"), short: t("footer.own.short") },
        { href: about("open"), label: t("footer.data"), short: t("footer.data.short") },
        { href: REPOSITORY, label: t("footer.github") },
      ]}
      art={t("footer.art")}
      notes={[t("footer.open")]}
      barLinks={[
        { href: pathIn(PRIVACY_PATH, ctx.lang, meta), label: t("footer.privacy") },
        { href: pathIn(TERMS_PATH, ctx.lang, meta), label: t("footer.terms") },
        // With Google Analytics on, the cookie choice bar's link (#155): it
        // names the answer and brings the bar back (`ConsentBar`).
        ...(meta.analytics.googleAnalytics === null
          ? []
          : [{ href: CHOICE_HREF, label: t("consent.link.ask") }]),
      ]}
    />
  );
}
