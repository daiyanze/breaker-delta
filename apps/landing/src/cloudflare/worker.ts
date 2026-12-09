/**
 * Cloudflare adapter for the landing page, Worker `bd-landing` (ADR 0026,
 * ADR 0018). Its static files (`/client`, `/fonts`, `/icons`) are assets
 * served before the Worker runs (`assets` in wrangler.jsonc); everything
 * else reaches the core. No database, no bucket.
 */
import { createLanding } from "../core/landing.ts";

export interface Env {
  /** The beat the page links to and reads (wrangler.jsonc `vars`). */
  BEAT_ORIGIN: string;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return createLanding({ beatOrigin: env.BEAT_ORIGIN }).fetch(request);
  },
} satisfies ExportedHandler<Env>;
