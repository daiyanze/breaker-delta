/**
 * The live figures of a beat (ADR 0026, section 4): its board, read from
 * the beat's public read API, `GET /api/v1/board` (`Edition`). Never from
 * the browser: `bd-web` sends no CORS headers and keeps not sending them.
 * How the request travels is the adapter's (`SiteFetch`): a service binding
 * on Cloudflare, HTTP to the local site locally.
 *
 * A board is kept 5 minutes. On a timeout (3 seconds), an error status, a
 * body that is not JSON or one the schema refuses, the answer is `null`:
 * the page shows no figures and renders as usual. A failure is kept 1
 * minute (the agent's choice, not in the ADR), so a beat that is down does
 * not hold every page for the timeout. A cache that fails counts as a miss
 * when read and as not kept when written: the reader itself never rejects.
 * Given `background` (the Worker's `waitUntil`), the cache write runs after
 * the answer instead of before it.
 */
import { type Edition, EditionSchema } from "@bd/contracts";
import type { Beat } from "./beats.ts";

export const BOARD_PATH = "/api/v1/board";
export const BOARD_TIMEOUT_MS = 3_000;
export const BOARD_TTL_MS = 5 * 60_000;
export const FAILURE_TTL_MS = 60_000;

/** How a request reaches a beat's site. */
export type SiteFetch = (request: Request) => Promise<Response>;

/** Where kept boards live: in memory locally, the edge cache on Cloudflare. */
export interface BoardCache {
  /** The kept answer for `slug`: a board, `null` (a kept failure), or `undefined` (nothing kept). */
  get(slug: string): Promise<Edition | null | undefined>;
  put(slug: string, board: Edition | null, ttlMs: number): Promise<void>;
}

export interface BoardReaderOptions {
  /** How each beat's site is reached; `null` when it cannot be (no binding). */
  reach: (beat: Beat) => SiteFetch | null;
  cache: BoardCache;
  timeoutMs?: number;
  /** Where to log a failure: its kind, never a body. */
  log?: (line: string) => void;
}

/** Runs work after the answer is sent: the Worker's `ctx.waitUntil`. */
export type Background = (work: Promise<unknown>) => void;

export type BoardReader = (beat: Beat, background?: Background) => Promise<Edition | null>;

export function createBoardReader(options: BoardReaderOptions): BoardReader {
  const timeoutMs = options.timeoutMs ?? BOARD_TIMEOUT_MS;
  const log = options.log ?? (() => {});
  return async (beat, background) => {
    const kept = await options.cache.get(beat.slug).catch((err: unknown) => {
      log(`[landing] ${beat.slug} board cache read: error ${(err as Error)?.name ?? "unknown"}`);
      return undefined;
    });
    if (kept !== undefined) return kept;
    const board = await fetchBoard(beat, options.reach(beat), timeoutMs, log);
    const write = options.cache
      .put(beat.slug, board, board === null ? FAILURE_TTL_MS : BOARD_TTL_MS)
      .catch((err: unknown) => {
        log(`[landing] ${beat.slug} board cache write: error ${(err as Error)?.name ?? "unknown"}`);
      });
    if (background === undefined) await write;
    else background(write);
    return board;
  };
}

async function fetchBoard(
  beat: Beat,
  reach: SiteFetch | null,
  timeoutMs: number,
  log: (line: string) => void,
): Promise<Edition | null> {
  const fail = (why: string) => {
    log(`[landing] ${beat.slug} board: ${why}`);
    return null;
  };
  if (reach === null) return fail("no way to reach the site");
  const signal = AbortSignal.timeout(timeoutMs);
  let res: Response | undefined;
  // A body we do not read holds a connection until it is collected.
  const release = () => void res?.body?.cancel().catch(() => {});
  try {
    const request = new Request(beat.origin + BOARD_PATH, {
      headers: { accept: "application/json" },
      signal,
    });
    res = await Promise.race([reach(request), aborted(signal)]);
    if (!res.ok) {
      release();
      return fail(`status ${res.status}`);
    }
    const parsed = EditionSchema.safeParse(await Promise.race([res.json(), aborted(signal)]));
    return parsed.success ? parsed.data : fail("body refused by the schema");
  } catch (err) {
    release();
    return fail(signal.aborted ? "timeout" : `error ${(err as Error).name}`);
  }
}

/** Rejects when `signal` aborts: a fetch that ignores the signal still ends on time. */
function aborted(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}

/** A cache in this process's memory, on `now` (local mode, and tests). */
export function memoryBoardCache(now: () => number = () => Date.now()): BoardCache {
  const kept = new Map<string, { board: Edition | null; until: number }>();
  return {
    async get(slug) {
      const entry = kept.get(slug);
      if (entry === undefined || entry.until <= now()) return undefined;
      return entry.board;
    },
    async put(slug, board, ttlMs) {
      kept.set(slug, { board, until: now() + ttlMs });
    },
  };
}
