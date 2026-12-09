import { describe, expect, test } from "bun:test";
import type { Edition } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { BEATS } from "../src/core/beats.ts";
import {
  BOARD_PATH,
  BOARD_TTL_MS,
  createBoardReader,
  FAILURE_TTL_MS,
  memoryBoardCache,
  type SiteFetch,
} from "../src/core/live.ts";

const beat = BEATS[0]!;
const fixture = await createFixtureReadQueries("busy").edition();
if (fixture === null) throw new Error("the busy fixture set has a board");
const board = fixture as Edition;

/** A site that answers with `answer`, counting the requests it gets. */
function site(answer: (req: Request) => Response | Promise<Response>) {
  const seen: Request[] = [];
  const fetch: SiteFetch = async (req) => {
    seen.push(req);
    return answer(req);
  };
  return { fetch, seen };
}

function reader(fetch: SiteFetch | null, clock = { t: 0 }, timeoutMs = 50) {
  const logs: string[] = [];
  const read = createBoardReader({
    reach: () => fetch,
    cache: memoryBoardCache(() => clock.t),
    timeoutMs,
    log: (line) => logs.push(line),
  });
  return { read, logs, clock };
}

describe("live figures from the beat's read API (ADR 0026 section 4, issue 481)", () => {
  test("success: the board, read from /api/v1/board on the beat, parsed", async () => {
    const s = site(() => Response.json(board));
    const { read } = reader(s.fetch);
    expect(await read(beat)).toEqual(board);
    expect(s.seen).toHaveLength(1);
    expect(new URL(s.seen[0]!.url).pathname).toBe(BOARD_PATH);
    expect(new URL(s.seen[0]!.url).origin).toBe(beat.origin);
  });

  test("a timeout is null, on time, even when the site ignores the abort", async () => {
    const s = site(() => new Promise<Response>(() => {}));
    const { read, logs } = reader(s.fetch, { t: 0 }, 30);
    const started = performance.now();
    expect(await read(beat)).toBeNull();
    expect(performance.now() - started).toBeLessThan(1_000);
    expect(logs.join("\n")).toContain("timeout");
  });

  test("a body that never finishes is null, on time", async () => {
    const stalled = new ReadableStream({ start: (c) => c.enqueue(new TextEncoder().encode("{")) });
    const { read, logs } = reader(
      site(() => new Response(stalled, { status: 200 })).fetch,
      { t: 0 },
      30,
    );
    const started = performance.now();
    expect(await read(beat)).toBeNull();
    expect(performance.now() - started).toBeLessThan(1_000);
    expect(logs.join("\n")).toContain("timeout");
  });

  test("a cache that fails is a miss when read and not kept when written; the reader never rejects", async () => {
    const s = site(() => Response.json(board));
    const logs: string[] = [];
    const read = createBoardReader({
      reach: () => s.fetch,
      cache: {
        get: () => Promise.reject(new SyntaxError("corrupt entry")),
        put: () => Promise.reject(new TypeError("cache down")),
      },
      log: (line) => logs.push(line),
    });
    expect(await read(beat)).toEqual(board);
    expect(logs.join("\n")).toContain("cache read: error SyntaxError");
    expect(logs.join("\n")).toContain("cache write: error TypeError");
    expect(logs.join("\n")).not.toContain("corrupt entry");
  });

  test("an error status is null, and its body is released", async () => {
    let cancelled = false;
    const body = new ReadableStream({
      cancel: () => {
        cancelled = true;
      },
    });
    const { read } = reader(site(() => new Response(body, { status: 502 })).fetch);
    expect(await read(beat)).toBeNull();
    expect(cancelled).toBe(true);
  });

  test("an error status is null", async () => {
    const { read, logs } = reader(site(() => new Response("down", { status: 500 })).fetch);
    expect(await read(beat)).toBeNull();
    expect(logs.join("\n")).toContain("status 500");
  });

  test("a body the schema refuses, or no JSON at all, is null; the body is never logged", async () => {
    for (const body of [JSON.stringify({ ...board, ranking: "nope" }), "<html>secret</html>"]) {
      const { read, logs } = reader(site(() => new Response(body, { status: 200 })).fetch);
      expect(await read(beat)).toBeNull();
      expect(logs.join("\n")).not.toContain("secret");
    }
  });

  test("a thrown fetch, or no way to reach the site, is null", async () => {
    expect(
      await reader(site(() => Promise.reject(new TypeError("boom"))).fetch).read(beat),
    ).toBeNull();
    expect(await reader(null).read(beat)).toBeNull();
  });

  test("a board is kept 5 minutes, then read again", async () => {
    const s = site(() => Response.json(board));
    const { read, clock } = reader(s.fetch);
    await read(beat);
    clock.t = BOARD_TTL_MS - 1;
    expect(await read(beat)).toEqual(board);
    expect(s.seen).toHaveLength(1);
    clock.t = BOARD_TTL_MS;
    await read(beat);
    expect(s.seen).toHaveLength(2);
  });

  test("a failure is kept 1 minute, so a beat that is down does not hold every page", async () => {
    const s = site(() => new Response("", { status: 503 }));
    const { read, clock } = reader(s.fetch);
    await read(beat);
    clock.t = FAILURE_TTL_MS - 1;
    expect(await read(beat)).toBeNull();
    expect(s.seen).toHaveLength(1);
    clock.t = FAILURE_TTL_MS;
    await read(beat);
    expect(s.seen).toHaveLength(2);
  });

  test("the landing app sets and needs no CORS header", async () => {
    const { Glob } = await import("bun");
    for await (const file of new Glob("src/**/*.{ts,tsx}").scan({ cwd: `${import.meta.dir}/..` })) {
      const text = await Bun.file(`${import.meta.dir}/../${file}`).text();
      expect({ file, cors: /access-control-/i.test(text) }).toEqual({ file, cors: false });
    }
  });
});
