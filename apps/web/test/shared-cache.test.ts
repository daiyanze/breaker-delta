/**
 * The shared cache's settings on the site (ADR 0027): at 0 the public side
 * forwards nothing, and the shared side does not count searches against the
 * reader's limit a second time.
 */
import { describe, expect, test } from "bun:test";
import type { ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createRateLimiter } from "../src/core/api.ts";
import { createPageCache } from "../src/core/cache.ts";
import { createSite } from "../src/core/site.ts";

const BASE = "https://bd.test";

function withMeta(over: Record<string, number>): ReadQueries {
  const q = createFixtureReadQueries();
  return { ...q, siteMeta: async () => ({ ...(await q.siteMeta()), ...over }) };
}

describe("siteSharedCacheSeconds", () => {
  test("at 0 the public side forwards nothing and renders the page itself", async () => {
    const forwarded: string[] = [];
    const site = createSite(() => withMeta({ siteSharedCacheSeconds: 0 }), {
      forward: async (url) => {
        forwarded.push(url.pathname);
        return new Response("from the shared cache");
      },
    });
    const res = await site.fetch(new Request(`${BASE}/changes`));
    expect(res.status).toBe(200);
    expect(await res.text()).not.toBe("from the shared cache");
    expect(forwarded).toEqual([]);
  });

  test("above 0 the public side forwards the page", async () => {
    const forwarded: string[] = [];
    const site = createSite(() => withMeta({ siteSharedCacheSeconds: 60 }), {
      forward: async (url) => {
        forwarded.push(url.pathname);
        return new Response("from the shared cache", {
          headers: { "cache-control": "max-age=60" },
        });
      },
    });
    const res = await site.fetch(new Request(`${BASE}/changes`));
    expect(await res.text()).toBe("from the shared cache");
    expect(res.headers.get("cache-control")).toBeNull();
    expect(forwarded).toEqual(["/changes"]);
  });
});

describe("the shared side", () => {
  test("does not hold the search page to the reader's limit, which the public side counted", async () => {
    const site = createSite(() => withMeta({ apiRateLimit: 1 }), {
      shared: true,
      api: { limiter: createRateLimiter(() => 0), edge: null },
    });
    for (let i = 0; i < 3; i++) {
      expect((await site.fetch(new Request(`${BASE}/search`))).status).toBe(200);
    }
  });
});

// #554: a cached page's form says when the reader got the page.
describe("the subscribe form's time on a cached page", () => {
  const sinceOf = (html: string) => /name="since" value="(\d+)"/.exec(html)?.[1] ?? null;

  test("a page from the shared cache gets the time it was handed out", async () => {
    // The real footer, as the shared side renders and stores it.
    const stored = createSite(() => withMeta({}), { shared: true });
    const page = await stored.fetch(new Request(`${BASE}/changes`));
    const old = await page.text();
    expect(sinceOf(old)).not.toBeNull();
    const before = Date.now();
    const stale = old.replace(/name="since" value="\d+"/, 'name="since" value="1000"');
    const site = createSite(() => withMeta({ siteSharedCacheSeconds: 3600 }), {
      forward: async () =>
        new Response(stale, { headers: { "content-type": "text/html; charset=utf-8" } }),
    });
    const html = await (await site.fetch(new Request(`${BASE}/changes`))).text();
    expect(Number(sinceOf(html))).toBeGreaterThanOrEqual(before);
    // Nothing else changed.
    expect(html.replace(/name="since" value="\d+"/, "")).toBe(
      stale.replace(/name="since" value="\d+"/, ""),
    );
  });

  test("a page from the isolate's cache does too", async () => {
    let now = 0;
    const cache = createPageCache(() => now);
    const site = createSite(() => withMeta({}), { cache });
    await site.fetch(new Request(`${BASE}/about`));
    now += 30_000;
    await Bun.sleep(5);
    const before = Date.now();
    const html = await (await site.fetch(new Request(`${BASE}/about`))).text();
    expect(Number(sinceOf(html))).toBeGreaterThanOrEqual(before);
  });

  test("the shared side stores the page as rendered", async () => {
    const site = createSite(() => withMeta({}), { shared: true });
    const before = Date.now();
    const html = await (await site.fetch(new Request(`${BASE}/changes`))).text();
    expect(Number(sinceOf(html))).toBeGreaterThanOrEqual(before);
  });
});
