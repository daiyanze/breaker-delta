/**
 * Cloudflare adapter for the docs, Worker `bd-docs` (ADR 0028, ADR 0018).
 * Its static files (`/client`, `/fonts`, `/icons`) are assets served before
 * the Worker runs (`assets` in wrangler.jsonc); every page reaches the core.
 * No binding of any kind.
 */
import { createDocs, type Docs } from "../core/docs.ts";

let docs: Docs | undefined;

export default {
  fetch(request: Request): Promise<Response> {
    docs ??= createDocs();
    return docs.fetch(request);
  },
} satisfies ExportedHandler;
