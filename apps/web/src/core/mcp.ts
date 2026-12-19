/**
 * The site's MCP server (AgentReady AR-ACT-03 and AR-ACT-10): read-only
 * tools over the read contracts at `/mcp`, on the Streamable HTTP
 * transport. Stateless: every POST is answered on its own with one JSON
 * object, so it runs in a plain Worker with no Durable Object, and no
 * session is minted.
 *
 * It speaks both eras of the protocol (MCP 2026-07-28, "Versioning and
 * Compatibility"): a modern client names its version in each request's
 * `_meta` and may ask `server/discover`; a legacy client (2025-11-25 and
 * earlier) begins with `initialize`. Neither era's client needs a key: the
 * tools read what the pages show.
 *
 * Every request counts against the API's rate limit (the `apiRateLimit`
 * setting, `api.ts`), and the search tool also against search's, as the
 * search page does (#410). A tool's answer is built by code from the read
 * models, so every URL in it is one the read models hold (invariant 2).
 */
import type { Language, RankRow, ReadQueries, SiteMeta, TopicLookup } from "@bd/contracts";
import { type ApiOptions, overLimit } from "./api.ts";
import { pathIn } from "./languages.ts";
import { headline } from "./pages/front.tsx";
import { topicPath } from "./pages/topic.tsx";

export const MCP_PATH = "/mcp";
export const SERVER_CARD_PATH = `${MCP_PATH}/server-card`;

/** Protocol versions this server speaks, newest first: modern, then legacy. */
export const MODERN_VERSIONS = ["2026-07-28"] as const;
export const LEGACY_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;
const SUPPORTED: readonly string[] = [...MODERN_VERSIONS, ...LEGACY_VERSIONS];

/** The server's own version, for `serverInfo` and the server card. */
export const SERVER_VERSION = "1.0.0";

const META = "io.modelcontextprotocol/";

/** How long a client may keep the tool list (`ttlMs`): the tools change only with a deploy. */
const LIST_TTL_MS = 3_600_000;

/** Rows a tool returns at most: a display size, like a page's length. */
const MAX_ROWS = 100;

type Json = { [key: string]: unknown };
type Id = string | number;

const rpcError = (id: Id | null, code: number, message: string, data?: unknown) => ({
  jsonrpc: "2.0",
  id,
  error: data === undefined ? { code, message } : { code, message, data },
});

const answer = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers });

const ERR = {
  parse: -32700,
  invalidRequest: -32600,
  methodNotFound: -32601,
  invalidParams: -32602,
  internal: -32603,
  headerMismatch: -32020,
  unsupportedVersion: -32022,
} as const;

/** Text in `lang`, else the first one. */
const inLanguage = <T extends { lang: string }>(texts: readonly T[], lang: Language) =>
  texts.find((t) => t.lang === lang) ?? texts[0];

interface ToolContext {
  q: ReadQueries;
  meta: SiteMeta;
  origin: string;
  lang: Language;
  request: Request;
  api: ApiOptions;
}

interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: (meta: SiteMeta) => Json;
  run(args: Json, ctx: ToolContext): Promise<{ data: unknown; error?: string }>;
}

const languageArg = (meta: SiteMeta) => ({
  type: "string",
  enum: [...meta.languages],
  description: `The language of headlines, summaries and page links; default ${meta.defaultLanguage}.`,
});

function limitArg(fallback: number) {
  return {
    type: "integer",
    minimum: 1,
    maximum: MAX_ROWS,
    default: fallback,
    description: `Rows to return at most; default ${fallback}.`,
  };
}

const limitOf = (args: Json, fallback: number) => {
  const n = args.limit;
  return typeof n === "number" && Number.isInteger(n)
    ? Math.min(Math.max(n, 1), MAX_ROWS)
    : fallback;
};

const pageUrl = (ctx: ToolContext, path: string) => ctx.origin + pathIn(path, ctx.lang, ctx.meta);

const topicRef = (
  ctx: ToolContext,
  t: { slug: string } & Pick<RankRow, "headlines" | "sourceHeadline">,
) => ({ slug: t.slug, headline: headline(t, ctx.lang).text, url: pageUrl(ctx, topicPath(t.slug)) });

async function board(args: Json, ctx: ToolContext) {
  const edition = await ctx.q.edition();
  if (edition === null)
    return { data: null, error: "No edition yet: the site has not finished a recent run." };
  const limit = limitOf(args, 20);
  return {
    data: {
      edition: {
        label: edition.label,
        startsAt: edition.startsAt,
        seaState: edition.seaState,
        waveCount: edition.waveCount,
        formedToday: edition.formedToday,
      },
      waves: edition.ranking.slice(0, limit).map((r) => ({
        rank: r.rank,
        ...topicRef(ctx, r),
        height: r.height,
        change24h: r.change24h,
        independentSources: r.sourceCount,
        echoes: r.echoCount,
        formedAt: r.formedAt,
      })),
      earlySignals: edition.early.slice(0, limit).map((e) => ({
        headline: e.sourceHeadline.text,
        url: e.url,
        source: e.groupName,
        firstSeenAt: e.firstSeenAt,
        independentSources: e.sourceCount,
        score: e.score,
      })),
    },
  };
}

/** A slug's topic, following one merge (`redirect`) as the page does. */
async function lookup(q: ReadQueries, slug: string): Promise<TopicLookup | null> {
  const found = await q.topic(slug);
  return found?.kind === "redirect" ? q.topic(found.to) : found;
}

async function topic(args: Json, ctx: ToolContext) {
  const slug = typeof args.slug === "string" ? args.slug.trim() : "";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
    return { data: null, error: "slug is the last part of a topic page's address, /topic/<slug>." };
  const found = await lookup(ctx.q, slug);
  if (found === null || found.kind === "redirect")
    return { data: null, error: `No topic with the slug ${slug}.` };
  const limit = limitOf(args, 30);
  const clip = (c: {
    title: { text: string };
    groupName: string;
    url: string;
    firstSeenAt: string;
  }) => ({
    title: c.title.text,
    source: c.groupName,
    url: c.url,
    firstSeenAt: c.firstSeenAt,
  });
  if (found.kind === "imported") {
    const t = found.topic;
    const text = inLanguage(t.summary.texts, ctx.lang);
    return {
      data: {
        ...topicRef(ctx, t),
        importedFrom: t.importedFrom,
        firstSeenAt: t.firstSeenAt,
        lastSeenAt: t.lastSeenAt,
        summary: text
          ? { title: text.title, body: text.body, publishedAt: t.summary.publishedAt }
          : null,
        echoes: t.clippings.slice(0, limit).map(clip),
      },
    };
  }
  const t = found.topic;
  const s = t.summary;
  const text = s.status === "published" ? inLanguage(s.texts, ctx.lang) : undefined;
  return {
    data: {
      ...topicRef(ctx, t),
      state: t.state,
      rank: t.rank,
      height: t.height,
      change24h: t.change24h,
      peak: t.peak,
      independentSources: t.sourceCount,
      echoes: t.echoCount,
      formedAt: t.formedAt,
      wentFlatAt: t.wentFlatAt,
      summary:
        s.status === "published" && text
          ? {
              status: s.status,
              title: text.title,
              body: text.body,
              labels: s.labels,
              publishedAt: s.publishedAt,
              version: s.version,
            }
          : { status: s.status },
      clippings: t.clippings.slice(0, limit).map((c) => ({ ...clip(c), role: c.role })),
      related: t.related
        .slice(0, 10)
        .map((r) => ({ ...topicRef(ctx, r), height: r.height, state: r.state })),
    },
  };
}

async function search(args: Json, ctx: ToolContext) {
  const query = typeof args.query === "string" ? args.query.trim() : "";
  if (query === "") return { data: null, error: "query is the words to look for." };
  const over = await overLimit(ctx.request, "search", ctx.meta.apiRateLimit, ctx.api);
  if (over !== null) {
    return {
      data: null,
      error: `Too many searches: try again in ${over.headers.get("retry-after")} seconds.`,
    };
  }
  const result = await ctx.q.search(query);
  const limit = limitOf(args, 20);
  return {
    data: {
      query: result.query,
      counts: result.counts,
      waves: result.waves.slice(0, limit).map((w) => ({
        ...topicRef(ctx, w),
        state: w.state,
        height: w.height,
        independentSources: w.sourceCount,
        formedAt: w.formedAt,
      })),
      echoes: result.echoes.slice(0, limit).map((e) => ({
        title: e.title.text,
        source: e.groupName,
        url: e.url,
        firstSeenAt: e.firstSeenAt,
        wave:
          e.wave === null ? null : { slug: e.wave.slug, url: pageUrl(ctx, topicPath(e.wave.slug)) },
      })),
      sources: result.sources
        .slice(0, limit)
        .map((g) => ({ id: g.id, name: g.name, category: g.category })),
    },
  };
}

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

/** The tools, in a fixed order (MCP 2026-07-28: `tools/list` SHOULD be deterministic). */
export const TOOLS: readonly Tool[] = [
  {
    name: "get_board",
    title: "Waves up now",
    description:
      "The current edition: every wave that is up, tallest first, with its height, its 24-hour change and how many independent sources carry it, plus early signals not yet confirmed. Wave detection, height and rank are computed by code.",
    inputSchema: (meta) => ({
      type: "object",
      properties: { language: languageArg(meta), limit: limitArg(20) },
      additionalProperties: false,
    }),
    run: board,
  },
  {
    name: "get_topic",
    title: "One topic",
    description:
      "One topic by its slug: its summary in the chosen language, the echoes (source items) it is built from with their own URLs, its height and peak, and related topics. A merged topic's slug leads to the topic it went into.",
    inputSchema: (meta) => ({
      type: "object",
      properties: {
        slug: {
          type: "string",
          pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$",
          description:
            "The last part of a topic page's address, /topic/<slug>, as get_board and search give it.",
        },
        language: languageArg(meta),
        limit: limitArg(30),
      },
      required: ["slug"],
      additionalProperties: false,
    }),
    run: topic,
  },
  {
    name: "search",
    title: "Search",
    description:
      "Search waves, the last 14 days of echoes, and the source groups by words in their headlines, summaries, titles and names.",
    inputSchema: (meta) => ({
      type: "object",
      properties: {
        query: { type: "string", minLength: 1, description: "The words to look for." },
        language: languageArg(meta),
        limit: limitArg(20),
      },
      required: ["query"],
      additionalProperties: false,
    }),
    run: search,
  },
];

const toolList = (meta: SiteMeta) =>
  TOOLS.map((t) => ({
    name: t.name,
    title: t.title,
    description: t.description,
    inputSchema: t.inputSchema(meta),
    annotations: { title: t.title, ...READ_ONLY },
  }));

const serverInfo = (meta: SiteMeta) => ({
  name: meta.siteName,
  title: meta.siteName,
  version: SERVER_VERSION,
});

const instructions = (meta: SiteMeta) =>
  `${meta.siteName} finds waves in the news: stories that enough independent sources carry at once. Start with get_board for what is up now, open one with get_topic, or use search. Every URL in an answer is a source's own or a page of the site; cite them.`;

/** A request's protocol version as `_meta` names it (modern), else null. */
function metaVersion(params: Json | undefined): string | null {
  const meta = params?._meta;
  if (meta === null || typeof meta !== "object") return null;
  const v = (meta as Json)[`${META}protocolVersion`];
  return typeof v === "string" ? v : null;
}

/** The answer to one JSON-RPC request, with the HTTP status it goes with. */
async function handleRequest(
  id: Id,
  method: string,
  params: Json | undefined,
  request: Request,
  ctx: Omit<ToolContext, "lang">,
): Promise<{ status: number; body: unknown }> {
  const header = request.headers.get("mcp-protocol-version");
  const requested = metaVersion(params);
  const modern =
    requested !== null ||
    method === "server/discover" ||
    (header !== null && (MODERN_VERSIONS as readonly string[]).includes(header));
  const unsupported = (v: string) => ({
    status: 400,
    body: rpcError(id, ERR.unsupportedVersion, "Unsupported protocol version", {
      supported: SUPPORTED,
      requested: v,
    }),
  });
  const mismatch = (what: string) => ({
    status: 400,
    body: rpcError(id, ERR.headerMismatch, `Header mismatch: ${what}`),
  });
  const methodHeader = request.headers.get("mcp-method");
  if (methodHeader !== null && methodHeader !== method)
    return mismatch(`Mcp-Method is ${methodHeader}, the body's method is ${method}`);
  if (modern) {
    const version = requested ?? header ?? MODERN_VERSIONS[0];
    if (header !== null && requested !== null && header !== requested)
      return mismatch(`MCP-Protocol-Version is ${header}, _meta names ${requested}`);
    if (!SUPPORTED.includes(version)) return unsupported(version);
  } else if (header !== null && method !== "initialize" && !SUPPORTED.includes(header)) {
    return unsupported(header);
  }
  const { meta } = ctx;
  const ok = (result: Json) => ({
    status: 200,
    body: {
      jsonrpc: "2.0",
      id,
      result: modern
        ? { resultType: "complete", ...result, _meta: { [`${META}serverInfo`]: serverInfo(meta) } }
        : result,
    },
  });
  const capabilities = { tools: { listChanged: false } };
  switch (method) {
    case "server/discover":
      return ok({
        supportedVersions: SUPPORTED,
        capabilities,
        instructions: instructions(meta),
        ttlMs: LIST_TTL_MS,
        cacheScope: "public",
      });
    case "initialize": {
      const asked = typeof params?.protocolVersion === "string" ? params.protocolVersion : "";
      const version = (LEGACY_VERSIONS as readonly string[]).includes(asked)
        ? asked
        : LEGACY_VERSIONS[0];
      return ok({
        protocolVersion: version,
        capabilities,
        serverInfo: serverInfo(meta),
        instructions: instructions(meta),
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok(
        modern
          ? { tools: toolList(meta), ttlMs: LIST_TTL_MS, cacheScope: "public" }
          : { tools: toolList(meta) },
      );
    case "tools/call": {
      const name = typeof params?.name === "string" ? params.name : "";
      const nameHeader = request.headers.get("mcp-name");
      if (nameHeader !== null && nameHeader !== name)
        return mismatch(`Mcp-Name is ${nameHeader}, the body's name is ${name}`);
      const tool = TOOLS.find((t) => t.name === name);
      if (tool === undefined)
        return { status: 200, body: rpcError(id, ERR.invalidParams, `Unknown tool: ${name}`) };
      const args =
        params?.arguments !== null && typeof params?.arguments === "object"
          ? (params.arguments as Json)
          : {};
      const lang = meta.languages.find((l) => l === args.language) ?? meta.defaultLanguage;
      const { data, error } = await tool.run(args, { ...ctx, lang });
      if (error !== undefined)
        return ok({ content: [{ type: "text", text: error }], isError: true });
      return ok({
        content: [{ type: "text", text: JSON.stringify(data) }],
        structuredContent: data,
        isError: false,
      });
    }
    default:
      // A modern server answers an unknown method with a 404 (Streamable HTTP, "Protocol Version Header").
      return {
        status: modern ? 404 : 200,
        body: rpcError(id, ERR.methodNotFound, `Method not found: ${method}`),
      };
  }
}

/**
 * The MCP endpoint. `q` is null when no query layer is configured: every
 * request is then a JSON-RPC error, as the API's reads are 404s.
 */
export async function serveMcp(
  request: Request,
  url: URL,
  q: ReadQueries | null,
  api: ApiOptions,
): Promise<Response> {
  // A browser page on another site may not drive the tools (DNS rebinding, transport "Security").
  const origin = request.headers.get("origin");
  if (origin !== null && origin !== url.origin) {
    return answer(rpcError(null, ERR.invalidRequest, "Origin not allowed"), 403);
  }
  if (request.method !== "POST") {
    return answer(
      rpcError(null, ERR.invalidRequest, "POST a JSON-RPC message to this endpoint"),
      405,
      { allow: "POST" },
    );
  }
  if (q === null)
    return answer(rpcError(null, ERR.internal, "The site has no data configured"), 503);
  const meta = await q.siteMeta();
  const over = await overLimit(request, "api", meta.apiRateLimit, api);
  if (over !== null) return over;
  let message: unknown;
  try {
    message = await request.json();
  } catch {
    return answer(rpcError(null, ERR.parse, "Parse error: the body is not JSON"), 400);
  }
  if (message === null || typeof message !== "object" || Array.isArray(message)) {
    return answer(rpcError(null, ERR.invalidRequest, "Send one JSON-RPC message per POST"), 400);
  }
  const m = message as Json;
  if (m.jsonrpc !== "2.0" || typeof m.method !== "string") {
    // A response, or no message at all: nothing this server asked for.
    return answer(rpcError(null, ERR.invalidRequest, "Invalid Request"), 400);
  }
  const params = m.params !== null && typeof m.params === "object" ? (m.params as Json) : undefined;
  // A notification (`notifications/initialized`, `notifications/cancelled`): accepted, nothing to answer.
  if (!("id" in m)) return new Response(null, { status: 202 });
  const id = m.id;
  if (typeof id !== "string" && typeof id !== "number") {
    return answer(rpcError(null, ERR.invalidRequest, "id is a string or a number"), 400);
  }
  try {
    const { status, body } = await handleRequest(id, m.method, params, request, {
      q,
      meta,
      origin: url.origin,
      request,
      api,
    });
    return answer(body, status);
  } catch (error) {
    console.error("[mcp] request failed", error instanceof Error ? error.name : "error");
    return answer(rpcError(id, ERR.internal, "Internal error"), 500);
  }
}

/** The server name in reverse-DNS form, as the server card and the MCP Registry want it. */
export const serverName = (hostname: string) => `${hostname.split(".").reverse().join(".")}/news`;

/**
 * The server card (MCP SEP-2127, AgentReady AR-ACT-04): what a client needs
 * before it connects, at `<endpoint>/server-card`.
 */
export function serveServerCard(url: URL, meta: SiteMeta): Response {
  const card = {
    $schema: "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
    name: serverName(url.hostname),
    version: SERVER_VERSION,
    description: "Waves in the news, found and ranked by code: the board, topics and search.",
    title: meta.siteName,
    websiteUrl: url.origin,
    ...(meta.sourceRepository === ""
      ? {}
      : { repository: { url: meta.sourceRepository, source: "github" } }),
    remotes: [
      { type: "streamable-http", url: url.origin + MCP_PATH, supportedProtocolVersions: SUPPORTED },
    ],
  };
  return new Response(`${JSON.stringify(card, null, 2)}\n`, {
    headers: { "content-type": "application/mcp-server-card+json; charset=utf-8" },
  });
}
