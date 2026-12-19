/**
 * The read API's contract (AgentReady AR-ACT-02): an OpenAPI 3.1 document
 * for `/api/v1`, served at `/openapi.json`. Its schemas are made from the
 * read contracts' Zod schemas, the ones the API's answers pass, so the
 * contract and the answers cannot drift apart: a field added to a read
 * model is in the document on the next deploy.
 *
 * The rate limit is the `apiRateLimit` setting (invariant 9), read from
 * `SiteMeta` like the API's own count.
 */
import { EditionSchema, type SiteMeta, TopicLookupSchema } from "@bd/contracts";
import { API_PREFIX, API_WINDOW_MS } from "./api.ts";

export const OPENAPI_PATH = "/openapi.json";

/** OpenAPI's media type (OpenAPI Initiative registration). */
export const OPENAPI_TYPE = "application/vnd.oai.openapi+json";

type Json = { [key: string]: unknown };

/** A schema for embedding: Zod's JSON Schema (2020-12, OpenAPI 3.1's dialect) without `$schema`. */
function embedded(schema: { toJSONSchema(): Json }): Json {
  const { $schema: _, ...rest } = schema.toJSONSchema();
  return rest;
}

/** Built once: the read contracts do not change while the Worker or the process runs. */
let schemas: Json | null = null;
function componentSchemas(): Json {
  schemas ??= {
    Edition: embedded(EditionSchema),
    TopicLookup: embedded(TopicLookupSchema),
    Error: {
      type: "object",
      properties: { error: { type: "string" } },
      required: ["error"],
      additionalProperties: false,
    },
  };
  return schemas;
}

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: Json, description: string) => ({
  description,
  content: { "application/json": { schema } },
});

/** The answers every operation shares: not found, a method other than GET or HEAD, too many requests. */
const ERRORS = {
  "404": { $ref: "#/components/responses/NotFound" },
  "405": { $ref: "#/components/responses/ReadOnly" },
  "429": { $ref: "#/components/responses/TooManyRequests" },
};

/** The OpenAPI document for this site's API, at `origin`. */
export function openApiDocument(
  origin: string,
  meta: Pick<SiteMeta, "siteName" | "apiRateLimit" | "docsUrl">,
): Json {
  const perMinute = meta.apiRateLimit;
  return {
    openapi: "3.1.0",
    info: {
      title: `${meta.siteName} read API`,
      version: API_PREFIX.split("/").pop() ?? "v1",
      summary: "The JSON the site's pages are built from: the board and every topic.",
      description: [
        "Read-only: GET and HEAD only, and nothing needs a key.",
        "An answer is the read model the pages use, unchanged. Summaries come in every language the site writes in, so there is no language prefix.",
        `One client may make ${perMinute} requests per ${API_WINDOW_MS / 1000} seconds; past that the answer is a 429 with Retry-After.`,
        "Wave detection, height and rank are computed by code; a summary cites sources by their own items.",
      ].join("\n\n"),
      license: { name: "Apache-2.0", identifier: "Apache-2.0" },
    },
    ...(meta.docsUrl === ""
      ? {}
      : { externalDocs: { description: "The site's docs", url: meta.docsUrl } }),
    servers: [{ url: origin }],
    paths: {
      [`${API_PREFIX}/board`]: {
        get: {
          operationId: "getBoard",
          summary: "The current edition",
          description:
            "Every wave that is up, tallest first, the waves formed today and the early signals. A 404 before the first run, or when the latest run is too old to show.",
          responses: { "200": json(ref("Edition"), "The current edition"), ...ERRORS },
        },
      },
      [`${API_PREFIX}/topics/{slug}`]: {
        get: {
          operationId: "getTopic",
          summary: "One topic",
          description:
            "A topic with its echoes, its summaries in every language and its wave's history. `kind` is `redirect` when the topic was merged into another: read `to` instead.",
          parameters: [
            {
              name: "slug",
              in: "path",
              required: true,
              description: "The last part of a topic page's address, /topic/<slug>.",
              schema: { type: "string", pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$" },
            },
          ],
          responses: { "200": json(ref("TopicLookup"), "The topic"), ...ERRORS },
        },
      },
    },
    components: {
      schemas: componentSchemas(),
      responses: {
        NotFound: json(ref("Error"), "No such path, or nothing at it"),
        ReadOnly: {
          ...json(ref("Error"), "A method other than GET or HEAD"),
          headers: { Allow: { schema: { type: "string", const: "GET, HEAD" } } },
        },
        TooManyRequests: {
          ...json(ref("Error"), "Too many requests from this client"),
          headers: {
            "Retry-After": {
              description: "Seconds to wait before the next request",
              schema: { type: "integer", minimum: 1 },
            },
          },
        },
      },
    },
  };
}

export function serveOpenApi(url: URL, meta: SiteMeta): Response {
  return new Response(`${JSON.stringify(openApiDocument(url.origin, meta), null, 2)}\n`, {
    headers: { "content-type": `${OPENAPI_TYPE}; charset=utf-8` },
  });
}
