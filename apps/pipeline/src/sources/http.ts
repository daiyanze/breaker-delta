/**
 * The one way adapters' URLs are fetched (M1-04): a user agent, a timeout
 * per attempt, and retries with backoff on errors that may pass (network
 * errors, timeouts, 429 and 5xx). Other statuses fail at once.
 *
 * It never throws: every outcome is a `FetchResult`, so one failing URL
 * cannot stop a scan. The budgets are parameters; the scan step reads them
 * from settings (invariant 9).
 */

/**
 * Where a source's operator can find out who is fetching: this instance's
 * site when its `canonicalOrigin` is set, else the project's repository.
 * Never the official site's address, which would point a source at the
 * project for a copy someone else runs.
 */
export function userAgent(canonicalOrigin: string): string {
  return `BreakerDelta/0.1 (+${canonicalOrigin === "" ? PROJECT : canonicalOrigin})`;
}

/** The project's repository: the user agent's contact when no site is set. */
const PROJECT = "https://github.com/daiyanze/breaker-delta";

/** The user agent of a fetch that names no site (tests, the probe's callers). */
export const USER_AGENT = userAgent("");

export interface FetchOptions {
  /** Milliseconds per attempt, including reading the body. */
  timeoutMs: number;
  /** Attempts after the first one. 0 = no retry. */
  retries: number;
  /** Wait before the first retry; doubled before each next one. */
  retryDelayMs: number;
  /** The user agent sent (`userAgent`); left out, `USER_AGENT`. */
  userAgent?: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

export type FetchResult =
  | {
      ok: true;
      url: string;
      status: number;
      contentType: string | null;
      body: string;
      attempts: number;
    }
  | { ok: false; url: string; status: number | null; error: string; attempts: number };

const sleepFor = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Worth another attempt: the source may answer next time. */
function retryable(status: number): boolean {
  return status === 429 || status >= 500;
}

export async function fetchSource(url: string, opts: FetchOptions): Promise<FetchResult> {
  const doFetch = opts.fetch ?? fetch;
  const sleep = opts.sleep ?? sleepFor;
  let attempts = 0;
  let last: { status: number | null; error: string } = { status: null, error: "not fetched" };
  while (attempts <= opts.retries) {
    if (attempts > 0) await sleep(opts.retryDelayMs * 2 ** (attempts - 1));
    attempts++;
    try {
      const res = await doFetch(url, {
        headers: { "user-agent": opts.userAgent ?? USER_AGENT, accept: "*/*" },
        signal: AbortSignal.timeout(opts.timeoutMs),
        redirect: "follow",
      });
      const body = await res.text();
      if (res.ok) {
        const contentType = res.headers.get("content-type");
        return { ok: true, url, status: res.status, contentType, body, attempts };
      }
      last = { status: res.status, error: `HTTP ${res.status}` };
      if (!retryable(res.status)) break;
    } catch (err) {
      last = { status: null, error: err instanceof Error ? err.message : String(err) };
    }
  }
  return { ok: false, url, ...last, attempts };
}
