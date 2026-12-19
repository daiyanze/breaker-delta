import { describe, expect, mock, test } from "bun:test";

// `cloudflare:workers` exists only in the Workers runtime. Bun gets a
// stand-in base class with the runtime's constructor shape (ctx, env), so the
// adapter's own code runs here; the import is dynamic so the stand-in is in
// place first.
mock.module("cloudflare:workers", () => ({
  WorkerEntrypoint: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}));
const { default: worker, PagesEntrypoint, SiteCacheEntrypoint } = await import("./worker.ts");

const get = (path: string, env: Record<string, unknown> = {}) =>
  worker.fetch(new Request(`https://bd.test${path}`), env as never);

/**
 * A D1 binding that records every statement sent to it and answers each
 * as an empty table would, or rejects every call (`fail`).
 */
function fakeD1(fail = false) {
  const sent: string[] = [];
  const answer = <T>(value: T) =>
    fail ? Promise.reject(new Error("the binding is down")) : Promise.resolve(value);
  const statement = (sql: string) => {
    const s = {
      bind: () => s,
      all: () => answer({ results: [], success: true, meta: {} }),
      raw: () => answer([]),
      first: () => answer(null),
      run: () => answer({ results: [], success: true, meta: { changes: 0 } }),
    };
    sent.push(sql);
    return s;
  };
  const DB = {
    prepare: statement,
    batch: () => answer([]),
    exec: (sql: string) => {
      sent.push(sql);
      return answer({ count: 0, duration: 0 });
    },
  };
  return { DB, sent };
}

describe("bd-web", () => {
  test("serves the placeholder unless fixtures are switched on", async () => {
    const res = await get("/");
    expect(await res.text()).toContain("2.0 scaffold");
  });

  test("renders the front page from fixtures, with no database", async () => {
    const body = await (await get("/", { READ_SOURCE: "fixtures" })).text();
    expect(body).toContain("Tallest wave of the 14:00 edition");
    expect(body).toContain("Chipmaker board rules out bringing back its founder CEO");
    expect(body).toContain("Fixture data.");
  });

  test("serves the language of the path and falls back to the source headline", async () => {
    const body = await (await get("/ja/", { READ_SOURCE: "fixtures" })).text();
    expect(body).toContain('<html lang="ja">');
    expect(body).toContain("半導体大手の取締役会");
    // No model headline yet for this wave: the source's own headline shows.
    expect(body).toContain("Open-weights model released with pricing at 25% of flagship");
  });

  test("renders a fresh install", async () => {
    const body = await (await get("/?set=fresh", { READ_SOURCE: "fixtures" })).text();
    expect(body).toContain("No waves yet.");
  });

  test("has no component catalog: /_catalog is a local route only (issue 258)", async () => {
    for (const env of [{}, { READ_SOURCE: "fixtures" }]) {
      for (const path of ["/_catalog", "/_catalog?theme=dark&lang=ja"]) {
        const res = await get(path, env);
        expect(res.status).toBe(404);
        expect(await res.text()).not.toContain("data-shot");
      }
    }
  });

  test("rejects an unknown fixture set", async () => {
    const res = await get("/?set=nope", { READ_SOURCE: "fixtures" });
    expect(res.status).toBe(404);
  });
});

describe("bd-web reads the database bound as DB (ADR 0021)", () => {
  test("the database: the page is made from statements sent to it, each one a SELECT", async () => {
    const { DB, sent } = fakeD1();
    const res = await get("/", { DB });
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain("No waves yet.");
    expect(body).not.toContain("2.0 scaffold");
    expect(body).not.toContain("Fixture data.");
    expect(sent.length).toBeGreaterThan(0);
    for (const sql of sent) expect(sql).toMatch(/^\s*select\b/i);
  });

  test("the database: without DB, the placeholder; with READ_SOURCE=fixtures, none is sent", async () => {
    expect(await (await get("/")).text()).toContain("2.0 scaffold");
    const { DB, sent } = fakeD1();
    const body = await (await get("/", { DB, READ_SOURCE: "fixtures" })).text();
    expect(body).toContain("Fixture data.");
    expect(sent).toEqual([]);
  });

  test("cannot be read: a DB whose every call rejects is a plain 500 and one line, Error no code", async () => {
    const { DB } = fakeD1(true);
    const lines: string[] = [];
    const error = console.error;
    console.error = (line: string) => lines.push(line);
    try {
      const res = await get("/", { DB });
      expect(res.status).toBe(500);
      expect(res.headers.get("content-type")).toStartWith("text/plain");
      expect(res.headers.get("cache-control")).toBe("no-store");
      const body = await res.text();
      expect(body.toLowerCase()).not.toContain("select");
      expect(body).not.toMatch(/\n\s+at /);
      expect(lines).toEqual(["[site] cannot read the database: Error no code"]);
      expect((await get("/health", { DB })).status).toBe(200);
      expect((await get("/nope", { DB })).status).toBe(404);
    } finally {
      console.error = error;
    }
  });
});

describe("the SiteCache entrypoint (#35)", () => {
  test("receives the publish step's purge and empties the page cache (#70)", async () => {
    await get("/", { READ_SOURCE: "fixtures" });
    const entry = new SiteCacheEntrypoint({} as ExecutionContext, {});
    const request = { slot: "20261119T0500", topicIds: ["t1", "t2"] };
    expect((await entry.purge(request)).purged).toBeGreaterThanOrEqual(1);
    expect(await entry.purge(request)).toEqual({ purged: 0 });
  });

  test("is not a route: the public URL has no purge", async () => {
    for (const path of ["/purge", "/__purge"]) {
      expect((await get(path)).status).toBe(404);
    }
  });
});

// ADR 0027 (#545): the shared cache in front of the site. Workers Cache is
// the runtime's; here `ctx.exports` and `ctx.cache` are stand-ins that run
// the adapter's own PagesEntrypoint.
describe("the shared cache (ADR 0027)", () => {
  const FIXTURES = { READ_SOURCE: "fixtures" };

  function world() {
    const forwarded: { url: string; origin: string; headers: [string, string][] }[] = [];
    const purged: unknown[] = [];
    const modes: RequestRedirect[] = [];
    const pagesCtx = {
      cache: { purge: async (o: unknown) => (purged.push(o), { success: true }) },
    };
    const pages = new PagesEntrypoint(pagesCtx as never, FIXTURES as never);
    const loopback = Object.assign(
      (options: { props: { origin: string } }) => ({
        fetch: (request: Request) => {
          modes.push(request.redirect);
          forwarded.push({
            url: request.url,
            origin: options.props.origin,
            headers: [...request.headers.entries()],
          });
          return pages.fetch(request);
        },
      }),
      { purge: (request: never) => pages.purge(request) },
    );
    const ctx = { exports: { PagesEntrypoint: loopback } } as unknown as ExecutionContext;
    const fetchAs = (path: string, init: RequestInit = {}) =>
      worker.fetch(new Request(`https://bd.test${path}`, init), FIXTURES as never, ctx);
    return { forwarded, modes, purged, ctx, pages, fetchAs };
  }

  test("a page goes to the cached entrypoint without the reader's headers, and comes back for no browser to keep", async () => {
    const { forwarded, fetchAs } = world();
    const res = await fetchAs("/zh-hans/sources", {
      headers: { cookie: "bd_desk=secret", "accept-language": "ja", "sec-fetch-site": "none" },
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("<html");
    expect(res.headers.get("cache-control")).toBeNull();
    expect(forwarded).toEqual([
      {
        url: "https://bd.test/zh-hans/sources",
        origin: "https://bd.test",
        headers: [["sec-fetch-site", "same-origin"]],
      },
    ]);
  });

  test("the cached entrypoint lets a page be kept for siteSharedCacheSeconds, a missing page never", async () => {
    const { pages } = world();
    const page = await pages.fetch(new Request("https://bd.test/sources"));
    expect(page.headers.get("cache-control")).toBe("public, max-age=3600");
    expect(page.headers.get("cache-tag")).toStartWith("board");
    const missing = await pages.fetch(new Request("https://bd.test/topic/nope"));
    expect(missing.status).toBe(404);
    expect(missing.headers.get("cache-control")).toBe("no-store");
  });

  test("a page's own redirect is forwarded as it is, not followed", async () => {
    const { modes, fetchAs } = world();
    await fetchAs("/sources");
    expect(modes).toEqual(["manual"]);
  });

  test("an arrival that the reader's language sends elsewhere is redirected here, before anything is cached", async () => {
    const { forwarded, fetchAs } = world();
    const res = await fetchAs("/sources", {
      headers: { "accept-language": "zh", "sec-fetch-site": "none" },
    });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/zh-hans/sources");
    expect(forwarded).toEqual([]);
  });

  test("a query string, the API, the cards, a feed and the desk are never forwarded", async () => {
    const { forwarded, fetchAs } = world();
    for (const path of [
      "/search?q=chip",
      "/api/v1/board",
      "/og/site/front/en.png",
      "/feed.xml",
      "/admin",
    ]) {
      await fetchAs(path);
    }
    expect(forwarded).toEqual([]);
  });

  test("without the loopback the page is rendered on the public side, with nothing logged", async () => {
    const error = console.error;
    const lines: unknown[] = [];
    console.error = (line: unknown) => lines.push(line);
    try {
      const res = await worker.fetch(
        new Request("https://bd.test/sources"),
        FIXTURES as never,
        {
          exports: {},
        } as unknown as ExecutionContext,
      );
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBeNull();
      expect(lines).toEqual([]);
    } finally {
      console.error = error;
    }
  });

  test("a purge drops the board and the run's topics from the shared cache too", async () => {
    const { ctx, purged } = world();
    const entry = new SiteCacheEntrypoint(ctx, {});
    await entry.purge({ slot: "20261119T0500", topicIds: ["t1"] });
    expect(purged).toEqual([{ tags: ["board", "topic-t1"] }]);
  });

  test("a shared purge that fails empties the isolate's cache, logs, and fails the purge", async () => {
    const error = console.error;
    const lines: string[] = [];
    console.error = (line: string) => lines.push(line);
    try {
      await get("/", { READ_SOURCE: "fixtures" });
      const ctx = {
        exports: { PagesEntrypoint: { purge: () => Promise.reject(new TypeError("down")) } },
      } as unknown as ExecutionContext;
      const entry = new SiteCacheEntrypoint(ctx, {});
      const request = { slot: "s", topicIds: [] };
      await expect(entry.purge(request)).rejects.toThrow("down");
      expect(lines).toEqual(["[site] shared cache purge failed: TypeError"]);
      // The isolate's cache was emptied before the shared purge failed.
      const plain = new SiteCacheEntrypoint({} as ExecutionContext, {});
      expect(await plain.purge(request)).toEqual({ purged: 0 });
    } finally {
      console.error = error;
    }
  });

  test("a purge Cloudflare refuses fails loudly; with no cache there is nothing to drop", async () => {
    const refused = new PagesEntrypoint(
      {
        cache: { purge: async () => ({ success: false, errors: [{ code: 1015, message: "x" }] }) },
      } as never,
      FIXTURES as never,
    );
    await expect(refused.purge({ slot: "s", topicIds: [] })).rejects.toThrow(
      "Workers Cache refused the purge (1015)",
    );
    const none = new PagesEntrypoint({} as never, FIXTURES as never);
    await expect(none.purge({ slot: "s", topicIds: [] })).resolves.toBeUndefined();
  });
});
