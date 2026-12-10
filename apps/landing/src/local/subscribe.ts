/**
 * The footer's form locally (ADR 0026, section 5; owner, 2026-12-10,
 * #487): the post is passed to the local beat site's own `/subscribe` (the
 * site `bun run local` starts, which passes it to its pipeline in process),
 * and its answer is read from the status the site gives it
 * (`apps/web/src/core/subscribe.ts`): 200 sent, 400 invalid, 429 refused,
 * anything else, or no answer within the time, could not be reached. The
 * request carries no `Origin`, so the site does not take it for a form of
 * another site; the site counts it against its own socket's client.
 * Redirects are not followed: the site answers a language prefix it does
 * not serve with a redirect, and a followed redirect is a GET that would
 * read as "could not save" after all; any 3xx is "could not be reached".
 *
 * Only a beat on this machine (`localhost`, `127.0.0.1`, `[::1]`) is asked:
 * `bun run landing` points the first live beat at the local site and keeps
 * the others' public origins, and a post from local mode must never put an
 * address on a production list (review on #532).
 */
import type { Beat } from "../core/beats.ts";
import { pathIn } from "../core/languages.ts";
import type { Subscribe, SubscribeOutcome } from "../core/subscribe.ts";

/** The beat site's form route (`SUBSCRIBE_PATH` in `apps/web/src/core/subscribe.ts`). */
export const SITE_SUBSCRIBE_PATH = "/subscribe";
export const SUBSCRIBE_TIMEOUT_MS = 10_000;

export function localSubscribe(
  send: (request: Request) => Promise<Response> = fetch,
  timeoutMs = SUBSCRIBE_TIMEOUT_MS,
): Subscribe {
  return async (beat: Beat, ask) => {
    if (!isLocal(beat.origin)) return null;
    const body = new URLSearchParams({ email: ask.email, website: ask.trap });
    if (ask.since !== null) body.set("since", String(ask.since));
    const res = await send(
      new Request(beat.origin + pathIn(SITE_SUBSCRIBE_PATH, ask.lang), {
        method: "POST",
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      }),
    ).catch(() => null);
    if (res === null) return null;
    // The answer is the site's front page; only its status is read.
    void res.body?.cancel().catch(() => {});
    return outcomeOf(res.status);
  };
}

export function outcomeOf(status: number): SubscribeOutcome {
  if (status === 200) return "sent";
  if (status === 400) return "invalid";
  if (status === 429) return "refused";
  return null;
}

const LOCAL_HOSTS: ReadonlySet<string> = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Whether `origin` is on this machine. */
export const isLocal = (origin: string): boolean => LOCAL_HOSTS.has(new URL(origin).hostname);
