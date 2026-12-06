/** The traffic drill's helpers (#98): the mix it sends and what it counts. */
import { describe, expect, test } from "bun:test";
import type { Database } from "@bd/ports";
import { createPageCache } from "../src/core/cache.ts";
import { countingCache, countingDatabase, EXPECT, trafficMix } from "./drill.ts";

describe("the traffic drill", () => {
  test("the mix is mostly the front page, then topics, then the steady pages", () => {
    const mix = trafficMix(400, ["/topic/a", "/topic/b"]);
    expect(mix).toHaveLength(400);
    const share = (p: (s: string) => boolean) => mix.filter(p).length / mix.length;
    expect(share((s) => s === "/")).toBe(0.4);
    expect(share((s) => s.startsWith("/topic/"))).toBe(0.3);
    expect(new Set(mix.filter((s) => s !== "/" && !s.startsWith("/topic/")))).toEqual(
      new Set(["/changes", "/record", "/about", "/ja", "/zh"]),
    );
  });

  test("with no topics every topic request goes to the front page", () => {
    expect(new Set(trafficMix(20, []))).toEqual(new Set(["/"]));
  });

  test("counts reads, not writes", async () => {
    const counts = { reads: 0 };
    const inner: Database = {
      all: async () => [],
      values: async () => [],
      first: async () => null,
      run: async () => ({ changes: 0 }),
      batch: async () => {},
    };
    const db = countingDatabase(inner, counts);
    await db.all("SELECT 1");
    await db.values("SELECT 1");
    await db.first("SELECT 1");
    await db.run("UPDATE x SET y = 1");
    expect(counts.reads).toBe(3);
  });

  test("counts cache lookups and hits", async () => {
    const counts = { gets: 0, hits: 0 };
    const cache = countingCache(createPageCache(), counts);
    expect(cache.get("k", 60_000)).toBeNull();
    await cache.put("k", new Response("x", { headers: { "cache-tag": "board" } }), 60_000);
    expect(cache.get("k", 60_000)).not.toBeNull();
    expect(counts).toEqual({ gets: 2, hits: 1 });
  });

  test("the expectation leaves room above a cached page's reads", () => {
    expect(EXPECT.minHitRatio).toBeGreaterThanOrEqual(0.8);
    expect(EXPECT.maxReadsPerPage).toBeGreaterThan(4);
  });
});
