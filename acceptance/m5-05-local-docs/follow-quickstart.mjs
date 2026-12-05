// Criterion: "Someone new to the project gets it running by following the docs."
//
// A newcomer opens README.md. The check finds the Quickstart there, or in a
// document README.md links to, takes the shell commands of that section in
// order and runs them as written, with a fresh home folder, until the
// address the Quickstart tells the reader to open answers with the site's
// page. What a newcomer would fetch from the network is replaced by what is
// already here, so the check needs no network:
//   - installing Bun: Bun is already installed (it runs this check);
//   - `git clone` and the `cd` into the clone: the check runs in this checkout;
//   - `bun install`: the dependencies are already installed;
//   - downloading the release file: the same file, built with `bun run build:local`
//     and packed as release.yml packs it.
// Commands for another OS (Windows, PowerShell) are skipped. Sources are the
// recorded fixtures and the model the fake driver (unless the Quickstart sets
// them), so nothing real is fetched and no provider is called. Everything the
// commands create in the checkout is removed after.
import { spawn, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";

const root = realpathSync(resolve("."));
const ext = process.platform === "win32" ? ".exe" : "";
const START_TIMEOUT_MS = 240_000;

function fail(message) {
  throw new Error(message);
}

// ---------------------------------------------------------------- the docs

function read(path) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

/** Markdown files README.md links to with a relative link, README.md first. */
function docsFromReadme() {
  const readme = join(root, "README.md");
  const text = read(readme);
  if (text === null) fail("there is no README.md for a newcomer to start from");
  const files = [readme];
  for (const m of text.matchAll(/\]\(\s*<?([^)\s>#]+\.md)(?:#[^)\s>]*)?>?\s*\)/g)) {
    const target = m[1];
    if (/^[a-z]+:/i.test(target)) continue;
    const path = resolve(root, target);
    if (path.startsWith(root) && existsSync(path) && !files.includes(path)) files.push(path);
  }
  return files;
}

/** Every Markdown file under docs/ and the root, to say where a Quickstart is when README.md does not lead to it. */
function allDocs() {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name.startsWith(".")) continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith(".md")) out.push(p);
    }
  };
  if (existsSync(join(root, "docs"))) walk(join(root, "docs"));
  for (const name of readdirSync(root)) if (name.endsWith(".md")) out.push(join(root, name));
  return out;
}

const QUICKSTART = /^(#{1,6})\s+.*\bquick[\s-]?start\b/i;

/** The Quickstart section of a Markdown text: its lines up to the next heading of the same or a higher level. */
function quickstartSection(text) {
  const lines = text.split(/\r?\n/);
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) inFence = !inFence;
    if (inFence) continue;
    const m = lines[i].match(QUICKSTART);
    if (!m) continue;
    const level = m[1].length;
    const body = [];
    let fence = false;
    for (let j = i + 1; j < lines.length; j++) {
      if (/^\s*(```|~~~)/.test(lines[j])) fence = !fence;
      const h = !fence && lines[j].match(/^(#{1,6})\s/);
      if (h && h[1].length <= level) break;
      body.push(lines[j]);
    }
    return { heading: lines[i].trim(), body };
  }
  return null;
}

const SHELL_TAGS = new Set([
  "",
  "sh",
  "bash",
  "shell",
  "zsh",
  "console",
  "terminal",
  "shell-session",
]);
const OTHER_OS_TAGS = new Set(["powershell", "ps", "ps1", "pwsh", "cmd", "bat", "batch"]);

/** The shell commands of the section's code blocks, in order. */
function commandsOf(body) {
  const blocks = [];
  let current = null;
  for (const line of body) {
    const fence = line.match(/^\s*(```|~~~)\s*([\w-]*)/);
    if (fence) {
      if (current) {
        blocks.push(current);
        current = null;
      } else {
        current = { tag: fence[2].toLowerCase(), lines: [] };
      }
      continue;
    }
    if (current) current.lines.push(line);
  }
  const commands = [];
  for (const block of blocks) {
    if (OTHER_OS_TAGS.has(block.tag)) continue;
    if (!SHELL_TAGS.has(block.tag)) continue;
    const prompted = block.lines.some((l) => /^\s*[$%]\s/.test(l));
    for (const raw of block.lines) {
      let line = raw.trim();
      if (prompted) {
        if (!/^[$%]\s/.test(line)) continue; // output, not a command
        line = line.replace(/^[$%]\s+/, "");
      }
      if (line === "" || line.startsWith("#")) continue;
      commands.push(line);
    }
  }
  return commands;
}

function siteAddress(body) {
  const text = body.join("\n");
  const m = text.match(/https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?[^\s)`'"<>]*/);
  return m ? m[0].replace(/[.,;:]+$/, "") : null;
}

// ------------------------------------------------- what a newcomer fetches

const os = { darwin: "macos", linux: "linux", win32: "windows" }[process.platform];
const otherOs = ["macos", "darwin", "linux", "windows", "win32", "win64"].filter(
  (n) => !(os === "macos" ? ["macos", "darwin"] : [os]).includes(n),
);

function forAnotherOs(line) {
  const l = line.toLowerCase();
  if (/\.exe\b|powershell|\biwr\b|invoke-webrequest|\$env:/.test(l) && os !== "windows")
    return true;
  return otherOs.some((n) => new RegExp(`[-_/]${n}\\b`).test(l));
}

function isBunInstaller(line) {
  return /bun\.sh\/install|bun\.com\/install|brew install .*\bbun\b|npm (i|install) .*-g .*\bbun\b|\bscoop install bun\b/.test(
    line,
  );
}

function isDownload(line) {
  return (
    /^(curl|wget)\b/.test(line) ||
    /\bgh release download\b/.test(line) ||
    /^gh\s+release\b/.test(line)
  );
}

/** The file name a download command writes. */
function downloadName(line) {
  const o = line.match(/(?:^|\s)(?:-o|--output|-O)\s+("?)([^\s"]+)\1/);
  if (o && !/^-/.test(o[2])) return o[2];
  const url = line.match(/https?:\/\/[^\s"']+/);
  if (url) return basename(new URL(url[0]).pathname);
  const arch = process.arch === "arm64" ? "arm64" : "x64";
  return `breaker-delta-${os}-${arch}.tar.gz`;
}

let built = null;
/** The release file, built here: `bun run build:local`, packed as release.yml packs it when the name is a tarball. */
function releaseFile(name, scratch) {
  if (!built) {
    const hadDist = existsSync(join(root, "dist"));
    const r = spawnSync("bun", ["run", "build:local"], { cwd: root, encoding: "utf8" });
    try {
      if (r.status !== 0) fail(`bun run build:local failed:\n${r.stdout}\n${r.stderr}`);
      built = join(scratch, `breaker-delta${ext}`);
      copyFileSync(join(root, "dist", `breaker-delta${ext}`), built);
    } finally {
      if (!hadDist) rmSync(join(root, "dist"), { recursive: true, force: true });
    }
  }
  const out = join(scratch, "download", name);
  mkdirSync(dirname(out), { recursive: true });
  if (/\.(tar\.gz|tgz)$/.test(name)) {
    const t = spawnSync("tar", ["-czf", out, "-C", dirname(built), basename(built)]);
    if (t.status !== 0) fail("could not pack the release file");
  } else if (name.endsWith(".zip")) {
    const z = spawnSync("zip", ["-j", out, built]);
    if (z.status !== 0) fail("could not zip the release file");
  } else {
    copyFileSync(built, out);
  }
  return out;
}

/** The commands as a shell script, with what needs the network replaced. */
function script(commands, scratch) {
  const out = ["set -e"];
  const shown = [];
  const notes = [];
  let cloned = null;
  for (const line of commands) {
    if (forAnotherOs(line)) {
      notes.push(`skipped for another OS: ${line}`);
      continue;
    }
    if (isBunInstaller(line)) {
      notes.push(`Bun already installed: ${line}`);
      continue;
    }
    const clone = line.match(/^git clone\s+(?:\S+\s+)*?(\S+?)(?:\.git)?(?:\s+(\S+))?\s*$/);
    if (/^git clone\b/.test(line) && clone) {
      cloned = clone[2] ?? basename(clone[1]);
      notes.push(`in this checkout instead of: ${line}`);
      continue;
    }
    const cd = line.match(/^cd\s+("?)([^"&;|]+)\1\s*$/);
    if (cd && cloned && cd[2].replace(/\/$/, "") === cloned) {
      notes.push(`in this checkout instead of: ${line}`);
      continue;
    }
    if (/^bun (install|i)\b/.test(line)) {
      notes.push(`dependencies already installed: ${line}`);
      continue;
    }
    if (isDownload(line)) {
      const name = downloadName(line);
      const file = releaseFile(name, scratch);
      notes.push(`release file built here instead of: ${line}`);
      out.push(`cp ${JSON.stringify(file)} ${JSON.stringify(name)}`);
      shown.push(`download ${name}`);
      continue;
    }
    out.push(line);
    shown.push(line);
  }
  return { text: `${out.join("\n")}\n`, notes, ran: shown };
}

// ---------------------------------------------------------------- running

function portFree(host, port) {
  return new Promise((ok) => {
    const s = createConnection({ host, port });
    s.once("connect", () => {
      s.destroy();
      ok(false);
    });
    s.once("error", () => ok(true));
  });
}

async function answers(url) {
  const tries = [url];
  if (url.includes("//localhost")) tries.push(url.replace("//localhost", "//127.0.0.1"));
  for (const u of tries) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(5000) });
      const body = await r.text();
      if (r.status === 200 && /html/i.test(r.headers.get("content-type") ?? ""))
        return { ok: true, url: u, body };
      return { ok: false, why: `${u} answered ${r.status} ${r.headers.get("content-type") ?? ""}` };
    } catch {
      // not up yet
    }
  }
  return { ok: false, why: `${url} did not answer` };
}

async function run(text, env) {
  const child = spawn("sh", ["-c", text], { cwd: root, env, detached: true });
  let output = "";
  child.stdout.on("data", (d) => {
    output += d;
  });
  child.stderr.on("data", (d) => {
    output += d;
  });
  let exit = null;
  child.on("exit", (code, signal) => {
    exit = { code, signal };
  });
  const stop = async () => {
    if (exit) return;
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {}
    for (let i = 0; i < 50 && !exit; i++) await new Promise((r) => setTimeout(r, 100));
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {}
  };
  return { child, stop, output: () => output, exit: () => exit };
}

async function main() {
  // 1. README.md leads to a Quickstart.
  const reachable = docsFromReadme();
  let found = null;
  for (const path of reachable) {
    const section = quickstartSection(read(path) ?? "");
    if (section) {
      found = { path, ...section };
      break;
    }
  }
  if (!found) {
    const elsewhere = allDocs().find((p) => quickstartSection(read(p) ?? ""));
    fail(
      elsewhere
        ? `${relative(root, elsewhere)} has a Quickstart, but README.md neither holds one nor links to it`
        : "README.md has no Quickstart and links to no document with one",
    );
  }
  const where = `${relative(root, found.path)} "${found.heading}"`;
  const commands = commandsOf(found.body);
  if (commands.length === 0) fail(`${where} has no shell commands to follow`);
  const address = siteAddress(found.body);
  if (!address) fail(`${where} does not say which address to open once it runs`);

  const u = new URL(address);
  const port = Number(u.port || (u.protocol === "https:" ? 443 : 80));
  if (!(await portFree("127.0.0.1", port)))
    fail(`setup: port ${port} (${address}) is already in use on this machine; stop what holds it`);

  // 2. Follow the commands, as a newcomer with a fresh home folder.
  const before = new Set(readdirSync(root));
  const scratch = realpathSync(mkdtempSync(join(tmpdir(), "bd-m5-05-")));
  let proc = null;
  try {
    const home = join(scratch, "home");
    mkdirSync(home);
    const { text, notes, ran } = script(commands, scratch);
    if (ran.length === 0)
      fail(`${where}: after the install steps, no command is left that starts it`);
    const env = {
      PATH: process.env.PATH,
      HOME: home,
      USERPROFILE: home,
      LOCALAPPDATA: join(home, "AppData", "Local"),
      APPDATA: join(home, "AppData", "Roaming"),
      TMPDIR: join(scratch, "tmp"),
      LANG: "en_US.UTF-8",
      BD_SOURCES: "fixtures",
      MODEL_DRIVER: "fake",
    };
    mkdirSync(env.TMPDIR);
    proc = await run(text, env);
    const deadline = Date.now() + START_TIMEOUT_MS;
    let last = null;
    while (Date.now() < deadline) {
      last = await answers(address);
      if (last.ok) break;
      const done = proc.exit();
      if (done) {
        // A script that ended can still have left the site running in the background.
        last = await answers(address);
        if (last.ok) break;
        fail(
          `following ${where} (${ran.join(" && ")}) ended with ${done.code ?? done.signal} and ${address} did not answer:\n${proc.output().slice(-2000)}`,
        );
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (!last?.ok)
      fail(
        `following ${where} (${ran.join(" && ")}): ${last?.why ?? "nothing answered"} within ${START_TIMEOUT_MS / 1000}s:\n${proc.output().slice(-2000)}`,
      );
    if (!/<html/i.test(last.body)) fail(`${address} answered without an HTML page`);
    const replaced = notes.length > 0 ? `; replaced for no network: ${notes.length} step(s)` : "";
    console.log(
      `PASS: following ${where} from README.md with a fresh home folder (${ran.join(" && ")}) got Breaker Delta running: ${last.url} served the site's page${replaced}`,
    );
  } finally {
    if (proc) await proc.stop();
    // Leave no file behind: whatever the commands made in the checkout.
    for (const name of readdirSync(root)) {
      if (!before.has(name)) rmSync(join(root, name), { recursive: true, force: true });
    }
    rmSync(scratch, { recursive: true, force: true });
  }
}

try {
  await main();
} catch (err) {
  console.error(`FAIL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
