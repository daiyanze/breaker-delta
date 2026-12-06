// Criterion: "The simulation runs in `bun test` (or one script) in under
// five minutes and leaves no file behind." With it, from the summary:
// "Nothing is fetched and no hosted model is called."
//
// Real surface: the entry point (sim.mjs), run once with no data folder, the
// way a person would run the one script.
// - It exits 0 in under five minutes (wall clock, Bun's start included).
// - No file behind: the repository's files, untracked and ignored ones
//   included (`git status --ignored`), are the same before and after; its
//   temporary folder (TMPDIR, pointed at a fresh empty folder for the run)
//   is empty after.
// - Offline: every proxy variable points at a local listener that counts
//   connections, and no model key is set. Any outbound HTTP the script makes
//   with fetch goes through it; none must come. (A raw socket that ignores
//   the proxy variables is not seen.)
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { createServer } from "node:net";
import { cleanEnv, describeError, fail, pass, ROOT, simulate, tail, tempDir } from "./sim.mjs";

const LIMIT_MS = 5 * 60 * 1000;

const repoState = () =>
  spawnSync("git", ["status", "--porcelain", "--ignored", "--untracked-files=all"], {
    cwd: ROOT,
    encoding: "utf8",
  }).stdout;

/** Every file under a folder, relative paths. */
function filesUnder(dir, prefix = "") {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = `${prefix}${entry.name}`;
    if (entry.isDirectory()) out.push(`${rel}/`, ...filesUnder(`${dir}/${entry.name}`, `${rel}/`));
    else out.push(rel);
  }
  return out;
}

const tmp = tempDir("bd-m6-01a-tmp-");
const connections = [];
const proxy = createServer((socket) => {
  socket.once("data", (chunk) => {
    connections.push(String(chunk).split("\r\n")[0].slice(0, 120));
    socket.destroy();
  });
  socket.on("error", () => {});
});
let failure = null;
let proved = null;
try {
  await new Promise((ok) => proxy.listen(0, "127.0.0.1", ok));
  const proxyUrl = `http://127.0.0.1:${proxy.address().port}`;
  const env = cleanEnv({
    TMPDIR: tmp.dir,
    TMP: tmp.dir,
    TEMP: tmp.dir,
    HTTP_PROXY: proxyUrl,
    HTTPS_PROXY: proxyUrl,
    http_proxy: proxyUrl,
    https_proxy: proxyUrl,
    ALL_PROXY: proxyUrl,
    NO_PROXY: "",
    no_proxy: "",
  });
  for (const key of Object.keys(env)) {
    if (/API_KEY|_TOKEN$|^OPENAI|^ANTHROPIC|^OPENROUTER|^GEMINI|^GOOGLE_API/i.test(key)) {
      delete env[key];
    }
  }
  const before = repoState();
  const run = await simulate([], { env, timeoutMs: LIMIT_MS + 60_000 });
  const after = repoState();
  const left = filesUnder(tmp.dir);
  if (run.code !== 0) {
    failure = `the simulation exited ${run.code ?? run.signal} after ${(run.ms / 1000).toFixed(0)} s\n${tail(run.output)}`;
  } else if (run.ms >= LIMIT_MS) {
    failure = `the simulation took ${(run.ms / 1000).toFixed(0)} s, not under five minutes`;
  } else if (before !== after) {
    const was = new Set(before.split("\n"));
    const added = after.split("\n").filter((l) => !was.has(l));
    failure = `the simulation changed the repository's files: ${JSON.stringify(added.slice(0, 6))}`;
  } else if (left.length > 0) {
    failure = `the simulation left files in its temporary folder: ${JSON.stringify(left.slice(0, 6))}`;
  } else if (connections.length > 0) {
    failure = `the simulation made ${connections.length} outbound requests, e.g. ${JSON.stringify(connections.slice(0, 3))}`;
  } else {
    proved = `one script (bun scripts/simulate.ts) finished in ${(run.ms / 1000).toFixed(1)} s with exit 0, left no file in the repository or its temporary folder, and made no outbound request`;
  }
} catch (err) {
  failure = describeError(err);
} finally {
  proxy.close();
  tmp.done();
}
if (failure !== null) fail(failure);
pass(proved);
