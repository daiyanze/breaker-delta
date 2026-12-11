/**
 * `bun run docs`: the docs on this machine (ADR 0028, section 2). It
 * writes `src/core/content.gen.ts` from `docs/guide` first, then serves it;
 * after another edit, start it again.
 *
 *   BD_DOCS_PORT   its port (default 8791; 8790 is the landing page)
 */
import { startDocs } from "./server.ts";

const docs = startDocs({ port: Number(process.env.BD_DOCS_PORT ?? 8791) });
console.log(`[docs] ${docs.url}`);
