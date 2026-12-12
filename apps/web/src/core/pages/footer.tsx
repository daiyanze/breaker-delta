/** @jsxImportSource preact */
/**
 * The footer every public page ends with (#111), in the page's language.
 * The subscribe form shows only when the site sends email (`mail.enabled`)
 * and posts to `/subscribe` (`subscribe.ts`, #81); the form checks the
 * address and shows "Sending…" itself (#145), and the page that answers
 * the post passes the answer in `ctx.answer`. The form carries the bot
 * check's two fields (#81): a trap field a person never sees and the time
 * the page was rendered (`since`), and links to the privacy policy in the
 * page's language (#87, folded into #81). Three links go to sections of the about
 * page (board 09: `#height`, `#own`, `#open`), then the docs when the
 * `docsUrl` setting names them (#564), and last the source.
 * The bar starts with the copyright line, "© {year} Breaker Delta" (#519,
 * the year in the site's time zone from the clock at render time, as on the
 * landing page, #487), then the open-source note, and ends with links to
 * the privacy policy and the terms (#150, board 48), in the page's
 * language, and with Google Analytics on, the "Cookie choice" link (#155).
 */
import { type SiteMeta, UPSTREAM_REPOSITORY } from "@bd/contracts";
import {
  CHOICE_HREF,
  Footer,
  type SubscribeAnswer,
  type SubscribeFormProps,
} from "@bd/ui/patterns";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext } from "../routes.ts";
import { translator } from "../strings/index.ts";
import { type Beats, footerBeats } from "./beats.ts";

/**
 * Where Breaker Delta's source is: the project's own repository. The about
 * page's guide and issue links name it; the footer's "GitHub" link follows
 * the `sourceRepository` setting, so a copy that runs changed code can point
 * at its fork.
 */
export const REPOSITORY = UPSTREAM_REPOSITORY;

/** The text pages the footer's bar links to (`text.tsx`, #150). */
export const PRIVACY_PATH = "/privacy";
export const TERMS_PATH = "/terms";

/** The subscribe form's answer to the post this page answers (#81), and the address it kept. */
export interface FooterAnswer {
  answer: SubscribeAnswer;
  value: string;
}

/**
 * The id of the footer's block with the subscribe form: where the masthead's
 * subscribe link jumps to (`masthead.tsx`).
 */
export const SUBSCRIBE_ANCHOR = "subscribe";

/** The year now in the site's time zone, for the copyright line. */
function yearIn(timeZone: string): string {
  return new Intl.DateTimeFormat("en", { timeZone, year: "numeric" }).format(Date.now());
}

/**
 * The subscribe form's texts and fields, for the footer and for the front
 * page's newspaper box (`news-box.tsx`); undefined when the site sends no
 * email. The caller adds the answer, where the form shows one.
 */
export function subscribeForm(
  lang: RouteContext["lang"],
  meta: Pick<SiteMeta, "languages" | "defaultLanguage" | "mail">,
): Omit<SubscribeFormProps, "id"> | undefined {
  if (!meta.mail.enabled) return undefined;
  const t = translator(lang);
  return {
    action: pathIn("/subscribe", lang, meta),
    label: t("footer.subscribe"),
    placeholder: t("footer.email"),
    button: t("footer.submit"),
    sending: t("footer.sending"),
    invalid: t("footer.invalid"),
    // The bot check (#81): when the page was made (unsigned, so it stops
    // only naive bots; set to now on a page from a cache, #554), and a
    // field a person leaves empty.
    since: String(Date.now()),
    trap: t("footer.trap"),
    privacy: {
      href: pathIn(PRIVACY_PATH, lang, meta),
      text: t("footer.privacy.link"),
    },
  };
}

export function siteFooter(
  ctx: Pick<RouteContext, "lang"> & { answer?: FooterAnswer; url?: URL },
  meta: Pick<SiteMeta, "languages" | "defaultLanguage" | "mail" | "analytics" | "timeZone"> &
    Partial<Beats> &
    Partial<Pick<SiteMeta, "docsUrl" | "sourceRepository">>,
): VNode {
  const t = translator(ctx.lang);
  // The project's other beats (#491), this site's own left out by its origin.
  const beats = footerBeats(ctx.lang, meta, ctx.url?.origin);
  const about = (section: string) => `${pathIn("/about", ctx.lang, meta)}#${section}`;
  const form = subscribeForm(ctx.lang, meta);
  return (
    <Footer
      {...(form === undefined
        ? {}
        : {
            anchor: SUBSCRIBE_ANCHOR,
            subscribe: { ...form, ...(ctx.answer === undefined ? {} : ctx.answer) },
          })}
      navLabel={t("footer.nav")}
      links={[
        { href: about("height"), label: t("footer.scoring"), short: t("footer.scoring.short") },
        { href: about("own"), label: t("footer.own"), short: t("footer.own.short") },
        { href: about("open"), label: t("footer.data"), short: t("footer.data.short") },
        // The docs, where the `docsUrl` setting names them (ADR 0028, section 8; #564).
        ...(meta.docsUrl === undefined || meta.docsUrl === ""
          ? []
          : [{ href: meta.docsUrl, label: t("footer.docs") }]),
        // The source, where `sourceRepository` names it; left out, the project's own.
        ...(meta.sourceRepository === ""
          ? []
          : [{ href: meta.sourceRepository ?? REPOSITORY, label: t("footer.github") }]),
      ]}
      art={t("footer.art")}
      notes={[t("footer.copyright", { year: yearIn(meta.timeZone) }), t("footer.open")]}
      barLinks={[
        { href: pathIn(PRIVACY_PATH, ctx.lang, meta), label: t("footer.privacy") },
        { href: pathIn(TERMS_PATH, ctx.lang, meta), label: t("footer.terms") },
        // With Google Analytics on, the cookie choice bar's link (#155): it
        // names the answer and brings the bar back (`ConsentBar`).
        ...(meta.analytics.googleAnalytics === null
          ? []
          : [{ href: CHOICE_HREF, label: t("consent.link.ask") }]),
      ]}
      {...(beats === undefined ? {} : { beats })}
    />
  );
}
