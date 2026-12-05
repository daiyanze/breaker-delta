/**
 * A launcher whose site never reads the database: the real pipeline (one
 * start-up tick, as `apps/local/start.ts` runs it) beside a site that serves
 * the placeholder for every page. `fullRun` started on it must report the
 * placeholder (criterion 6). It reads the same environment and prints the
 * same start line as the real launcher.
 */
import { resolve } from "node:path";
import { startPipeline } from "../../apps/pipeline/src/local/index.ts";
import { handle } from "../../apps/web/src/select.ts";

const env = process.env;
const dataDir = resolve(env.BD_DATA_DIR ?? ".bd-data");

// `handle` with no data: the placeholder, before and after this request.
const placeholder = await (await handle(new Request("http://bd.test/"), {})).text();
if (!placeholder.includes("2.0 scaffold")) {
  console.error("[placeholder-launcher] handle() with no data is not the placeholder");
  process.exit(2);
}

const server = Bun.serve({
  port: Number(env.BD_WEB_PORT ?? 0),
  hostname: "127.0.0.1",
  fetch: (request) =>
    new URL(request.url).pathname === "/health"
      ? Response.json({ ok: true })
      : new Response(placeholder, { headers: { "content-type": "text/html; charset=utf-8" } }),
});
const site = {
  url: `http://${server.hostname}:${server.port}`,
  async purge() {
    return { purged: 0 };
  },
  async stop() {
    await server.stop();
  },
};
const pipeline = startPipeline({
  dataDir,
  port: Number(env.BD_PORT ?? 0),
  tickSeconds: Number(env.BD_TICK_SECONDS ?? 3600),
  vars: { MODEL_DRIVER: env.MODEL_DRIVER },
  sources: env.BD_SOURCES === "live" ? "live" : "fixtures",
  site,
});

console.log(`[local] pipeline ${pipeline.url}, site ${site.url}, data in ${dataDir}`);

async function stop() {
  await pipeline.stop();
  await site.stop();
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
