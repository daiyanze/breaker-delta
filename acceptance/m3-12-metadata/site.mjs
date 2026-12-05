// Helper for the checks (not a check): runs serve.ts with bun and hands back
// what it printed, plus a stop() that closes it (serve.ts deletes its data).
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export function startSite() {
  return new Promise((resolve, reject) => {
    const child = spawn("bun", [join(here, "serve.ts")], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    let started = false;
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`site did not start in 60 s: ${err.slice(-2000)}`));
    }, 60_000);
    child.stderr.on("data", (d) => {
      err += d;
    });
    child.stdout.on("data", (d) => {
      if (started) return;
      out += d;
      const nl = out.indexOf("\n");
      if (nl === -1) return;
      started = true;
      clearTimeout(timer);
      resolve({
        ...JSON.parse(out.slice(0, nl)),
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
      if (!started) reject(new Error(`site exited with ${code}: ${err.slice(-2000)}`));
    });
  });
}
