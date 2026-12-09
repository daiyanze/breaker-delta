/**
 * `bun run landing`: the landing page on this machine (ADR 0026). It is
 * the official site's page, not part of an instance, so `bun run local`
 * does not start it.
 *
 *   BD_LANDING_PORT   its port (default 8790; 8789 is the model bridge)
 *   BD_BEAT_ORIGIN    where the first live beat is reached (default the
 *                     local site, http://localhost:${BD_WEB_PORT ?? 8788});
 *                     the other beats keep their public origins
 */
import { BEATS, liveBeats, withOrigins } from "../core/beats.ts";
import { startLanding } from "./server.ts";

const env = process.env;
const landing = startLanding({
  port: Number(env.BD_LANDING_PORT ?? 8790),
  beats: localBeats(),
});
console.log(`[landing] ${landing.url}`);

function localBeats() {
  // `parseBeats` refuses a list with no live beat, so there is a first.
  const [first] = liveBeats(BEATS);
  if (first === undefined) throw new Error("no live beat");
  const origin = env.BD_BEAT_ORIGIN ?? `http://localhost:${Number(env.BD_WEB_PORT ?? 8788)}`;
  return withOrigins(BEATS, { [first.slug]: origin });
}
