/**
 * `bun run landing`: the landing page on this machine (ADR 0026). It is
 * the official site's page, not part of an instance, so `bun run local`
 * does not start it.
 *
 *   BD_LANDING_PORT   its port (default 8790; 8789 is the model bridge)
 *   BD_BEAT_ORIGIN    the beat it links to and reads (default the local
 *                     site, http://localhost:${BD_WEB_PORT ?? 8788})
 */
import { startLanding } from "./server.ts";

const env = process.env;
const landing = startLanding({
  port: Number(env.BD_LANDING_PORT ?? 8790),
  beatOrigin: env.BD_BEAT_ORIGIN ?? `http://localhost:${Number(env.BD_WEB_PORT ?? 8788)}`,
});
console.log(`[landing] ${landing.url}`);
