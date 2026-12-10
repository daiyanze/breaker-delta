// Helper (not a check): starts `bun run local` the way a self-hoster does
// (apps/local/start.ts), with fixture sources, the fake model driver and
// free ports, in a temporary data folder that `stop()` removes, with the
// desk's sign-in set to one of its four methods through configuration.
// No network, no secret: the password and the proxy secret are made here,
// and Cloudflare Access is answered in process by `access-preload.ts`.
// `headers` are what the method's front door adds to every request (the
// proxy's user and secret, the Access token); `password` is for the
// password method's sign-in form.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const METHODS = ["local", "password", "access", "proxy"];
export const EDITOR = "editor@example.test";

function methodEnv(method) {
  const secret = randomBytes(12).toString("hex");
  switch (method) {
    case "local":
      return { env: { DESK_SIGN_IN: "local" }, headers: {} };
    case "password":
      return { env: { DESK_SIGN_IN: "password", DESK_PASSWORD: secret }, headers: {} };
    case "proxy":
      return {
        env: { DESK_SIGN_IN: "proxy", DESK_PROXY_SECRET: secret, DESK_EDITORS: EDITOR },
        headers: { "x-forwarded-user": EDITOR, "x-desk-proxy-secret": secret },
      };
    case "access":
      return {
        env: {
          DESK_SIGN_IN: "access",
          DESK_ACCESS_TEAM: "desk-signin.cloudflareaccess.com",
          DESK_ACCESS_AUD: secret,
          DESK_EDITORS: EDITOR,
        },
        headers: {},
        preload: true,
      };
    default:
      throw new Error(`unknown method ${method}`);
  }
}

export async function launch(method = "local") {
  const setup = methodEnv(method);
  const dataDir = mkdtempSync(join(tmpdir(), "bd-desk-signin-"));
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
    ...setup.env,
  });
  const args = setup.preload
    ? ["--preload", "./acceptance/desk-signin/access-preload.ts", "apps/local/start.ts"]
    : ["apps/local/start.ts"];
  const child = spawn("bun", args, { env, stdio: ["ignore", "pipe", "pipe"] });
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
  const headers = { ...setup.headers };
  if (setup.preload) {
    const m = /\[desk-signin\] access-token (\S+)/.exec(output);
    if (!m) throw new Error(`no Access token from the preload:\n${output}`);
    headers["cf-access-jwt-assertion"] = m[1];
  }
  return {
    ...urls,
    method,
    headers,
    password: setup.env.DESK_PASSWORD ?? null,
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
