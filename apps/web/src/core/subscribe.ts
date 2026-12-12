/**
 * The subscription routes (#81): the footer's form, the confirm link, the
 * preferences page's forms and the unsubscribe link. The site only reads:
 * each route passes what it was sent to the pipeline (the `Subscriptions`
 * port, ADR 0010; in process locally) and renders the page the answer
 * names. It never opens the private database, never sees an address but
 * the one the pipeline returns for the reader's own token, and has no way
 * to list or look one up (issue #81's first criterion).
 *
 * - `POST /subscribe`: the form's `email`, its trap field `website` and
 *   `since`, and the client's address for the rate limit. The answer is the
 *   front page with the form's answer in the footer: `sent` for every
 *   valid address (200, the same for a new, pending or confirmed one),
 *   `invalid` (400), or `failed` when over the rate limit (429) or when
 *   there is no pipeline to ask (503).
 * - `GET /confirm?token=`: confirmed, expired or not found.
 *   `POST /confirm/again`: the expired page's button.
 * - `GET /subscription/daily?token=`: the weekly email's link, as weekly's.
 * - `GET /subscription/weekly?token=` (an email's link, which only
 *   switches a subscription that is on now: a link scanner's GET must not
 *   subscribe an unsubscribed reader again) and `POST` (the confirmed or the
 *   unsubscribed page's button, which may); `POST /subscription` (edition, language);
 *   `POST /subscription/undo`: the preferences page, or the unsubscribed
 *   page after "not at all".
 * - `GET /unsubscribe?token=`: unsubscribes at once, with no second step;
 *   `POST` too (RFC 8058's one-click `List-Unsubscribe-Post`), with the
 *   token in the body or the query.
 *
 * A token the pipeline did not issue changes nothing and is the not-found
 * page, with no address. Every answer is `noindex` and never cached. A POST
 * whose `Origin` names another site is refused (403), except the one-click
 * unsubscribe, which a mail provider sends from its own servers.
 */
import { LanguageSchema } from "@bd/contracts";
import type { SubscriptionResult, Subscriptions } from "@bd/ports";
import type { Connection } from "./desk/serve.ts";
import { pathIn } from "./languages.ts";
import {
  CONFIRM_AGAIN_PATH,
  CONFIRM_PATH,
  confirmedPage,
  DAILY_PATH,
  expiredPage,
  noTokenPage,
  sentPage,
  unsubscribedPage,
  WEEKLY_PATH,
} from "./pages/confirm.tsx";
import type { FooterAnswer } from "./pages/footer.tsx";
import { frontPage } from "./pages/front.tsx";
import {
  SUBSCRIPTION_PATH,
  SUBSCRIPTION_UNDO_PATH,
  subscriptionPage,
} from "./pages/subscription.tsx";
import { type RouteContext, type RouteResult, respond } from "./routes.ts";
import { translator } from "./strings/index.ts";

/** Where the footer's form posts. */
export const SUBSCRIBE_PATH = "/subscribe";
/** Where an email's unsubscribe link goes (and its one-click POST). */
export const UNSUBSCRIBE_PATH = "/unsubscribe";

const PATHS: ReadonlySet<string> = new Set([
  SUBSCRIBE_PATH,
  CONFIRM_PATH,
  CONFIRM_AGAIN_PATH,
  WEEKLY_PATH,
  DAILY_PATH,
  SUBSCRIPTION_PATH,
  SUBSCRIPTION_UNDO_PATH,
  UNSUBSCRIBE_PATH,
]);

/** Whether a page path (no language prefix) is one of the subscription routes. */
export const isSubscriptionPath = (path: string): boolean => PATHS.has(path);

/** What every answer carries: one reader's page, so never indexed and never cached. */
const HEADERS = { "x-robots-tag": "noindex", "cache-control": "private, no-store" } as const;

function withHeaders(res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [name, value] of Object.entries(HEADERS)) headers.set(name, value);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

const field = (form: FormData | null, name: string): string => {
  const value = form?.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * The client a post counts against for the rate limit: the socket's address
 * locally, `CF-Connecting-IP` on Cloudflare (a client cannot set it there).
 */
function clientOf(request: Request, connection: Connection): string {
  return connection.address ?? request.headers.get("cf-connecting-ip") ?? "unknown";
}

export interface SubscriptionRequest {
  /** The page's context; `ctx.url.pathname` may carry a language prefix. */
  ctx: RouteContext;
  /** The path without its language prefix. */
  path: string;
  subscriptions: Subscriptions | null;
  connection: Connection;
  /** The site's not-found page, for a token the pipeline did not issue. */
  missing: () => Promise<Response>;
}

export async function serveSubscription(req: SubscriptionRequest): Promise<Response> {
  return withHeaders(await route(req));
}

async function route({
  ctx,
  path,
  subscriptions,
  connection,
  missing,
}: SubscriptionRequest): Promise<Response> {
  const { request, url } = ctx;
  const method = request.method;
  const posting = method === "POST";
  // Not HEAD: a link checker's HEAD must not confirm or unsubscribe anyone.
  if (!posting && method !== "GET") return missing();
  const origin = request.headers.get("origin");
  if (posting && path !== UNSUBSCRIBE_PATH && origin !== null && origin !== url.origin) {
    return new Response("refused: a form of another site\n", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  const form = posting ? await request.formData().catch(() => null) : null;

  if (path === SUBSCRIBE_PATH) {
    if (!posting) return missing();
    return answerForm(ctx, form, subscriptions, clientOf(request, connection));
  }

  // Every other route takes a token: from the query on a GET (an email's
  // link), from the form on a POST; the one-click POST may keep it in the query.
  const token =
    (posting ? field(form, "token") : "") ||
    (!posting || path === UNSUBSCRIBE_PATH ? (url.searchParams.get("token") ?? "") : "");
  // An unsubscribe link with no token (a desk test or preview email, or a
  // link cut short) says so, rather than the bare not-found page.
  if (token === "" && !posting && path === UNSUBSCRIBE_PATH) {
    return respond({ ...(await noTokenPage(ctx)), status: 404 });
  }
  if (subscriptions === null || token === "") return missing();

  const page = async (result: SubscriptionResult): Promise<Response> => {
    if (result.kind === "invalid") return missing();
    if (result.kind === "unsubscribed") {
      return respond(await unsubscribedPage(ctx, result.subscriber));
    }
    const s = result.subscriber;
    const language = LanguageSchema.safeParse(s.language);
    return respond(
      await subscriptionPage(ctx, {
        address: s.address,
        edition: s.edition,
        next: s.next,
        time: s.time,
        weeklyDay: s.weeklyDay,
        language: language.success ? language.data : ctx.lang,
        token: s.token,
      }),
    );
  };

  switch (path) {
    case CONFIRM_PATH: {
      if (posting) return missing();
      const result = await subscriptions.confirm(token);
      if (result.kind === "confirmed") {
        return respond(
          await confirmedPage(ctx, {
            address: result.subscriber.address,
            first: result.first,
            token: result.subscriber.token,
          }),
        );
      }
      if (result.kind === "already") {
        // An old link of a confirmed address: the page, with no token.
        return respond(await confirmedPage(ctx, { address: result.address, first: result.first }));
      }
      if (result.kind === "expired") {
        return respond(await expiredPage(ctx, { token: result.token, address: result.address }));
      }
      return missing();
    }
    case CONFIRM_AGAIN_PATH: {
      if (!posting) return missing();
      const result = await subscriptions.confirmAgain(token);
      // The new link is not mailed yet: sending is #82's.
      if (result.kind === "sent") return respond(await sentPage(ctx, { address: result.address }));
      return missing();
    }
    case WEEKLY_PATH:
      return page(await subscriptions.weekly(token, posting ? "button" : "link"));
    case DAILY_PATH:
      return page(await subscriptions.daily(token, posting ? "button" : "link"));
    case SUBSCRIPTION_PATH:
      if (!posting) return missing();
      return page(
        await subscriptions.save(token, {
          edition: field(form, "edition"),
          language: field(form, "language"),
        }),
      );
    case SUBSCRIPTION_UNDO_PATH:
      if (!posting) return missing();
      return page(await subscriptions.undo(token));
    case UNSUBSCRIBE_PATH:
      return page(await subscriptions.unsubscribe(token));
    default:
      return missing();
  }
}

/** The front page, with the form's answer in its footer. */
async function answerForm(
  ctx: RouteContext,
  form: FormData | null,
  subscriptions: Subscriptions | null,
  client: string,
): Promise<Response> {
  const t = translator(ctx.lang);
  const email = field(form, "email");
  const since = Number.parseInt(field(form, "since"), 10);
  const result =
    subscriptions === null
      ? null
      : await subscriptions.subscribe({
          email,
          lang: ctx.lang,
          client,
          trap: field(form, "website"),
          since: Number.isFinite(since) ? since : null,
        });
  const meta = await ctx.queries.siteMeta();
  const front = pathIn("/", ctx.lang, meta);
  let answer: FooterAnswer;
  let status: number;
  if (result?.kind === "sent") {
    answer = {
      value: email.trim(),
      answer: {
        kind: "sent",
        title: t("footer.sent.title"),
        text: t("footer.sent.text", {
          address: email.trim(),
          hours: String(meta.pendingDeleteHours),
        }),
        again: { href: front, text: t("footer.again") },
      },
    };
    status = 200;
  } else if (result?.kind === "invalid") {
    answer = { value: email, answer: { kind: "invalid" } };
    status = 400;
  } else {
    answer = {
      value: email,
      answer: { kind: "failed", text: t("footer.failed"), retry: t("footer.retry") },
    };
    status = result === null ? 503 : 429;
  }
  // The front page in the form's language, as if it were asked for.
  const url = new URL(front, ctx.url);
  const page: RouteResult = await frontPage({
    ...ctx,
    url,
    request: new Request(url),
    params: {},
    answer,
  });
  return respond(page instanceof Response ? page : { ...page, status });
}
