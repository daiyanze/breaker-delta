/** @jsxImportSource preact */
/**
 * The text pages (#150, boards 41 to 43): `/privacy` and `/terms`, each in
 * every enabled language, on the `TextPage` template. Their text is the
 * string tables' (`privacy.*`, `terms.*`), written for this site: email
 * subscriptions, no accounts, no cookies. The retention periods and the
 * two addresses are the owner's (issue #150). The wording has had no legal
 * review; that is a step for the owner before launch.
 *
 * `UPDATED` is the day the text last changed. "Last updated" shows the
 * later of it and, on `/privacy`, the day one of the values the page states
 * last changed (`SiteMeta.privacyChangedAt`, #467). Change `UPDATED` with
 * the text.
 */
import { type Language, SettingsSchema, type SiteMeta } from "@bd/contracts";
import { type TextBlock, type TextLine, TextPage, type TextSection } from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import type { RouteContext } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { siteFooter } from "./footer.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { pageStrip } from "./strip.tsx";

export { PRIVACY_PATH, TERMS_PATH } from "./footer.tsx";

/** The day both texts were last changed (agent's choice for #150: the day they were written). */
export const UPDATED = "2026-12-06";

/**
 * The retention periods and the bounce limit the page states when it is drawn without the
 * settings (tests): `SettingsSchema`'s defaults. The page itself states the
 * settings' values (#467), so it says what the forget step does.
 */
const KEEP_DEFAULTS = {
  unsubscribedDeleteDays: SettingsSchema.shape.unsubscribedDeleteDays.parse(undefined),
  pendingDeleteHours: SettingsSchema.shape.pendingDeleteHours.parse(undefined),
  mailBouncesToStop: SettingsSchema.shape.mailBouncesToStop.parse(undefined),
  privacyEmail: "",
};

/** A day (`YYYY-MM-DD`) as the page's language writes a date in full: "December 5, 2026". */
export function longDate(day: string, lang: Language): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" }).format(
    Date.parse(`${day}T00:00:00Z`),
  );
}

/** A line with `email` in it as a mail link. */
function mailLine(text: string, email: string): TextLine {
  const at = text.indexOf(email);
  if (at < 0) return text;
  return [
    text.slice(0, at),
    { text: email, href: `mailto:${email}` },
    text.slice(at + email.length),
  ];
}

/** A list item with a bold lead: "**Your email address**, if you subscribe, …". */
const lead = (bold: string, rest: string): TextLine => [{ text: bold, strong: true }, rest];

function section(id: string, heading: string, body: readonly TextBlock[]): TextSection {
  return { id, heading, body };
}

/**
 * The privacy page's sections. With visit counters switched on (#155) it
 * says so, as the page promised it would: what Umami and Plausible count,
 * and that Google Analytics sets cookies only after Allow. Board 41 draws
 * this wording; off by default, the page is as before. The "copies" section
 * names `host`, the address the page is served from (#478, ADR 0026), so a
 * copy run by someone else names its own and a beat names its subdomain.
 */
export function privacySections(
  t: Translate,
  host: string,
  analytics: SiteMeta["analytics"] = { googleAnalytics: null, umami: null, plausible: null },
  keep: Pick<
    SiteMeta,
    "unsubscribedDeleteDays" | "pendingDeleteHours" | "mailBouncesToStop" | "privacyEmail"
  > = KEEP_DEFAULTS,
  /** News images are on (ADR 0031, section 8): hotlinked images tell their publishers the reader's address. */
  newsImages = false,
): TextSection[] {
  const ga = analytics.googleAnalytics !== null;
  const counters = ga || analytics.umami !== null || analytics.plausible !== null;
  return [
    section("keep", t("privacy.keep.heading"), [
      t("privacy.keep.text"),
      {
        list: [
          lead(t("privacy.keep.email.lead"), t("privacy.keep.email")),
          lead(
            t("privacy.keep.mail.lead"),
            t("privacy.keep.mail", { bounces: String(keep.mailBouncesToStop) }),
          ),
          lead(t("privacy.keep.theme.lead"), t("privacy.keep.theme")),
          ...(counters ? [lead(t("privacy.keep.counts.lead"), t("privacy.keep.counts"))] : []),
          lead(t("privacy.keep.logs.lead"), t("privacy.keep.logs")),
        ],
      },
    ]),
    section("not", t("privacy.not.heading"), [
      {
        list: [
          t("privacy.not.ads"),
          t(ga ? "privacy.not.cookiesUnlessAllowed" : "privacy.not.cookies"),
          t("privacy.not.sharing"),
          t("privacy.not.accounts"),
        ],
      },
    ]),
    section("cookies", t("privacy.cookies.heading"), [
      t(
        ga
          ? "privacy.cookies.ga"
          : counters
            ? "privacy.cookies.countersOnly"
            : "privacy.cookies.text",
      ),
    ]),
    section("time", t("privacy.time.heading"), [
      t("privacy.time.text", {
        days: String(keep.unsubscribedDeleteDays),
        hours: String(keep.pendingDeleteHours),
      }),
    ]),
    section("choices", t("privacy.choices.heading"), [
      keep.privacyEmail === ""
        ? t("privacy.choices.noEmail")
        : mailLine(t("privacy.choices.text", { email: keep.privacyEmail }), keep.privacyEmail),
    ]),
    section("others", t("privacy.others.heading"), [
      t("privacy.others.text"),
      ...(newsImages ? [t("privacy.others.images")] : []),
    ]),
    section("copies", t("privacy.copies.heading"), [t("privacy.copies.text", { host })]),
    section("changes", t("privacy.changes.heading"), [t("privacy.changes.text")]),
  ];
}

/**
 * The terms page's sections. `correctionsEmail` is the setting: empty, the
 * corrections section names no address.
 */
export function termsSections(
  t: Translate,
  correctionsEmail = "",
  /** News images are on (ADR 0031, section 6): what they are and how a publisher has one taken down. */
  newsImages = false,
): TextSection[] {
  return [
    section("what", t("terms.what.heading"), [t("terms.what.text")]),
    section("links", t("terms.links.heading"), [t("terms.links.text")]),
    ...(newsImages
      ? [
          section("images", t("terms.images.heading"), [
            correctionsEmail === ""
              ? t("terms.images.noEmail")
              : mailLine(t("terms.images.text", { email: correctionsEmail }), correctionsEmail),
          ]),
        ]
      : []),
    section("accuracy", t("terms.accuracy.heading"), [t("terms.accuracy.text")]),
    section("data", t("terms.data.heading"), [t("terms.data.text")]),
    section("corrections", t("terms.corrections.heading"), [
      correctionsEmail === ""
        ? t("terms.corrections.noEmail")
        : mailLine(t("terms.corrections.text", { email: correctionsEmail }), correctionsEmail),
    ]),
    section("changes", t("terms.changes.heading"), [t("terms.changes.text")]),
  ];
}

/** The day "Last updated" shows: the text's, or a later day a stated setting changed. */
export function updatedDay(changedAt: string | null): string {
  const day = changedAt?.slice(0, 10) ?? "";
  return day > UPDATED ? day : UPDATED;
}

async function textPage(
  ctx: RouteContext,
  page: {
    name: string;
    title: string;
    summary: string;
    sections: readonly TextSection[];
    updated?: string;
  },
  meta: SiteMeta,
): Promise<{ document: VNode }> {
  const updated = page.updated ?? UPDATED;
  const t = translator(ctx.lang);
  const edition = await ctx.queries.edition();
  const title = `${page.name} · ${meta.siteName}`;
  const languages = pageLanguages(ctx, meta, { title, description: page.summary });
  return {
    document: (
      <Document
        lang={ctx.lang}
        skip={t("skip.main")}
        title={title}
        head={languages.head}
        data={languages.data}
      >
        {pageMasthead({
          lang: ctx.lang,
          site: meta,
          here: ctx.url.origin,
          current: null,
          name: meta.siteName,
          strip: pageStrip(ctx, meta, edition, languages.menu),
        })}
        <main class="page" id={MAIN_ID} tabIndex={-1}>
          <TextPage
            title={page.title}
            summary={page.summary}
            updated={{
              label: t("text.updated"),
              date: updated,
              text: longDate(updated, ctx.lang),
            }}
            sections={page.sections}
          />
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
  };
}

export async function privacyPage(ctx: RouteContext): Promise<{ document: VNode }> {
  const t = translator(ctx.lang);
  const meta = await ctx.queries.siteMeta();
  return textPage(
    ctx,
    {
      name: t("privacy.name"),
      title: t("privacy.title"),
      summary: t(meta.analytics.googleAnalytics === null ? "privacy.summary" : "privacy.summaryGa"),
      sections: privacySections(t, ctx.url.host, meta.analytics, meta, meta.newsImages),
      updated: updatedDay(meta.privacyChangedAt),
    },
    meta,
  );
}

export async function termsPage(ctx: RouteContext): Promise<{ document: VNode }> {
  const t = translator(ctx.lang);
  const meta = await ctx.queries.siteMeta();
  return textPage(
    ctx,
    {
      name: t("terms.name"),
      title: t("terms.title"),
      summary: t("terms.summary"),
      sections: termsSections(t, meta.correctionsEmail, meta.newsImages),
    },
    meta,
  );
}
