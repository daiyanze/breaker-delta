import { describe, expect, test } from "bun:test";
import { BEATS } from "./beats.ts";
import { createLanding } from "./landing.ts";

// AgentReady (agentready.org): the landing page's own llms.txt and AI
// Catalog point an agent to each live beat's files and to the docs.

const landing = createLanding({ beats: BEATS });
const get = (path: string) =>
  landing.fetch(new Request(`https://example.org${path}`, { redirect: "manual" }));

describe("the landing page for agents (AgentReady)", () => {
  test("llms.txt is the landing page's own, naming each live beat's files", async () => {
    const res = await get("/llms.txt");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toStartWith("text/markdown");
    const body = await res.text();
    expect(body).toStartWith("# Breaker Delta\n");
    for (const b of BEATS.filter((x) => x.live)) {
      expect(body).toContain(`[${b.name.en}](${b.origin}/)`);
      expect(body).toContain(`[MCP server](${b.origin}/mcp)`);
      expect(body).toContain(`[OpenAPI](${b.origin}/openapi.json)`);
    }
    expect(body).toContain("https://docs.breakerdelta.com/llms.txt");
  });

  test("the AI Catalog nests each live beat's catalog", async () => {
    const res = await get("/.well-known/ai-catalog.json");
    expect(res.headers.get("content-type")).toStartWith("application/ai-catalog+json");
    const catalog = await res.json();
    expect(catalog.specVersion).toBe("1.0");
    const nested = catalog.entries.filter(
      (e: { type: string }) => e.type === "application/ai-catalog+json",
    );
    expect(nested.map((e: { url: string }) => e.url)).toEqual(
      BEATS.filter((b) => b.live).map((b) => `${b.origin}/.well-known/ai-catalog.json`),
    );
  });

  test("every page names llms.txt and the catalog, in its head and a Link header", async () => {
    for (const path of ["/", "/ja/"]) {
      const res = await get(path);
      expect(res.headers.get("link")).toContain(
        '</llms.txt>; rel="alternate"; type="text/markdown"',
      );
      expect(res.headers.get("link")).toContain('</.well-known/ai-catalog.json>; rel="ai-catalog"');
      const html = await res.text();
      expect(html).toContain(
        '<link rel="alternate" type="text/markdown" title="llms.txt" href="/llms.txt"/>',
      );
      expect(html).toContain(
        '<link rel="ai-catalog" type="application/ai-catalog+json" href="/.well-known/ai-catalog.json"/>',
      );
    }
  });

  test("the beat's API and MCP server still go to the beat", async () => {
    for (const path of ["/openapi.json", "/mcp"]) {
      const res = await get(path);
      expect([301, 308]).toContain(res.status);
      expect(res.headers.get("location")).toStartWith(BEATS[0]?.origin ?? "");
    }
  });
});
