/**
 * The MCP server (AgentReady AR-ACT-10): stateless Streamable HTTP at
 * `/mcp`, answering modern (2026-07-28, per-request `_meta`) and legacy
 * (`initialize`) clients, with read-only tools built from the read models.
 */
import { describe, expect, test } from "bun:test";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createRateLimiter } from "../src/core/api.ts";
import { createSite } from "../src/core/site.ts";

const BASE = "https://bd.test";
const fresh = () =>
  createSite(() => createFixtureReadQueries("busy"), {
    api: { limiter: createRateLimiter(() => 0) },
  });
let site = fresh();
const MODERN = "2026-07-28";
const meta = { "io.modelcontextprotocol/protocolVersion": MODERN };

function post(body: unknown, headers: Record<string, string> = {}) {
  return site.fetch(
    new Request(`${BASE}/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...headers,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

/** A modern request, with the headers the transport asks for. */
function modern(method: string, params: Record<string, unknown> = {}, id: number | string = 1) {
  const headers: Record<string, string> = { "mcp-protocol-version": MODERN, "mcp-method": method };
  if (typeof params.name === "string") headers["mcp-name"] = params.name;
  return post({ jsonrpc: "2.0", id, method, params: { ...params, _meta: meta } }, headers);
}

async function call(name: string, args: Record<string, unknown>) {
  const res = await modern("tools/call", { name, arguments: args });
  expect(res.status).toBe(200);
  return (await res.json()).result;
}

describe("the MCP server (AgentReady AR-ACT-10)", () => {
  test("server/discover names the versions, the tools capability and the server", async () => {
    const res = await modern("server/discover");
    expect(res.status).toBe(200);
    const { result } = await res.json();
    expect(result.resultType).toBe("complete");
    expect(result.supportedVersions).toContain(MODERN);
    expect(result.supportedVersions).toContain("2025-11-25");
    expect(result.capabilities.tools).toBeDefined();
    expect(result._meta["io.modelcontextprotocol/serverInfo"].name).toBe("Breaker Delta");
    expect(result.cacheScope).toBe("public");
  });

  test("a legacy client's initialize gets its version, and its notification a 202", async () => {
    const res = await post({
      jsonrpc: "2.0",
      id: 0,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "t", version: "1" },
      },
    });
    const { result } = await res.json();
    expect(result.protocolVersion).toBe("2025-06-18");
    expect(result.capabilities.tools).toBeDefined();
    expect(result.serverInfo.name).toBe("Breaker Delta");
    expect(res.headers.get("mcp-session-id")).toBeNull();
    const note = await post(
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { "mcp-protocol-version": "2025-06-18" },
    );
    expect(note.status).toBe(202);
    expect(await note.text()).toBe("");
  });

  test("an initialize asking a version this server lacks gets its newest legacy one", async () => {
    const res = await post({
      jsonrpc: "2.0",
      id: 0,
      method: "initialize",
      params: { protocolVersion: "2024-11-05" },
    });
    expect((await res.json()).result.protocolVersion).toBe("2025-11-25");
  });

  test("tools/list lists three read-only tools in a fixed order, for both eras", async () => {
    const { result } = await (await modern("tools/list")).json();
    expect(result.tools.map((t: { name: string }) => t.name)).toEqual([
      "get_board",
      "get_topic",
      "search",
    ]);
    for (const t of result.tools) {
      expect(t.annotations.readOnlyHint).toBe(true);
      expect(t.inputSchema.type).toBe("object");
    }
    expect(result.ttlMs).toBeGreaterThan(0);
    const legacy = await (
      await post(
        { jsonrpc: "2.0", id: 2, method: "tools/list" },
        { "mcp-protocol-version": "2025-11-25" },
      )
    ).json();
    expect(legacy.result.tools.length).toBe(3);
    expect(legacy.result.resultType).toBeUndefined();
  });

  test("get_board gives the ranking with page links in the chosen language", async () => {
    const result = await call("get_board", { language: "ja", limit: 3 });
    expect(result.isError).toBe(false);
    const board = result.structuredContent;
    expect(board.waves.length).toBe(3);
    expect(board.waves[0].rank).toBe(1);
    expect(board.waves[0].url).toStartWith(`${BASE}/ja/topic/`);
    expect(JSON.parse(result.content[0].text)).toEqual(board);
  });

  test("get_topic gives the summary and the echoes with their own URLs", async () => {
    const board = (await call("get_board", {})).structuredContent;
    const result = await call("get_topic", { slug: board.waves[0].slug });
    expect(result.isError).toBe(false);
    const t = result.structuredContent;
    expect(t.slug).toBe(board.waves[0].slug);
    expect(t.url).toBe(`${BASE}/topic/${t.slug}`);
    expect(t.clippings.length).toBeGreaterThan(0);
    for (const c of t.clippings) expect(c.url).toMatch(/^https?:\/\//);
  });

  test("an unknown slug is a tool error, an unknown tool a JSON-RPC error", async () => {
    const missing = await call("get_topic", { slug: "no-such-topic" });
    expect(missing.isError).toBe(true);
    const res = await modern("tools/call", { name: "write_topic", arguments: {} });
    expect((await res.json()).error.code).toBe(-32602);
  });

  test("search finds waves", async () => {
    const board = (await call("get_board", {})).structuredContent;
    const word = board.waves[0].headline.split(" ")[0];
    const result = await call("search", { query: word });
    expect(result.isError).toBe(false);
    expect(result.structuredContent.counts.waves).toBeGreaterThan(0);
    expect(result.structuredContent.waves[0].url).toStartWith(`${BASE}/topic/`);
  });

  test("an unsupported version is a 400 naming the supported ones", async () => {
    const res = await post(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
        params: { _meta: { "io.modelcontextprotocol/protocolVersion": "1900-01-01" } },
      },
      { "mcp-protocol-version": "1900-01-01" },
    );
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(error.code).toBe(-32022);
    expect(error.data.supported).toContain(MODERN);
  });

  test("headers that disagree with the body are a 400 HeaderMismatch", async () => {
    const res = await post(
      { jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta: meta } },
      { "mcp-protocol-version": MODERN, "mcp-method": "tools/call" },
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe(-32020);
  });

  test("an unknown method is a 404 for a modern client", async () => {
    const res = await modern("resources/list");
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe(-32601);
  });

  test("GET is a 405, another site's page a 403, a bad body a 400", async () => {
    const get = await site.fetch(new Request(`${BASE}/mcp`));
    expect(get.status).toBe(405);
    expect(get.headers.get("allow")).toBe("POST");
    const cross = await post(
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      { origin: "https://evil.test" },
    );
    expect(cross.status).toBe(403);
    expect((await post("{not json")).status).toBe(400);
    expect((await post([{ jsonrpc: "2.0", id: 1, method: "tools/list" }])).status).toBe(400);
  });

  test("requests count against the API's rate limit", async () => {
    site = fresh();
    const meta = await createFixtureReadQueries("busy").siteMeta();
    let last: Response | null = null;
    for (let i = 0; i <= meta.apiRateLimit; i++) last = await modern("tools/list");
    expect(last?.status).toBe(429);
    expect(last?.headers.get("retry-after")).not.toBeNull();
    site = fresh();
  });

  test("the server card names the endpoint, and the catalog and llms.txt name the card", async () => {
    const card = await site.fetch(new Request(`${BASE}/mcp/server-card`));
    expect(card.headers.get("content-type")).toStartWith("application/mcp-server-card+json");
    const c = await card.json();
    expect(c.name).toBe("test.bd/news");
    expect(c.remotes).toEqual([
      expect.objectContaining({ type: "streamable-http", url: `${BASE}/mcp` }),
    ]);
    const catalog = await (
      await site.fetch(new Request(`${BASE}/.well-known/ai-catalog.json`))
    ).json();
    expect(catalog.entries[0]).toEqual(
      expect.objectContaining({
        type: "application/mcp-server-card+json",
        url: `${BASE}/mcp/server-card`,
      }),
    );
    const llms = await (await site.fetch(new Request(`${BASE}/llms.txt`))).text();
    expect(llms).toContain(`${BASE}/mcp`);
  });
});
