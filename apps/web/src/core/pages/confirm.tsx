/** @jsxImportSource preact */
/**
 * Where the links in the emails land (#148, boards 36 to 38; #145, boards
 * 30 and 31): "You are in." when the confirm link is good, opened the
 * first time or again; "That link has expired." when it is older than 48
 * hours, with a button that sends a new link; "Sent." after that button;
 * and "You are unsubscribed." after the unsubscribe link or the
 * preferences form's "not at all". Each is the site's masthead and footer
 * around a `MailAnswer` of `@bd/ui`, in the page's language.
 *
 * These are renderers only. The routes are `subscribe.ts` (#81): it takes
 * the token, asks the pipeline (the `Subscriptions` port), which checks
 * it, makes the change and says which page to show, and passes what the
 * page says. Nothing here reads a token or writes anything; a form posts
 * the `token` it is given back as a hidden field.
 *
 * No search engine indexes these pages: each sends an `x-robots-tag:
 * noindex` header of its own, and its head has the site's robots `noindex`
 * (`siteHead`). When launch opens the rest of the site to search engines,
 * these pages keep a `noindex` meta: `src/local/confirm.test.ts` fails
 * without it. None is cached, since a page shows the reader's address.
 */
import type { SiteMeta } from "@bd/contracts";
import type { SubscriberView } from "@bd/ports";
import { MailAnswer, type MailAnswerProps } from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { siteFooter } from "./footer.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { pageStrip } from "./strip.tsx";
import { SUBSCRIPTION_UNDO_PATH } from "./subscription.tsx";

/** Where the confirm email's link goes (board 36). */
export const CONFIRM_PATH = "/confirm";
/** Where the expired page's button posts to send a new link. */
export const CONFIRM_AGAIN_PATH = "/confirm/again";
/** Where the confirmed page's button posts to switch to the weekly edition; the emails' weekly link too. */
export const WEEKLY_PATH = "/subscription/weekly";
/** The weekly email's "switch to daily" link (#157). */
export const DAILY_PATH = "/subscription/daily";

/** The link was good: the subscription is recorded (#81). */
export interface Confirmed {
  /** The address the editions go to. */
  address: string;
  /** When the first edition arrives: the mail send time, in the site's time zone. */
  first: { day: "today" | "tomorrow"; time: string };
  /**
   * What the weekly button posts back as `token`. Left out (a confirm link
   * older than 48 hours for an address confirmed already, #81): no button,
   * as an old link is no way into the preferences.
   */
  token?: string;
}

/** The link was older than 48 hours: nothing was subscribed (#81). */
export interface Expired {
  /** What the button posts back as `token`, so #81 can send a new link. */
  token: string;
  /** Where the new link will go, when #81 can say; else the page says "the address you gave". */
  address?: string;
}

/** A new link went out after the expired page's button (#81). */
export interface Sent {
  /** Where it went, when #81 can say. */
  address?: string;
}

/** What every landing page's response carries besides its document. */
const HEADERS = { "x-robots-tag": "noindex", "cache-control": "private, no-store" } as const;

/** The page's title, and the answer's text and buttons, from the site's settings. */
type Answer = (
  meta: SiteMeta,
  t: Translate,
) => { title: string; answer: Omit<MailAnswerProps, "home"> };

async function landing(
  ctx: RouteContext,
  build: Answer,
): Promise<{ document: VNode; headers: Readonly<Record<string, string>> }> {
  const [meta, edition] = await Promise.all([ctx.queries.siteMeta(), ctx.queries.edition()]);
  const t = translator(ctx.lang);
  const { title, answer } = build(meta, t);
  // The site's own description: a landing page is one reader's, so its tags name no address.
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
          <MailAnswer
            {...answer}
            home={{ href: pathIn("/", ctx.lang, meta), text: t("confirm.home") }}
          />
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
    headers: HEADERS,
  };
}

/** "You are in.": board 36, and board 37 on a phone. */
export function confirmedPage(ctx: RouteContext, confirmed: Confirmed) {
  return landing(ctx, (meta, t) => ({
    title: t("confirm.done.title"),
    answer: {
      id: "confirmed",
      title: t("confirm.done.title"),
      heading: t(confirmed.first.day === "today" ? "confirm.done.today" : "confirm.done.tomorrow", {
        time: confirmed.first.time,
      }),
      lead: t("confirm.done.lead", { address: confirmed.address }),
      note: t("confirm.done.note"),
      actions:
        confirmed.token === undefined
          ? []
          : [
              {
                action: pathIn(WEEKLY_PATH, ctx.lang, meta),
                text: t("confirm.done.weekly"),
                fields: { token: confirmed.token },
              },
            ],
      mascot: { mascot: "breaker", pose: "front", label: t("confirm.done.art") },
    },
  }));
}

/** "That link has expired.": board 38, and board 37's layout on a phone. */
export function expiredPage(ctx: RouteContext, expired: Expired) {
  return landing(ctx, (meta, t) => ({
    title: t("confirm.expired.title"),
    answer: {
      id: "expired",
      title: t("confirm.expired.title"),
      heading: t("confirm.expired.heading", { hours: String(meta.pendingDeleteHours) }),
      lead: t("confirm.expired.lead", { hours: String(meta.pendingDeleteHours) }),
      note:
        expired.address === undefined
          ? t("confirm.expired.note.unknown")
          : t("confirm.expired.note", { address: expired.address }),
      actions: [
        {
          action: pathIn(CONFIRM_AGAIN_PATH, ctx.lang, meta),
          text: t("confirm.expired.again"),
          fields: { token: expired.token },
          solid: true,
        },
      ],
      mascot: { mascot: "breaker", pose: "post", label: t("confirm.expired.art") },
    },
  }));
}

/** "Sent.": the expired page after its button. No board draws it. */
export function sentPage(ctx: RouteContext, sent: Sent) {
  return landing(ctx, (meta, t) => ({
    title: t("confirm.sent.title"),
    answer: {
      id: "sent",
      title: t("confirm.sent.title"),
      heading: t("confirm.sent.heading"),
      lead:
        sent.address === undefined
          ? t("confirm.sent.lead.unknown", { hours: String(meta.pendingDeleteHours) })
          : t("confirm.sent.lead", {
              address: sent.address,
              hours: String(meta.pendingDeleteHours),
            }),
      note: t("confirm.sent.note"),
      mascot: { mascot: "breaker", pose: "letter", label: t("confirm.sent.art") },
    },
  }));
}

/**
 * "You are unsubscribed.": boards 30 and 31. A daily reader is offered the
 * weekly edition instead; either can undo, which subscribes them again to
 * the edition they had.
 */
export function unsubscribedPage(ctx: RouteContext, subscriber: SubscriberView) {
  return landing(ctx, (meta, t) => {
    const fields = { token: subscriber.token };
    const daily = subscriber.edition === "daily";
    return {
      title: t("unsub.title"),
      answer: {
        id: "unsubscribed",
        title: t("unsub.title"),
        heading: t("unsub.heading"),
        lead: t("unsub.lead", { address: subscriber.address }),
        note: t(daily ? "unsub.note.daily" : "unsub.note.weekly", {
          day: t(`weekday.${subscriber.weeklyDay % 7}` as "weekday.1"),
        }),
        actions: [
          ...(daily
            ? [{ action: pathIn(WEEKLY_PATH, ctx.lang, meta), text: t("unsub.weekly"), fields }]
            : []),
          {
            action: pathIn(SUBSCRIPTION_UNDO_PATH, ctx.lang, meta),
            text: t(daily ? "unsub.undo.daily" : "unsub.undo.weekly"),
            fields,
          },
        ],
        mascot: { mascot: "breaker", pose: "flying" },
      },
    };
  });
}

/**
 * "This link is incomplete.": the unsubscribe link with no token. The
 * desk's test and preview emails carry it, since no subscriber gets them;
 * a mail client that cut the query off sends it too. Nothing changed, and
 * the page says where the working link is. No board draws it.
 */
export function noTokenPage(ctx: RouteContext) {
  return landing(ctx, (_meta, t) => ({
    title: t("unsub.none.title"),
    answer: {
      id: "no-token",
      title: t("unsub.none.title"),
      heading: t("unsub.none.heading"),
      lead: t("unsub.none.lead"),
      note: t("unsub.none.note"),
      mascot: { mascot: "breaker", pose: "letter", label: t("confirm.sent.art") },
    },
  }));
}
