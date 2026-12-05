// Helper for the M5-01 checks: build the single-file executable with the
// project's packaging command, copy it out of the repository, run it as a
// user would, and clean up everything it made.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export const root = realpathSync(resolve("."));
const ext = process.platform === "win32" ? ".exe" : "";

/** `bun run build:local`, then the executable copied into a fresh temporary folder. */
export function buildExecutable() {
  const hadDist = existsSync(join(root, "dist"));
  const before = new Set(readdirSync(root));
  const build = spawnSync("bun", ["run", "build:local"], { cwd: root, encoding: "utf8" });
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), "bd-m5-01-")));
  try {
    if (build.status !== 0) {
      throw new Error(`bun run build:local failed:\n${build.stdout}\n${build.stderr}`);
    }
    const exe = join(tmp, `breaker-delta${ext}`);
    copyFileSync(join(root, "dist", `breaker-delta${ext}`), exe);
    return { tmp, exe };
  } catch (err) {
    rmSync(tmp, { recursive: true, force: true });
    throw err;
  } finally {
    // Leave no file behind: the build output and Bun's `.*.bun-build` leftovers.
    for (const name of readdirSync(root)) {
      if (!before.has(name) && name.endsWith(".bun-build")) {
        rmSync(join(root, name), { force: true });
      }
    }
    if (!hadDist) rmSync(join(root, "dist"), { recursive: true, force: true });
  }
}

export function freePort() {
  return new Promise((ok, fail) => {
    const server = createServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => ok(port));
    });
  });
}

/** An environment with nothing from this machine's user: home and app-data folders under `home`. */
export function userEnv(home) {
  return {
    HOME: home,
    USERPROFILE: home,
    APPDATA: join(home, "AppData", "Roaming"),
    LOCALAPPDATA: join(home, "AppData", "Local"),
    XDG_DATA_HOME: join(home, ".local", "share"),
    XDG_CONFIG_HOME: join(home, ".config"),
    XDG_STATE_HOME: join(home, ".local", "state"),
    // No bun on PATH: the user has only the downloaded file.
    PATH: process.platform === "win32" ? process.env.SystemRoot || "C:\\Windows" : "/usr/bin:/bin",
    ...(process.platform === "win32" ? { SystemRoot: process.env.SystemRoot } : {}),
    TMPDIR: process.env.TMPDIR || tmpdir(),
    // No network, no provider (as scripts/exe-smoke.ts runs it).
    BD_TICK_SECONDS: "86400",
    BD_SOURCES: "fixtures",
    MODEL_DRIVER: "fake",
    READ_SOURCE: "fixtures",
    FIXTURE_SET: "busy",
  };
}

/** Start the executable; resolves once the pipeline's /health and the site's / answer. */
export async function start(argv, { cwd, env }) {
  const pipelinePort = await freePort();
  const sitePort = await freePort();
  const bridgePort = await freePort();
  const proc = spawn(argv[0], argv.slice(1), {
    cwd,
    env: {
      ...env,
      BD_PORT: String(pipelinePort),
      BD_WEB_PORT: String(sitePort),
      BD_BRIDGE_PORT: String(bridgePort),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  proc.stdout.on("data", (b) => {
    log += b;
  });
  proc.stderr.on("data", (b) => {
    log += b;
  });
  const exited = new Promise((ok) => proc.once("exit", ok));
  const pipeline = `http://127.0.0.1:${pipelinePort}`;
  const site = `http://127.0.0.1:${sitePort}`;
  const instance = {
    pipeline,
    site,
    log: () => log,
    async stop() {
      if (proc.exitCode === null && proc.signalCode === null) proc.kill("SIGTERM");
      const timer = setTimeout(() => proc.kill("SIGKILL"), 15000);
      await exited;
      clearTimeout(timer);
    },
  };
  for (let i = 0; i < 240; i++) {
    if (proc.exitCode !== null) break;
    try {
      const h = await fetch(`${pipeline}/health`);
      const s = await fetch(`${site}/`);
      await s.arrayBuffer();
      if (h.ok && s.status === 200) return instance;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  await instance.stop();
  throw new Error(`the executable did not start its pipeline and site:\n${log}`);
}

/** Polls /health until the last run is done; returns it. */
export async function firstRunDone(instance) {
  for (let i = 0; i < 240; i++) {
    const body = await (await fetch(`${instance.pipeline}/health`)).json();
    if (body.lastRun && body.lastRun.status === "done") return body.lastRun;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`no run finished:\n${instance.log()}`);
}

/** Every file under `dir`, as paths. */
export function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}
