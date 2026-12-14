/** @jsxImportSource preact */
/**
 * The subscription preferences page (#149, boards 39 and 40): where the
 * "Switch to weekly" and "Switch to daily" links in the emails, and the
 * confirmation page's button, land once the change is made. The site's
 * masthead and footer around a `SubscriptionPrefs` of `@bd/ui`, in the
 * page's language: a yellow notice that says what changed and when the
 * next email arrives, with undo, then the three editions, the emails'
 * language and a save button.
 *
 * A renderer only. The routes are `subscribe.ts` (#81): `WEEKLY_PATH`
 * (the emails' link and the confirmed page's button) and the two the
 * forms post to, `SUBSCRIPTION_PATH` and `SUBSCRIPTION_UNDO_PATH`. They
 * pass the token to the pipeline (the `Subscriptions` port), which makes
 * the change first and says what the page shows; "not at all" leads to the
 * unsubscribed page (`unsubscribedPage` in `confirm.tsx`) instead. Nothing
 * here reads a token or writes anything; both forms post the `token` they
 * are given back as a hidden field, and the save form posts `edition`
 * (`daily`, `weekly` or `none`) and `language`.
 *
 * No search engine indexes it: it sends an `x-robots-tag: noindex` header
 * of its own, and its head has the site's robots `noindex` (`siteHead`).
 * It is never cached, since it shows the reader's address.
 */
import type { Language } from "@bd/contracts";
import { SubscriptionPrefs } from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext } from "../routes.ts";
import { LANGUAGE_NAMES, translator } from "../strings/index.ts";
import { siteFooter } from "./footer.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { pageStrip } from "./strip.tsx";

/** Where the page's save form posts the edition and the language (board 39). */
export const SUBSCRIPTION_PATH = "/subscription";
/** Where the notice's undo button posts. */
export const SUBSCRIPTION_UNDO_PATH = "/subscription/undo";

/** What the route passes once the pipeline has made the change the link asked for. */
export interface Preferences {
  /** The address the editions go to. */
  address: string;
  /** The edition the subscriber gets now, after the change. */
  edition: "daily" | "weekly";
  /** When the next one arrives: today, tomorrow, or on the weekly edition's day. */
  next: "today" | "tomorrow" | "weekday";
  /** The mail send time, in the site's time zone: "08:00". */
  time: string;
  /** The weekly edition's day, 0 Sunday to 6 Saturday. */
  weeklyDay: number;
  /** The emails' language now. */
  language: Language;
  /** What both forms post back as `token`. */
  token: string;
}

/** What the response carries besides its document. */
const HEADERS = { "x-robots-tag": "noindex", "cache-control": "private, no-store" } as const;

/** The preferences page after a change: board 39, and board 40 on a phone. */
export async function subscriptionPage(
  ctx: RouteContext,
  prefs: Preferences,
): Promise<{ document: VNode; headers: Readonly<Record<string, string>> }> {
  const [meta, edition] = await Promise.all([ctx.queries.siteMeta(), ctx.queries.edition()]);
  const t = translator(ctx.lang);
  const fields = { token: prefs.token };
  const time = { time: prefs.time };
  const day = t(`weekday.${prefs.weeklyDay % 7}` as "weekday.1");
  const title = t("prefs.title");
  // The site's own description: this page is one reader's, so its tags name no address or schedule.
  const languages = pageLanguages(ctx, meta, {
    title: `${title} · ${meta.siteName}`,
    description: t("meta.front"),
    index: false,
  });
  return {
    document: (
      <Document
        lang={ctx.lang}
        skip={t("skip.main")}
        title={`${title} · ${meta.siteName}`}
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
          <SubscriptionPrefs
            id="prefs"
            title={title}
            notice={{
              text: t("prefs.notice", {
                changed: t(
                  prefs.edition === "daily" ? "prefs.changed.daily" : "prefs.changed.weekly",
                ),
                next: t(`prefs.next.${prefs.next}`, { ...time, day }),
              }),
              undo: {
                action: pathIn(SUBSCRIPTION_UNDO_PATH, ctx.lang, meta),
                text: t("prefs.undo"),
                fields,
              },
            }}
            heading={t("prefs.heading")}
            note={t("prefs.for", { address: prefs.address })}
            form={{ action: pathIn(SUBSCRIPTION_PATH, ctx.lang, meta), fields }}
            editions={{
              legend: t("prefs.edition"),
              options: [
                { value: "daily", title: t("prefs.daily"), text: t("prefs.daily.text", time) },
                {
                  value: "weekly",
                  title: t("prefs.weekly", { day }),
                  text: t("prefs.weekly.text", time),
                },
                { value: "none", title: t("prefs.none"), text: t("prefs.none.text") },
              ],
              chosen: prefs.edition,
            }}
            language={{
              label: t("prefs.language"),
              // The site's languages, and the reader's own if the site no longer has it.
              options: (Object.keys(LANGUAGE_NAMES) as Language[])
                .filter((l) => meta.languages.includes(l) || l === prefs.language)
                .map((l) => ({ value: l, text: LANGUAGE_NAMES[l], lang: l })),
              chosen: prefs.language,
            }}
            save={t("prefs.save")}
            footnote={t("prefs.footnote")}
            mascot={{ mascot: "breaker", pose: "standing" }}
          />
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
    headers: HEADERS,
  };
}
