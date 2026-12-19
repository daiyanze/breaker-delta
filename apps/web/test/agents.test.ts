/**
 * What an agent finds on the site (AgentReady, agentready.org): the files
 * for agents named on every page and in a `Link` header, an OpenAPI
 * document whose schemas the API's answers pass, an AI Catalog, and an
 * `llms.txt` that names the API.
 */
import { describe, expect, test } from "bun:test";
import { EditionSchema, TopicLookupSchema } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../src/core/site.ts";

const BASE = "https://bd.test";
const site = createSite(() => createFixtureReadQueries("busy"));
const get = (path: string) => site.fetch(new Request(BASE + path));

describe("what an agent finds (AgentReady)", () => {
  test("every page names llms.txt, the OpenAPI document and the AI Catalog, in its head and a Link header", async () => {
    for (const path of ["/", "/about", "/ja/sources", "/no-such-page"]) {
      const res = await get(path);
      const link = res.headers.get("link") ?? "";
      expect(link).toContain('</llms.txt>; rel="alternate"; type="text/markdown"');
      expect(link).toContain('</openapi.json>; rel="service-desc"');
      expect(link).toContain('</.well-known/ai-catalog.json>; rel="ai-catalog"');
      if (path === "/no-such-page") continue;
      const html = await res.text();
      expect(html).toContain(
        '<link rel="alternate" type="text/markdown" title="llms.txt" href="/llms.txt"/>',
      );
      expect(html).toContain(
        '<link rel="service-desc" type="application/vnd.oai.openapi+json" href="/openapi.json"/>',
      );
      expect(html).toContain(
        '<link rel="ai-catalog" type="application/ai-catalog+json" href="/.well-known/ai-catalog.json"/>',
      );
    }
  });

  test("an answer that is not a page has no Link header", async () => {
    expect((await get("/api/v1/board")).headers.get("link")).toBeNull();
    expect((await get("/robots.txt")).headers.get("link")).toBeNull();
  });

  test("the OpenAPI document describes both endpoints, and the API's answers pass its schemas' sources", async () => {
    const res = await get("/openapi.json");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toStartWith("application/vnd.oai.openapi+json");
    const doc = await res.json();
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.servers).toEqual([{ url: BASE }]);
    expect(Object.keys(doc.paths).sort()).toEqual(["/api/v1/board", "/api/v1/topics/{slug}"]);
    expect(doc.paths["/api/v1/board"].get.operationId).toBe("getBoard");
    expect(doc.paths["/api/v1/topics/{slug}"].get.operationId).toBe("getTopic");
    expect(doc.components.schemas.Edition).toEqual(
      (({ $schema: _, ...rest }) => rest)(EditionSchema.toJSONSchema()),
    );
    expect(doc.components.responses.TooManyRequests.headers["Retry-After"]).toBeDefined();
    // Every $ref names a component the document has.
    for (const ref of JSON.stringify(doc).match(/"#\/components\/[^"]+"/g) ?? []) {
      const [, kind, name] = JSON.parse(ref).split("/").slice(1);
      expect(doc.components[kind][name]).toBeDefined();
    }
    const board = await (await get("/api/v1/board")).json();
    expect(EditionSchema.safeParse(board).success).toBe(true);
    const slug = board.ranking[0].slug;
    const topic = await (await get(`/api/v1/topics/${slug}`)).json();
    expect(TopicLookupSchema.safeParse(topic).success).toBe(true);
  });

  test("the AI Catalog lists the MCP server's card, the API, llms.txt and the feed by their addresses", async () => {
    const res = await get("/.well-known/ai-catalog.json");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toStartWith("application/ai-catalog+json");
    const catalog = await res.json();
    expect(catalog.specVersion).toBe("1.0");
    expect(catalog.entries.map((e: { url: string }) => e.url)).toEqual([
      `${BASE}/mcp/server-card`,
      `${BASE}/openapi.json`,
      `${BASE}/llms.txt`,
      `${BASE}/feed.xml`,
    ]);
    for (const e of catalog.entries) expect(e.identifier).toStartWith("urn:air:bd.test:");
    for (const e of catalog.entries) expect((await get(new URL(e.url).pathname)).status).toBe(200);
  });

  test("llms.txt names the API and its contract", async () => {
    const body = await (await get("/llms.txt")).text();
    expect(body).toContain(`[OpenAPI](${BASE}/openapi.json)`);
    expect(body).toContain(`${BASE}/api/v1/topics/<slug>`);
    expect(body).toContain(`[AI Catalog](${BASE}/.well-known/ai-catalog.json)`);
  });

  test("the files for agents have no address per language", async () => {
    for (const path of ["/zh-hans/openapi.json", "/ja/.well-known/ai-catalog.json"]) {
      expect((await get(path)).status).toBe(404);
    }
  });
});
