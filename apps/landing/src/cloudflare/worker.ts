/**
 * Cloudflare adapter for the landing page, Worker `bd-landing` (ADR 0026,
 * ADR 0018). Its static files (`/client`, `/fonts`, `/icons`) are assets
 * served before the Worker runs (`assets` in wrangler.jsonc); everything
 * else reaches the core. No database, no bucket.
 */
import { BEATS } from "../core/beats.ts";
import { createLanding } from "../core/landing.ts";

/** Bindings come with #481 (the beats' sites) and #487 (their subscriptions). */
export type Env = Record<string, never>;

const landing = createLanding({ beats: BEATS });

export default {
  fetch(request: Request): Promise<Response> {
    return landing.fetch(request);
  },
} satisfies ExportedHandler<Env>;
