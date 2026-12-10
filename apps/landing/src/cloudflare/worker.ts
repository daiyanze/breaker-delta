/**
 * Cloudflare adapter for the landing page, Worker `bd-landing` (ADR 0026,
 * ADR 0018). Its static files (`/client`, `/fonts`, `/icons`) are assets
 * served before the Worker runs (`assets` in wrangler.jsonc); everything
 * else reaches the core. No database, no bucket. Each live beat's site is a
 * service binding named in its entry (`beats.ts`, wrangler.jsonc).
 */
import { BEATS } from "../core/beats.ts";
import { createLanding, type Landing } from "../core/landing.ts";
import { cloudflareBoards, type SiteBindings } from "./boards.ts";

export type Env = SiteBindings;

let landing: Landing | undefined;

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    landing ??= createLanding({
      beats: BEATS,
      boards: cloudflareBoards(env, () => caches.open("landing-boards")),
    });
    // The board cache's writes run after the answer (ADR 0026, section 4).
    return landing.fetch(request, (work) => ctx.waitUntil(work));
  },
} satisfies ExportedHandler<Env>;
