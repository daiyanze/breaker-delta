import { afterAll, describe, expect, test } from "bun:test";

// The Worker's edge cache, stood in for: Bun has no `caches`.
const kept = new Map<string, Response>();
const original = (globalThis as { caches?: unknown }).caches;
(globalThis as { caches?: unknown }).caches = {
  open: async () => ({
    match: async (key: string) => kept.get(key)?.clone(),
    put: async (key: string, res: Response) => void kept.set(key, res),
  }),
};
afterAll(() => {
  (globalThis as { caches?: unknown }).caches = original;
});

describe("the Worker (issue 485)", () => {
  test("hands the board cache's write to ctx.waitUntil", async () => {
    const { default: worker } = await import("./worker.ts");
    const waited: Promise<unknown>[] = [];
    const ctx = {
      waitUntil: (p: Promise<unknown>) => void waited.push(p),
      passThroughOnException() {},
    };
    // No site binding: the board is a kept failure, still written to the cache.
    const res = await worker.fetch(new Request("https://example.org/"), {} as never, ctx as never);
    expect(res.status).toBe(200);
    expect(waited.length).toBe(1);
    await Promise.all(waited);
    expect(kept.size).toBe(1);
  });
});
