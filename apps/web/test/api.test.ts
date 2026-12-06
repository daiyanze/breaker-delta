/**
 * The public read-only API (#68): the four read models it serves pass the
 * same contract checks as the query layer behind it (#162), it has no write
 * endpoint, and a client past the rate gets a 429.
 */
import { describe, expect, test } from "bun:test";
import { type ReadQueries, SettingsSchema } from "@bd/contracts";
import { createFixtureReadQueries, FIXTURE_SET_NAMES } from "@bd/fixtures";
import { fixtureProbes, readContractChecks } from "@bd/fixtures/contract";
import { createRateLimiter, DEFAULT_API_RATE_LIMIT, type EdgeRateLimit } from "../src/core/api.ts";
import { createSite } from "../src/core/site.ts";

const BASE = "https://bd.test";

/** The query layer with its `apiRateLimit` setting at `limit`. */
const limitedTo = (q: ReadQueries, limit: number): ReadQueries => ({
  ...q,
  siteMeta: async () => ({ ...(await q.siteMeta()), apiRateLimit: limit }),
});

/**
 * A site with a fake clock, so the window is the test's to move. `limit`
 * overrides the `apiRateLimit` setting; omitted, the set's own setting holds.
 */
function siteOver(q: ReadQueries | null, limit?: number, edge: EdgeRateLimit | null = null) {
  let now = 0;
  const layer = q === null || limit === undefined ? q : limitedTo(q, limit);
  const site = createSite(() => layer, {
    api: { limiter: createRateLimiter(() => now), edge },
  });
  return {
    get: (path: string, init?: RequestInit) => site.fetch(new Request(BASE + path, init)),
    advance: (ms: number) => {
      now += ms;
    },
  };
}

/** The fixture layer, with the four the API serves read back over HTTP. */
function overApi(q: ReadQueries): ReadQueries {
  const site = siteOver(q, 1000);
  const json = async (path: string) => {
    const res = await site.get(path);
    if (res.status === 404) return null;
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    return res.json();
  };
  return {
    ...q,
    edition: (opts) => (opts?.slot === undefined ? json("/api/v1/board") : q.edition(opts)),
    changes: (opts) => (opts === undefined ? json("/api/v1/changes") : q.changes(opts)),
    topic: (slug) => json(`/api/v1/topics/${encodeURIComponent(slug)}`),
    trackRecord: () => json("/api/v1/record"),
  };
}

describe("/api/v1 reads", () => {
  for (const name of FIXTURE_SET_NAMES) {
    test(`passes the read contract checks on the ${name} set`, async () => {
      const q = createFixtureReadQueries(name);
      for (const check of readContractChecks(overApi(q), fixtureProbes(name))) {
        check.schema.parse(await check.run());
      }
    });
  }

  test("serves each read model unchanged", async () => {
    const q = createFixtureReadQueries("busy");
    const api = overApi(q);
    expect(await api.edition()).toEqual(await q.edition());
    expect(await api.changes()).toEqual(await q.changes());
    expect(await api.trackRecord()).toEqual(await q.trackRecord());
    const [slug] = fixtureProbes("busy").slugs;
    expect(await api.topic(slug ?? "")).toEqual(await q.topic(slug ?? ""));
  });

  test("an unknown topic, an unknown path and no query layer are 404 JSON", async () => {
    const site = siteOver(createFixtureReadQueries("busy"));
    for (const path of ["/api/v1/topics/no-such-topic", "/api/v1", "/api/v1/nope"]) {
      const res = await site.get(path);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "not found" });
    }
    expect((await siteOver(null).get("/api/v1/board")).status).toBe(404);
  });

  test("no edition yet is a 404 on the board", async () => {
    const res = await siteOver(createFixtureReadQueries("fresh")).get("/api/v1/board");
    expect(res.status).toBe(404);
  });
});

describe("/api/v1 has no write endpoint", () => {
  test("HEAD is answered like GET", async () => {
    const res = await siteOver(createFixtureReadQueries("busy")).get("/api/v1/board", {
      method: "HEAD",
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
  });

  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    test(`${method} is a 405 on every path`, async () => {
      const site = siteOver(createFixtureReadQueries("busy"));
      for (const path of ["/api/v1/board", "/api/v1/changes", "/api/v1/record", "/api/v1"]) {
        const res = await site.get(path, { method, body: "{}" });
        expect(res.status).toBe(405);
        expect(res.headers.get("allow")).toBe("GET, HEAD");
      }
    });
  }
});

describe("/api/v1 rate limit", () => {
  test("past the limit a client gets a 429 with Retry-After, until the window ends", async () => {
    const site = siteOver(createFixtureReadQueries("busy"), 3);
    for (let i = 0; i < 3; i++) expect((await site.get("/api/v1/changes")).status).toBe(200);
    const limited = await site.get("/api/v1/changes");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("60");
    site.advance(59_000);
    expect((await site.get("/api/v1/record")).headers.get("retry-after")).toBe("1");
    site.advance(1_000);
    expect((await site.get("/api/v1/changes")).status).toBe(200);
  });

  test("counts each client on its own, by CF-Connecting-IP", async () => {
    const site = siteOver(createFixtureReadQueries("busy"), 1);
    const from = (ip: string) => ({ headers: { "cf-connecting-ip": ip } });
    expect((await site.get("/api/v1/changes", from("192.0.2.1"))).status).toBe(200);
    expect((await site.get("/api/v1/changes", from("192.0.2.1"))).status).toBe(429);
    expect((await site.get("/api/v1/changes", from("192.0.2.2"))).status).toBe(200);
  });

  test("/search has the same limit, in its own budget (#410)", async () => {
    const site = siteOver(createFixtureReadQueries("busy"), 2);
    for (let i = 0; i < 2; i++) expect((await site.get("/search?q=chip")).status).toBe(200);
    const limited = await site.get("/search?q=chip");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("60");
    // A page in the reader's language, not the API's JSON (#419).
    expect(limited.headers.get("content-type")).toContain("text/html");
    expect(limited.headers.get("cache-control")).toBe("no-store");
    expect(await limited.text()).toContain('lang="en"');
    expect((await site.get("/api/v1/changes")).status).toBe(200);
  });

  test("the edge's binding is asked first, per path and client (#410)", async () => {
    const keys: string[] = [];
    const edge: EdgeRateLimit = {
      limit: async ({ key }) => {
        keys.push(key);
        return { success: keys.filter((k) => k === key).length <= 1 };
      },
    };
    const site = siteOver(createFixtureReadQueries("busy"), 1000, edge);
    const from = { headers: { "cf-connecting-ip": "192.0.2.9" } };
    expect((await site.get("/api/v1/changes", from)).status).toBe(200);
    const refused = await site.get("/api/v1/changes", from);
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("60");
    expect((await site.get("/search?q=chip", from)).status).toBe(200);
    expect((await site.get("/changes", from)).status).toBe(200);
    expect(keys).toEqual(["api 192.0.2.9", "api 192.0.2.9", "search 192.0.2.9"]);
  });

  test("a binding that throws leaves the in-memory limit in charge", async () => {
    const edge: EdgeRateLimit = {
      limit: () => Promise.reject(new Error("binding down")),
    };
    const site = siteOver(createFixtureReadQueries("busy"), 1, edge);
    expect((await site.get("/api/v1/changes")).status).toBe(200);
    expect((await site.get("/api/v1/changes")).status).toBe(429);
  });

  test("leaves the pages alone", async () => {
    const site = siteOver(createFixtureReadQueries("busy"), 1);
    await site.get("/api/v1/changes");
    expect((await site.get("/api/v1/changes")).status).toBe(429);
    expect((await site.get("/changes")).status).toBe(200);
  });

  test("the limit is the apiRateLimit setting, read from SiteMeta (invariant 9)", async () => {
    const q = createFixtureReadQueries("busy");
    expect((await q.siteMeta()).apiRateLimit).toBe(60);
    const site = siteOver(q);
    for (let i = 0; i < 60; i++) expect((await site.get("/api/v1/changes")).status).toBe(200);
    expect((await site.get("/api/v1/changes")).status).toBe(429);
  });

  test("with no query layer the limit is the setting's default from @bd/contracts", async () => {
    expect(DEFAULT_API_RATE_LIMIT).toBe(SettingsSchema.parse({}).apiRateLimit);
    const site = siteOver(null);
    for (let i = 0; i < DEFAULT_API_RATE_LIMIT; i++) {
      expect((await site.get("/api/v1/board")).status).toBe(404);
    }
    expect((await site.get("/api/v1/board")).status).toBe(429);
  });
});
