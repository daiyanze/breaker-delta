// Helper (not a check), run with Bun: sends requests to bd-web's Cloudflare
// adapter (`apps/web/src/cloudflare/worker.ts`) the way the Workers runtime
// does, and prints each response's status, location and body as JSON.
// `cloudflare:workers` exists only in the Workers runtime, so Bun gets a
// stand-in base class, as `worker.test.ts` does.
//
// Input (argv[2], JSON): { env: {...}, requests: [{ method, url, headers, body }] }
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
const { default: worker } = await import("../../apps/web/src/cloudflare/worker.ts");
const results = [];
for (const r of input.requests) {
  const res = await worker.fetch(
    new Request(r.url, { method: r.method ?? "GET", headers: r.headers ?? {}, body: r.body }),
    input.env ?? {},
    { waitUntil() {}, passThroughOnException() {} },
  );
  results.push({
    label: r.label ?? "",
    method: r.method ?? "GET",
    url: r.url,
    status: res.status,
    location: res.headers.get("location"),
    body: await res.text(),
  });
}
console.log(JSON.stringify(results));
