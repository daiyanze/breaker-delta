// Helper (not a check): starts `bun run local` the way a self-hoster does,
// with fixture sources, the fake model driver and free ports, in a temporary
// data folder that `stop()` removes. No network, no secret.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function launch(extraEnv = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), "bd-m4-01-"));
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith("BD_") || key.startsWith("DESK_")) delete env[key];
  }
  Object.assign(env, {
    BD_DATA_DIR: dataDir,
    BD_SOURCES: "fixtures",
    BD_PORT: "0",
    BD_WEB_PORT: "0",
    BD_TICK_SECONDS: "3600",
    MODEL_DRIVER: "fake",
    READ_SOURCE: "fixtures",
    ...extraEnv,
  });
  const child = spawn("bun", ["apps/local/start.ts"], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  let urls;
  try {
    urls = await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`launcher did not start:\n${output}`)),
        60000,
      );
      const read = (chunk) => {
        output += chunk;
        const m = /\[local\] pipeline (\S+), site (\S+),/.exec(output);
        if (m) {
          clearTimeout(timer);
          resolve({ pipeline: m[1], site: m[2] });
        }
      };
      child.stdout.on("data", read);
      child.stderr.on("data", read);
      child.on("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`launcher exited with ${code}:\n${output}`));
      });
    });
  } catch (err) {
    child.kill("SIGKILL");
    rmSync(dataDir, { recursive: true, force: true });
    throw err;
  }
  return {
    ...urls,
    output: () => output,
    async stop() {
      child.removeAllListeners("exit");
      if (child.exitCode === null && child.signalCode === null) {
        await new Promise((resolve) => {
          child.once("exit", resolve);
          child.kill("SIGKILL");
        });
      }
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}
