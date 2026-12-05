// Helper for the checks (not a check): runs serve.ts with bun and hands back
// its URL and expected read models, plus the endpoint paths the checks try.
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/** Accepted paths per read model; the first that answers 200 is used. */
export const ENDPOINTS = {
  board: ["/api/v1/board", "/api/v1/edition", "/api/v1/editions/latest"],
  changes: ["/api/v1/changes"],
  topic: (slug) => [`/api/v1/topics/${slug}`],
  trackRecord: ["/api/v1/track-record", "/api/v1/record", "/api/v1/trackrecord"],
};

export function startSite() {
  return new Promise((resolve, reject) => {
    const child = spawn("bun", [join(here, "serve.ts")], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`site did not start in 60 s: ${err.slice(-2000)}`));
    }, 60_000);
    child.stderr.on("data", (d) => {
      err += d;
    });
    child.stdout.on("data", (d) => {
      out += d;
      const nl = out.indexOf("\n");
      if (nl === -1) return;
      clearTimeout(timer);
      const info = JSON.parse(out.slice(0, nl));
      resolve({
        ...info,
        stop: () =>
          new Promise((done) => {
            child.on("exit", done);
            child.stdin.end();
            setTimeout(() => child.kill(), 5_000).unref();
          }),
      });
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`site exited with ${code} before starting: ${err.slice(-2000)}`));
    });
  });
}

/** Finds the first accepted path that answers 200 with JSON; null if none. */
export async function findEndpoint(base, paths) {
  const tried = [];
  for (const path of paths) {
    const res = await fetch(base + path);
    const type = res.headers.get("content-type") ?? "";
    tried.push(`${path} ${res.status} ${type}`);
    if (res.status === 200 && type.includes("application/json")) {
      return { path, body: await res.json(), tried };
    }
    await res.arrayBuffer();
  }
  return { path: null, body: null, tried };
}
