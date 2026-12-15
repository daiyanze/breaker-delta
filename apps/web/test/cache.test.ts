/** The site's page cache (#70): what it keeps, how it is tagged, and what a purge drops. */
import { describe, expect, test } from "bun:test";
import type { ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createPageCache } from "../src/core/cache.ts";
import { purgeCaches } from "../src/core/purge.ts";
import { createSite } from "../src/core/site.ts";

/** A query layer over the `busy` fixtures that counts page reads. */
function counted(overrides: Partial<ReadQueries> = {}) {
  const base = createFixtureReadQueries("busy");
  let editions = 0;
  const q: ReadQueries = {
    ...base,
    ...overrides,
    edition: (opts) => {
      editions++;
      return base.edition(opts);
    },
  };
  return { q, reads: () => editions };
}

function setup(overrides: Partial<ReadQueries> = {}) {
  let now = 1_000_000;
  const cache = createPageCache(() => now);
  const { q, reads } = counted(overrides);
  const site = createSite(() => q, { cache });
  const get = (path: string, init?: RequestInit, origin = "http://localhost") =>
    site.fetch(new Request(`${origin}${path}`, init));
  return { cache, get, reads, tick: (ms: number) => (now += ms) };
}

async function firstTopicSlug(): Promise<string> {
  const edition = await createFixtureReadQueries("busy").edition();
  const slug = edition?.ranking[0]?.slug;
  if (slug === undefined) throw new Error("the busy fixtures have no ranked topic");
  return slug;
}

describe("page cache", () => {
  test("a second visit is served from the cache, with the same page", async () => {
    const t = setup();
    // The subscribe form's time is set when the page is handed out (#554).
    const timeless = (html: string) => html.replace(/name="since" value="\d+"/g, "");
    const first = await t.get("/");
    const body = await first.text();
    const reads = t.reads();
    const second = await t.get("/");
    expect(second.status).toBe(200);
    expect(timeless(await second.text())).toBe(timeless(body));
    expect(t.reads()).toBe(reads);
  });

  test("every page is tagged board; a topic page is tagged with its topic too", async () => {
    const t = setup();
    expect((await t.get("/")).headers.get("cache-tag")).toBe("board");
    const slug = await firstTopicSlug();
    const topic = await createFixtureReadQueries("busy").topic(slug);
    if (topic?.kind !== "topic") throw new Error("not a topic");
    expect((await t.get(`/topic/${slug}`)).headers.get("cache-tag")).toBe(
      `board, topic-${topic.topic.id}`,
    );
  });

  test("a purge drops the board's pages, and the next visit reads again", async () => {
    const t = setup();
    await t.get("/");
    await t.get("/zh-hans/");
    const reads = t.reads();
    expect(await purgeCaches(t.cache, { slot: "20261119T0500", topicIds: [] })).toEqual({
      purged: 2,
    });
    await t.get("/");
    expect(t.reads()).toBe(reads + 1);
  });

  test("an entry older than siteCacheSeconds is not served", async () => {
    const t = setup();
    await t.get("/");
    const reads = t.reads();
    t.tick(59_999);
    await t.get("/");
    expect(t.reads()).toBe(reads);
    t.tick(1);
    await t.get("/");
    expect(t.reads()).toBe(reads + 1);
  });

  test("one host's page is never served to another: it links to its own origin", async () => {
    const t = setup();
    for (const path of ["/", "/zh-hans/"]) {
      const evil = await (await t.get(path, undefined, "http://evil.example")).text();
      expect(evil).toContain("http://evil.example/");
      const good = await (await t.get(path, undefined, "http://good.example")).text();
      expect(good).toContain("http://good.example/");
      expect(good).not.toContain("evil.example");
    }
  });

  test("siteCacheSeconds 0 caches nothing", async () => {
    const base = createFixtureReadQueries("busy");
    const t = setup({
      siteMeta: async () => ({ ...(await base.siteMeta()), siteCacheSeconds: 0 }),
    });
    await t.get("/");
    await t.get("/");
    expect(t.reads()).toBe(2);
    expect(t.cache.purge({ slot: "x", topicIds: [] })).toBe(0);
  });

  test("a change to when the privacy page's values last changed is a new key (#467)", async () => {
    const base = createFixtureReadQueries("busy");
    let changedAt: string | null = null;
    const t = setup({
      siteMeta: async () => ({ ...(await base.siteMeta()), privacyChangedAt: changedAt }),
    });
    const before = await (await t.get("/privacy")).text();
    expect(before).toContain('datetime="2026-12-06"');
    // Same settings stamp (the fixtures' layer has none), a later change day.
    changedAt = "2026-12-20T09:00:00+09:00";
    const after = await (await t.get("/privacy")).text();
    expect(after).toContain('datetime="2026-12-20"');
  });

  test("a query string, a POST, a redirect and a 404 are not kept", async () => {
    const t = setup();
    await t.get("/?x=1");
    await t.get("/", { method: "POST" });
    await t.get("/topic/no-such-topic");
    await t.get("/", { headers: { "accept-language": "ja" } });
    expect(t.cache.purge({ slot: "x", topicIds: [] })).toBe(0);
  });
});
