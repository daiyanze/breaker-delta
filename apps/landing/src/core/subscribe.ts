/**
 * The footer's subscribe form (ADR 0026, section 5; #487): it posts to the
 * landing page, which passes it to the chosen beat's pipeline and answers
 * with the front page, the form's answer in its footer, as the site does
 * (`apps/web/src/core/subscribe.ts`). How a beat's pipeline is reached is
 * the adapter's (`Subscribe`): its `SubscriptionsEntrypoint` over a service
 * binding on Cloudflare; locally, the local beat site's own `/subscribe`
 * (owner, 2026-12-10).
 *
 * `POST /signup` (and `/zh-hans/signup`, `/ja/signup`; `/subscribe` is one of
 * the site's old paths, which redirect to the beat): the form's `email`,
 * its trap field `website`, `since`, and with two or more beats `beat`.
 * The answer: `sent` for every valid address (200), `invalid` (400),
 * `failed` when the pipeline refuses (429, its rate limit or mail off) or
 * cannot be reached (503). A post whose `Origin` names another site is
 * refused (403). Every answer is `noindex` and never cached.
 */
import type { Language } from "@bd/contracts";
import type { Beat } from "./beats.ts";

/** Where the footer's form posts, under the page's language prefix. */
export const SIGNUP_PATH = "/signup";

/** What the form sends a beat's pipeline: the port's `SubscribeRequest` (`@bd/ports`). */
export interface SubscribeAsk {
  email: string;
  /** The page's language: the emails' language until the reader changes it. */
  lang: Language;
  /** Who the post counts against for the pipeline's rate limit. */
  client: string;
  /** The trap field, which a person leaves empty. */
  trap: string;
  /** When the page with the form was rendered (epoch ms), or null. */
  since: number | null;
}

/** The pipeline's answer, or null when the beat's pipeline could not be reached. */
export type SubscribeOutcome = "sent" | "invalid" | "refused" | null;

/** How a post reaches a beat's pipeline: the adapter's. */
export type Subscribe = (beat: Beat, ask: SubscribeAsk) => Promise<SubscribeOutcome>;

/** The beats the form can subscribe to: live, with mail on, in the list's order. */
export const mailBeats = (beats: readonly Beat[]): readonly Beat[] =>
  beats.filter((b) => b.live && b.mail);

/** What the footer shows after a post. */
export interface SignupResult {
  outcome: "sent" | "invalid" | "failed";
  /** The address as typed (trimmed when sent). */
  value: string;
  /** The beat the post chose, kept in the select. */
  beat: string;
  status: number;
}

const field = (form: FormData | null, name: string): string => {
  const value = form?.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * The client a post counts against: `CF-Connecting-IP` on Cloudflare (a
 * client cannot set it there); locally the beat site counts its own socket.
 */
const clientOf = (request: Request): string => request.headers.get("cf-connecting-ip") ?? "local";

/** Passes a post of the form to the chosen beat's pipeline. */
export async function signup(
  request: Request,
  lang: Language,
  beats: readonly Beat[],
  subscribe: Subscribe | undefined,
): Promise<SignupResult | Response> {
  const origin = request.headers.get("origin");
  if (origin !== null && origin !== new URL(request.url).origin) {
    return new Response("refused: a form of another site\n", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  const form = await request.formData().catch(() => null);
  const email = field(form, "email");
  const choices = mailBeats(beats);
  const asked = field(form, "beat");
  const beat = asked === "" ? choices[0] : choices.find((b) => b.slug === asked);
  if (beat === undefined) {
    // No beat with mail on, or one the form never offered.
    return { outcome: "failed", value: email, beat: asked, status: asked === "" ? 503 : 400 };
  }
  const since = Number.parseInt(field(form, "since"), 10);
  const outcome =
    subscribe === undefined
      ? null
      : await subscribe(beat, {
          email,
          lang,
          client: clientOf(request),
          trap: field(form, "website"),
          since: Number.isFinite(since) ? since : null,
        }).catch((err: unknown) => {
          // The error's kind, never the address (as `live.ts` logs a board).
          console.warn(
            `[landing] ${beat.slug} subscribe: error ${(err as Error)?.name ?? "unknown"}`,
          );
          return null;
        });
  if (outcome === "sent") return { outcome, value: email.trim(), beat: beat.slug, status: 200 };
  if (outcome === "invalid") return { outcome, value: email, beat: beat.slug, status: 400 };
  return { outcome: "failed", value: email, beat: beat.slug, status: outcome === null ? 503 : 429 };
}
