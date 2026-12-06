// Helper (not a check), run with Bun: one stand-in Workers isolate. It loads
// bd-web's Cloudflare adapter (`apps/web/src/cloudflare/worker.ts`) in its
// own process, so it has its own module state, as a separate isolate has.
// `cloudflare:workers` exists only in the Workers runtime, so Bun gets a
// stand-in base class, as `worker.test.ts` does.
//
// argv[2] (JSON): { env: {...}, limiters: [name...], counter: "http://127.0.0.1:port" }
// Each name in `limiters` is bound in `env` to a fake Rate Limiting binding
// ({ limit({ key }) -> { success } }) whose counts live in the parent's
// counter, shared by every isolate, as the real binding's are.
// stdin: one JSON request per line { path, ip }; stdout: one JSON line
// { status } per request. A line "ready" is printed once loaded.
import { plugin } from "bun";

plugin({
  name: "cloudflare-workers-stand-in",
  setup(build) {
    build.module("cloudflare:workers", () => ({
      loader: "object",
      exports: {
        WorkerEntrypoint: class {
          constructor(ctx, env) {
            this.ctx = ctx;
            this.env = env;
          }
        },
      },
    }));
  },
});

const input = JSON.parse(process.argv[2]);
const env = { ...input.env };
for (const name of input.limiters) {
  env[name] = {
    async limit(options) {
      const key = String(options?.key ?? "");
      const url = `${input.counter}/limit?name=${encodeURIComponent(name)}&key=${encodeURIComponent(key)}`;
      return await (await fetch(url)).json();
    },
  };
}
const { default: worker } = await import("../../apps/web/src/cloudflare/worker.ts");
const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} };
console.log("ready");
for await (const line of console) {
  if (line.trim() === "") continue;
  const r = JSON.parse(line);
  let status;
  try {
    const res = await worker.fetch(
      new Request(`https://bd.test${r.path}`, { headers: { "cf-connecting-ip": r.ip } }),
      env,
      ctx,
    );
    status = res.status;
    await res.arrayBuffer();
  } catch (error) {
    status = `threw ${error?.name ?? typeof error}`;
  }
  console.log(JSON.stringify({ status }));
}
