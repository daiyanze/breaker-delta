// Criterion: "Following the guide deploys successfully on a new account."
//
// A reader opens README.md and goes to the Cloudflare deployment guide it
// leads to. The check takes the shell commands of that guide in order and
// runs them as written, in a copy of this checkout, with a fresh home folder,
// against a brand-new Cloudflare account: a stand-in for the Cloudflare API
// (fake-cloudflare.mjs) that starts with no D1 database, no R2 bucket, no
// Worker and no secret, and refuses a binding to a database, bucket or Worker
// the account does not have, as the real API does. Wrangler reaches it
// through CLOUDFLARE_API_BASE_URL; every other HTTPS request goes to a dead
// proxy, so nothing reaches the network. Then it asks the account what was
// deployed:
//   - bd-pipeline and bd-web are both deployed, each with every binding its
//     wrangler.jsonc declares, and every binding resolves to a resource of
//     this account;
//   - the content database they bind has every migration applied;
//   - bd-pipeline has its cron trigger;
//   - the Workers as uploaded run: loaded into the Workers runtime
//     (miniflare) with the bindings the account holds and the database as
//     the guide's commands left it, bd-pipeline's cron finishes a run, and
//     bd-web serves its front page from that database.
// What a reader does outside the terminal is replaced so the check needs no
// network and no secret:
//   - signing up and making an API token: the token and account ID are in
//     CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID and in the file scripts/cf.sh
//     reads (~/.config/breaker-delta/cloudflare.env); `wrangler login` and
//     lines that set those two variables are skipped; the keychain is not read;
//   - `git clone`, the `cd` into the clone and `bun install`: the copy of
//     this checkout, with its dependencies;
//   - typing a secret's value at `wrangler secret put`: a test value on stdin.
// Sections about updating, removing, troubleshooting, previews, custom
// domains or local mode are not followed. Prose steps (a dashboard click, a
// hand edit of a file) are not followed: only commands are.
import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { startFakeCloudflare } from "./fake-cloudflare.mjs";

const root = realpathSync(resolve("."));
const ACCOUNT = "4e3f0c1b2a9d8e7f6a5b4c3d2e1f0a9b";
const TOKEN = "new-account-test-token_0001";
const SECRET = "test-secret-value-0001";
const RUN_TIMEOUT_MS = 15 * 60_000;

function fail(message) {
  throw new Error(message);
}

const read = (path) => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
};

// ---------------------------------------------------------------- the guide

/** Markdown files README.md points to (a link, or a path in backticks), README.md first. */
function docsFromReadme() {
  const readme = join(root, "README.md");
  const text = read(readme);
  if (text === null) fail("there is no README.md for a reader to start from");
  const files = [readme];
  const targets = [
    ...[...text.matchAll(/\]\(\s*<?([^)\s>#]+\.md)(?:#[^)\s>]*)?>?\s*\)/g)].map((m) => m[1]),
    ...[...text.matchAll(/`([^`\s]+\.md)`/g)].map((m) => m[1]),
  ];
  for (const target of targets) {
    if (/^[a-z]+:/i.test(target)) continue;
    const path = resolve(root, target);
    if (path.startsWith(root) && existsSync(path) && !files.includes(path)) files.push(path);
  }
  return files;
}

const fenceRe = /^\s*(```|~~~)\s*([\w-]*)/;

/** The sections of a Markdown text: heading, level, lines. */
function sections(text) {
  const out = [{ heading: "", level: 0, lines: [] }];
  let fence = false;
  for (const line of text.split(/\r?\n/)) {
    if (fenceRe.test(line)) fence = !fence;
    const h = !fence && line.match(/^(#{1,6})\s+(.*)$/);
    if (h) out.push({ heading: h[2].trim(), level: h[1].length, lines: [] });
    else out.at(-1).lines.push(line);
  }
  return out;
}

const DEPLOY_DOC = /deploy/i;
const CLOUDFLARE = /cloudflare|workers/i;

/** The guide: a document README.md points to about deploying to Cloudflare, or README's own section on it. */
function findGuide() {
  const docs = docsFromReadme();
  for (const path of docs.slice(1)) {
    const text = read(path) ?? "";
    const title = text.match(/^#\s+(.*)$/m)?.[1] ?? "";
    const named = `${basename(path)} ${title}`;
    if (DEPLOY_DOC.test(named) && CLOUDFLARE.test(`${named}\n${text}`)) {
      return { path, where: relative(root, path), parts: sections(text) };
    }
  }
  const readme = sections(read(docs[0]) ?? "");
  const i = readme.findIndex((s) => DEPLOY_DOC.test(s.heading) && CLOUDFLARE.test(s.heading));
  if (i > 0) {
    const level = readme[i].level;
    const parts = [readme[i]];
    for (let j = i + 1; j < readme.length && readme[j].level > level; j++) parts.push(readme[j]);
    return { path: docs[0], where: `README.md "${readme[i].heading}"`, parts };
  }
  const mentioned = (read(docs[0]) ?? "").match(/`([^`]*deploy[^`]*\.md)`/i)?.[1];
  fail(
    mentioned
      ? `README.md points to ${mentioned} for deploying to Cloudflare, but there is no such file`
      : "README.md leads to no guide for deploying to Cloudflare",
  );
}

const NOT_FOLLOWED =
  /updat|upgrad|redeploy|remov|delet|tear\s*down|uninstall|clean\s*up|troubleshoot|rollback|roll back|custom domain|local|preview|faq|problem|error/i;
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

/** The shell commands of the sections a first deploy follows, in order. */
function commandsOf(parts) {
  const commands = [];
  const skippedSections = [];
  let skipBelow = null;
  for (const part of parts) {
    if (skipBelow !== null && part.level > skipBelow) continue;
    skipBelow = null;
    if (part.level > 0 && NOT_FOLLOWED.test(part.heading)) {
      skippedSections.push(part.heading);
      skipBelow = part.level;
      continue;
    }
    let block = null;
    for (const line of part.lines) {
      const f = line.match(fenceRe);
      if (f) {
        if (block) {
          if (SHELL_TAGS.has(block.tag)) {
            const prompted = block.lines.some((l) => /^\s*[$%]\s/.test(l));
            let joined = "";
            for (const raw of block.lines) {
              let l = raw.trim();
              if (prompted) {
                if (!joined && !/^[$%]\s/.test(l)) continue; // output, not a command
                l = l.replace(/^[$%]\s+/, "");
              }
              if (!joined && (l === "" || l.startsWith("#"))) continue;
              if (l.endsWith("\\")) {
                joined += `${l.slice(0, -1)} `;
                continue;
              }
              commands.push((joined + l).trim());
              joined = "";
            }
          }
          block = null;
        } else {
          block = { tag: f[2].toLowerCase(), lines: [] };
        }
        continue;
      }
      if (block) block.lines.push(line);
    }
  }
  return { commands, skippedSections };
}

// ---------------------------------------------- what happens off the terminal

const PLACEHOLDER = /<[A-Za-z][^<>|]*>/;

function rewrite(commands) {
  const out = ["set -e"];
  const ran = [];
  const notes = [];
  let cloned = null;
  for (const line of commands) {
    const l = line.trim();
    if (/\b(powershell|pwsh)\b|\$env:|\biwr\b|\birm\b/i.test(l)) {
      notes.push(`another OS: ${l}`);
      continue;
    }
    if (
      /bun\.sh\/install|bun\.com\/install|brew install .*\bbun\b|npm (i|install) .*-g .*\bbun\b/.test(
        l,
      )
    ) {
      notes.push(`Bun already installed: ${l}`);
      continue;
    }
    if (/\bwrangler\s+(login|logout)\b|\bcf\.sh\s+(login|logout)\b/.test(l)) {
      notes.push(`signed in with the account's token instead of: ${l}`);
      continue;
    }
    if (/^(export\s+)?CLOUDFLARE_(API_TOKEN|ACCOUNT_ID)=/.test(l)) {
      notes.push(`token and account ID already set: ${l}`);
      continue;
    }
    if (/^(security\s+add-generic-password|secret-tool\s+store)\b/.test(l)) {
      notes.push(`token already stored: ${l}`);
      continue;
    }
    if (/^[A-Z_][A-Z0-9_]*=/.test(l) && PLACEHOLDER.test(l)) {
      notes.push(`a value the reader fills in: ${l}`);
      continue;
    }
    const clone = l.match(/^git clone\s+(?:\S+\s+)*?(\S+?)(?:\.git)?(?:\s+(\S+))?\s*$/);
    if (/^git clone\b/.test(l) && clone) {
      cloned = clone[2] ?? basename(clone[1]);
      notes.push(`in a copy of this checkout instead of: ${l}`);
      continue;
    }
    const cd = l.match(/^cd\s+("?)([^"&;|]+)\1\s*$/);
    if (cd && cloned && cd[2].replace(/\/$/, "") === cloned) {
      notes.push(`in a copy of this checkout instead of: ${l}`);
      continue;
    }
    if (/^bun (install|i)\b/.test(l)) {
      notes.push(`dependencies already installed: ${l}`);
      continue;
    }
    if (/\bsecret\s+(put|bulk)\b/.test(l) && !/[|<]/.test(l.replace(PLACEHOLDER, ""))) {
      out.push(`printf '%s\\n' '${SECRET}' | ${l}`);
      ran.push(l);
      continue;
    }
    out.push(l);
    ran.push(l);
  }
  return { text: `${out.join("\n")}\n`, ran, notes };
}

// ------------------------------------------------------------ the checkout

/** A copy of this checkout (tracked files and new ones), its dependencies linked, as a git repository. */
function copyCheckout(dest) {
  const ls = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    cwd: root,
    encoding: "utf8",
  });
  if (ls.status !== 0) fail(`setup: git ls-files failed: ${ls.stderr}`);
  for (const file of ls.stdout.split("\0").filter(Boolean)) {
    const from = join(root, file);
    if (!existsSync(from) || lstatSync(from).isDirectory()) continue;
    const to = join(dest, file);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
    chmodSync(to, statSync(from).mode & 0o777);
  }
  const modules = ["node_modules"];
  for (const group of ["apps", "packages"]) {
    for (const name of readdirSync(join(root, group)))
      modules.push(join(group, name, "node_modules"));
  }
  for (const m of modules) {
    if (existsSync(join(root, m)) && existsSync(dirname(join(dest, m))))
      symlinkSync(join(root, m), join(dest, m));
  }
  const git = (...args) =>
    spawnSync("git", args, {
      cwd: dest,
      encoding: "utf8",
      env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null" },
    });
  git("init", "-q", "-b", "develop");
  writeFileSync(join(dest, ".git", "info", "exclude"), "node_modules\n");
  git("add", "-A");
  git("-c", "user.name=reader", "-c", "user.email=reader@example.test", "commit", "-qm", "clone");
}

/** The binding names a Worker's wrangler.jsonc declares at the top level. */
function declaredBindings(app) {
  const text = read(join(root, "apps", app, "wrangler.jsonc")) ?? "";
  const config = JSON.parse(text.replace(/^\s*\/\/.*$/gm, ""));
  const names = [
    ...(config.d1_databases ?? []).map((b) => b.binding),
    ...(config.r2_buckets ?? []).map((b) => b.binding),
    ...(config.services ?? []).map((b) => b.binding),
  ];
  return { config, names };
}

// ----------------------------------------------- the Workers as uploaded

function statements(sql) {
  return sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

const TYPES = {
  "application/javascript+module": "ESModule",
  "application/javascript": "CommonJS",
  "application/wasm": "CompiledWasm",
  "application/octet-stream": "Data",
  "text/plain": "Text",
};

/** Writes an uploaded Worker's modules to a folder; miniflare options for it. */
function workerOptions(name, script, dir, state) {
  const folder = join(dir, name);
  mkdirSync(folder, { recursive: true });
  const main = (script.metadata.main_module ?? "").replace(/^\.\//, "");
  const modules = [];
  for (const [rawName, mod] of Object.entries(script.modules)) {
    const file = rawName.replace(/^\.\//, "");
    const type = TYPES[(mod.type ?? "").split(";")[0]];
    if (!type || !mod.bytes) continue;
    const path = join(folder, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, mod.bytes);
    modules.push({ type, path, main: file === main });
  }
  modules.sort((a, b) => Number(b.main) - Number(a.main));
  if (!modules[0]?.main) fail(`the uploaded ${name} has no main module`);
  const d1 = {};
  const r2 = {};
  const services = {};
  const bindings = { ...script.secrets };
  for (const b of script.metadata.bindings ?? []) {
    if (b.type === "d1") d1[b.name] = b.id;
    else if (b.type === "r2_bucket") r2[b.name] = b.bucket_name;
    else if (b.type === "service")
      services[b.name] = { name: b.service, ...(b.entrypoint ? { entrypoint: b.entrypoint } : {}) };
    else if (b.type === "plain_text" || b.type === "secret_text") bindings[b.name] = b.text;
    else if (b.type === "json") bindings[b.name] = b.json;
  }
  return {
    name,
    modules: modules.map(({ type, path }) => ({ type, path })),
    modulesRoot: folder,
    compatibilityDate: script.metadata.compatibility_date,
    compatibilityFlags: script.metadata.compatibility_flags ?? [],
    d1Databases: d1,
    r2Buckets: r2,
    serviceBindings: services,
    bindings,
    outboundService: () => new Response("no network in this check", { status: 404 }),
    _d1: d1,
    _state: state,
  };
}

async function runUploaded(state, scratch) {
  const { Miniflare, convertV4MiniflareOptions } = await import("miniflare");
  const dir = join(scratch, "uploaded");
  const pipeline = workerOptions("bd-pipeline", state.scripts["bd-pipeline"], dir, state);
  const web = workerOptions("bd-web", state.scripts["bd-web"], dir, state);
  const strip = ({ _d1, _state, ...o }) => o;
  const mf = new Miniflare(convertV4MiniflareOptions({ workers: [strip(pipeline), strip(web)] }));
  try {
    // The database as the guide's commands left it: every statement the
    // account ran on it, in order.
    const dbId = pipeline._d1.DB;
    const account = state.d1.find((d) => d.uuid === dbId);
    const d1 = await mf.getD1Database("DB", "bd-pipeline");
    for (const sql of account.sql) {
      for (const s of statements(sql)) await d1.prepare(s).run();
    }
    const worker = await mf.getWorker("bd-pipeline");
    const result = await worker.scheduled({ cron: state.scripts["bd-pipeline"].crons[0] });
    const health = await (await worker.fetch("http://bd.test/health")).json();
    if (result.outcome !== "ok" || health?.lastRun?.status !== "done")
      fail(
        `the uploaded bd-pipeline did not finish a run on its cron: ${JSON.stringify({ outcome: result.outcome, lastRun: health?.lastRun })}`,
      );
    const name = "New Account Gazette";
    await d1
      .prepare("INSERT OR REPLACE INTO settings (id, json, updated_at) VALUES (1, ?, 0)")
      .bind(JSON.stringify({ siteName: name }))
      .run();
    const site = await mf.getWorker("bd-web");
    const page = await site.fetch("http://bd.test/", { headers: { "accept-language": "en" } });
    const body = await page.text();
    if (page.status !== 200 || !/<html/i.test(body))
      fail(`the uploaded bd-web answered its front page with ${page.status}, not a page`);
    if (!body.includes(`<title>${name}`))
      fail("the uploaded bd-web's front page does not come from the database the pipeline writes");
    return health.lastRun;
  } finally {
    await mf.dispose();
  }
}

// ------------------------------------------------------------------- main

async function main() {
  const guide = findGuide();
  const { commands, skippedSections } = commandsOf(guide.parts);
  if (commands.length === 0) fail(`${guide.where} has no shell commands to follow`);
  const { text, ran, notes } = rewrite(commands);
  if (!ran.some((l) => /deploy/.test(l)))
    fail(
      `${guide.where}: no command left to follow deploys anything (${ran.join(" && ") || "none"})`,
    );

  const scratch = realpathSync(mkdtempSync(join(tmpdir(), "bd-m5-06-")));
  const fake = startFakeCloudflare(ACCOUNT);
  try {
    const checkout = join(scratch, "breaker-delta");
    mkdirSync(checkout);
    copyCheckout(checkout);
    const home = join(scratch, "home");
    const shims = join(scratch, "bin");
    mkdirSync(join(home, ".config", "breaker-delta"), { recursive: true });
    mkdirSync(shims);
    mkdirSync(join(scratch, "tmp"));
    writeFileSync(
      join(home, ".config", "breaker-delta", "cloudflare.env"),
      `CLOUDFLARE_API_TOKEN=${TOKEN}\nCLOUDFLARE_ACCOUNT_ID=${ACCOUNT}\n`,
    );
    // The keychain is never read: scripts/cf.sh falls back to the file above.
    for (const tool of ["security", "secret-tool"]) {
      const path = join(shims, tool);
      writeFileSync(
        path,
        '#!/bin/sh\ncase "$1" in add-generic-password|store) exit 0;; esac\nexit 44\n',
      );
      spawnSync("chmod", ["+x", path]);
    }
    const env = {
      PATH: `${shims}:${process.env.PATH}`,
      HOME: home,
      TMPDIR: join(scratch, "tmp"),
      LANG: "en_US.UTF-8",
      CLOUDFLARE_API_BASE_URL: fake.url,
      CLOUDFLARE_API_TOKEN: TOKEN,
      CLOUDFLARE_ACCOUNT_ID: ACCOUNT,
      WRANGLER_SEND_METRICS: "false",
      WRANGLER_HIDE_BANNER: "true",
      // Anything but the stand-in API goes to a dead proxy: no network.
      HTTPS_PROXY: "http://127.0.0.1:9",
      https_proxy: "http://127.0.0.1:9",
      NO_PROXY: "127.0.0.1,localhost",
      no_proxy: "127.0.0.1,localhost",
    };
    const child = spawn("sh", ["-c", text], {
      cwd: checkout,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (d) => {
      output += d;
    });
    child.stderr.on("data", (d) => {
      output += d;
    });
    const code = await new Promise((done) => {
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        done("timeout");
      }, RUN_TIMEOUT_MS);
      child.on("exit", (c, s) => {
        clearTimeout(timer);
        done(c ?? s);
      });
    });
    const tail = output
      .replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g"), "")
      .slice(-2500);
    const refused = fake.state.refused.length
      ? `\nThe new account refused: ${fake.state.refused.join("; ")}`
      : "";
    if (code !== 0) fail(`following ${guide.where} ended with ${code}:${refused}\n${tail}`);

    // What the new account holds now.
    const { state } = fake;
    const problems = [];
    for (const app of ["pipeline", "web"]) {
      const { config, names } = declaredBindings(app);
      const s = state.scripts[config.name];
      if (!s?.deployed) {
        problems.push(`${config.name} is not deployed`);
        continue;
      }
      const have = new Set((s.metadata.bindings ?? []).map((b) => b.name));
      const missing = names.filter((n) => !have.has(n));
      if (missing.length) problems.push(`${config.name} is deployed without ${missing.join(", ")}`);
      for (const b of s.metadata.bindings ?? []) {
        if (b.type === "d1" && !state.d1.some((d) => d.uuid === b.id))
          problems.push(`${config.name}'s ${b.name} binds D1 ${b.id}, not in this account`);
        if (b.type === "r2_bucket" && !state.r2.some((r) => r.name === b.bucket_name))
          problems.push(
            `${config.name}'s ${b.name} binds R2 ${b.bucket_name}, not in this account`,
          );
        if (b.type === "service" && !state.scripts[b.service]?.deployed)
          problems.push(`${config.name}'s ${b.name} binds ${b.service}, not deployed`);
      }
      const crons = config.triggers?.crons ?? [];
      const missingCrons = crons.filter((c) => !s.crons.includes(c));
      if (missingCrons.length)
        problems.push(`${config.name} has no cron ${missingCrons.join(", ")}`);
    }
    if (problems.length)
      fail(`after following ${guide.where}: ${problems.join("; ")}${refused}\n${tail}`);

    const pipelineDb = state.scripts["bd-pipeline"].metadata.bindings.find(
      (b) => b.type === "d1" && b.name === "DB",
    );
    const webDb = state.scripts["bd-web"].metadata.bindings.find(
      (b) => b.type === "d1" && b.name === "DB",
    );
    if (pipelineDb.id !== webDb.id)
      fail(`bd-web reads D1 ${webDb.id}, not the database bd-pipeline writes (${pipelineDb.id})`);
    const db = state.d1.find((d) => d.uuid === pipelineDb.id);
    const migrations = readdirSync(join(root, "packages", "db", "migrations"))
      .filter((f) => f.endsWith(".sql"))
      .sort();
    let applied = [];
    try {
      applied = db.sqlite
        .query("SELECT name FROM d1_migrations")
        .all()
        .map((r) => r.name);
    } catch {
      // no migrations table: none applied
    }
    const notApplied = migrations.filter((m) => !applied.includes(m));
    if (notApplied.length)
      fail(
        `after following ${guide.where}, ${db.name} lacks the migrations ${notApplied.join(", ")}\n${tail}`,
      );

    const lastRun = await runUploaded(state, scratch);

    const skipped = skippedSections.length ? `; not followed: ${skippedSections.join(", ")}` : "";
    console.log(
      `PASS: following ${guide.where} (${ran.length} commands, ${notes.length} replaced for no network or secret${skipped}) on a brand-new account deployed bd-pipeline and bd-web with all their bindings on the account's own D1 ${db.name} and R2 ${state.r2.map((r) => r.name).join(", ")}, ${migrations.length} migrations applied and the cron set; as uploaded, bd-pipeline finished run ${lastRun.slot} and bd-web served its front page from that database`,
    );
  } finally {
    fake.stop();
    rmSync(scratch, { recursive: true, force: true });
  }
}

try {
  await main();
} catch (err) {
  console.error(`FAIL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
