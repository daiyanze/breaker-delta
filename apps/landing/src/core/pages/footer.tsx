/** @jsxImportSource preact */
/**
 * The landing page's footer (ADR 0026, section 9; #487): the site's footer
 * (`apps/web/src/core/pages/footer.tsx`), with its columns of links
 * written as absolute addresses on the first live beat (its front page,
 * ranking, sources and feed, the about page and its sections, Privacy and
 * Terms), and the docs and the repository. The
 * bar starts with "© {year} Breaker Delta", the year in UTC from the clock
 * at render time, then "Breaker Delta is open source.".
 *
 * The subscribe form shows when a live beat has mail on (`mailBeats`) and
 * posts to this page (`subscribe.ts`), with the site's bot check (a trap
 * field and the render time); with two or more such beats it carries a
 * beat choice. Its privacy link is the first such beat's privacy page.
 */
import { type Language, SettingsSchema } from "@bd/contracts";
import { Footer, type FooterSubscribe } from "@bd/ui/patterns";
import type { VNode } from "preact";
import type { Beat } from "../beats.ts";
import { pathIn } from "../languages.ts";
import { beatPath, docsIn, REPOSITORY, X_ACCOUNT } from "../links.ts";
import { translator } from "../strings/index.ts";
import { mailBeats, SIGNUP_PATH, type SignupResult } from "../subscribe.ts";
import { NAME } from "./masthead.tsx";

/** The beat's text pages the bar links to (`apps/web/src/core/pages/footer.tsx`). */
export const PRIVACY_PATH = "/privacy";
export const TERMS_PATH = "/terms";
export const ABOUT_PATH = "/about";

export interface FooterContext {
  lang: Language;
  /** The first live beat: where the links go. */
  beat: Beat;
  /** Every beat in the list; the form offers those that are live with mail on. */
  beats: readonly Beat[];
  /** The answer to the post this page answers. */
  result?: SignupResult;
  /** Now, for the copyright year and the bot check's render time. */
  now: number;
}

export function landingFooter(ctx: FooterContext): VNode {
  const { lang, beat } = ctx;
  const t = translator(lang);
  const on = (path: string) => beatPath(beat.origin, path, lang);
  const about = (section: string) => `${on(ABOUT_PATH)}#${section}`;
  const year = new Date(ctx.now).getUTCFullYear();
  const subscribe = form(ctx);
  return (
    <Footer
      {...(subscribe === null ? {} : { subscribe })}
      navLabel={t("footer.nav")}
      brand={{ name: NAME, line: t("landing.tagline") }}
      columns={[
        {
          title: t("footer.col.read"),
          links: [
            { href: on("/"), label: t("nav.front") },
            { href: on("/waves"), label: t("nav.waves") },
            { href: on("/tide"), label: t("nav.tide") },
            { href: on("/sources"), label: t("nav.sources") },
          ],
        },
        {
          title: t("footer.col.subscribe"),
          links: [{ href: on("/feed.xml"), label: t("footer.feed") }],
        },
        {
          title: t("footer.col.data"),
          links: [
            { href: about("open"), label: t("footer.api") },
            { href: about("own"), label: t("footer.own") },
            { href: docsIn(lang), label: t("footer.docs") },
            { href: REPOSITORY, label: t("footer.github") },
          ],
        },
        {
          title: t("footer.col.about"),
          links: [
            { href: on(ABOUT_PATH), label: t("footer.about") },
            { href: about("height"), label: t("footer.scoring") },
            { href: on(PRIVACY_PATH), label: t("footer.privacy") },
            { href: on(TERMS_PATH), label: t("footer.terms") },
          ],
        },
        {
          title: t("footer.col.follow"),
          links: [{ href: X_ACCOUNT, label: t("footer.x") }],
        },
      ]}
      art={t("footer.art")}
      notes={[t("landing.copyright", { year }), t("footer.open")]}
    />
  );
}

function form(ctx: FooterContext): FooterSubscribe | null {
  const choices = mailBeats(ctx.beats);
  const first = choices[0];
  if (first === undefined) return null;
  const { lang, result } = ctx;
  const t = translator(lang);
  return {
    action: pathIn(SIGNUP_PATH, lang),
    label: t("footer.subscribe"),
    placeholder: t("footer.email"),
    button: t("footer.submit"),
    sending: t("footer.sending"),
    invalid: t("footer.invalid"),
    // The bot check (#81): when the page was made, and a field a person leaves empty.
    since: String(ctx.now),
    trap: t("footer.trap"),
    privacy: {
      href: beatPath(first.origin, PRIVACY_PATH, lang),
      text: t("footer.privacy.link"),
    },
    ...(choices.length < 2
      ? {}
      : {
          choice: {
            label: t("landing.subscribe.beat"),
            name: "beat",
            options: choices.map((b) => ({ value: b.slug, label: b.name[lang] })),
            ...(result === undefined ? {} : { value: result.beat }),
          },
        }),
    ...(result === undefined ? {} : { value: result.value, answer: answerOf(result, lang) }),
  };
}

/**
 * The hours a confirmation link works: a beat's `pendingDeleteHours`. The
 * landing page cannot read a beat's settings, so it states the default,
 * which the official beats keep.
 */
const LINK_HOURS = String(SettingsSchema.shape.pendingDeleteHours.parse(undefined));

function answerOf(result: SignupResult, lang: Language): NonNullable<FooterSubscribe["answer"]> {
  const t = translator(lang);
  if (result.outcome === "sent") {
    return {
      kind: "sent",
      title: t("footer.sent.title"),
      text: t("footer.sent.text", { address: result.value, hours: LINK_HOURS }),
      again: { href: pathIn("/", lang), text: t("footer.again") },
    };
  }
  if (result.outcome === "invalid") return { kind: "invalid" };
  return { kind: "failed", text: t("footer.failed"), retry: t("footer.retry") };
}
