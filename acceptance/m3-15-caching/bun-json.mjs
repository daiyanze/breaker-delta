// Helper for the checks (not a check): runs a TypeScript helper next to this
// file with bun and returns the one JSON line it prints last on stdout.
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export function runHelper(file, timeoutMs = 180_000) {
  return new Promise((resolve, reject) => {
    const child = spawn("bun", [join(here, file)], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`${file} did not finish in ${timeoutMs / 1000} s: ${err.slice(-2000)}`));
    }, timeoutMs);
    child.stdout.on("data", (d) => {
      out += d;
    });
    child.stderr.on("data", (d) => {
      err += d;
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      const line = out.trim().split("\n").pop() ?? "";
      if (code !== 0) {
        reject(new Error(`${file} exited with ${code}: ${(err || out).slice(-2000)}`));
        return;
      }
      try {
        resolve(JSON.parse(line));
      } catch {
        reject(new Error(`${file} printed no JSON: ${out.slice(-2000)} ${err.slice(-2000)}`));
      }
    });
  });
}
