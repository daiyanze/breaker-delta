// Criterion: "The site itself still never writes."
//
// 1. Real surface: `bun run local` serves the desk (/admin) from this
//    machine, so the site now holds the desk, the code that must not write.
// 2. bd-web's Cloudflare config binds nothing it could write with: no R2
//    bucket, KV namespace, Durable Object, queue or the private database,
//    and every service binding goes to bd-pipeline; one of them reaches a
//    pipeline entrypoint other than the share cards' one, the internal call
//    the desk's writes go through (ADR 0010, 0011).
// 3. The site's source (`apps/web/src`, tests left out) holds no write: no
//    SQL INSERT, UPDATE, DELETE, REPLACE or DDL, no drizzle insert, update
//    or delete chain, no writable bun:sqlite handle, no `@bd/private-db`.
// 4. `bun run check:deps` still passes: apps/web cannot import the pipeline
//    or the judge.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { launch } from "./launch.mjs";

const failures = [];

const local = await launch();
try {
  const res = await fetch(`${local.site}/admin`, { redirect: "manual" });
  await res.arrayBuffer();
  if (res.status !== 200) {
    failures.push(`local: GET /admin from this machine gave ${res.status}; the site has no desk`);
  }
} finally {
  await local.stop();
}

// JSONC: drop comments outside strings, then trailing commas.
function parseJsonc(text) {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      out += c;
      if (c === "\\") out += text[++i];
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
      out += c;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i + 2) + 1;
    } else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

const wrangler = parseJsonc(readFileSync("apps/web/wrangler.jsonc", "utf8"));
const scopes = [wrangler, ...Object.values(wrangler.env ?? {}), wrangler.previews ?? {}];
for (const scope of scopes) {
  for (const key of ["r2_buckets", "kv_namespaces", "queues", "durable_objects", "vectorize"]) {
    const value = scope[key];
    if (value && (Array.isArray(value) ? value.length > 0 : Object.keys(value).length > 0)) {
      failures.push(`apps/web/wrangler.jsonc binds ${key}, which the site could write with`);
    }
  }
  for (const db of scope.d1_databases ?? []) {
    if (/private/i.test(`${db.binding} ${db.database_name ?? ""}`)) {
      failures.push(`apps/web/wrangler.jsonc binds the private database (${db.binding})`);
    }
  }
  for (const s of scope.services ?? []) {
    if (s.service !== "bd-pipeline") {
      failures.push(`apps/web/wrangler.jsonc binds service ${s.service}, not bd-pipeline`);
    }
  }
}
const deskCall = (wrangler.services ?? []).some(
  (s) => s.service === "bd-pipeline" && s.entrypoint !== "ShareCardsEntrypoint",
);
if (!deskCall) {
  failures.push(
    "apps/web/wrangler.jsonc has no service binding to a bd-pipeline entrypoint for the desk's writes",
  );
}

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__snapshots__" ? [] : files(path);
    return /\.(ts|tsx|mts|js|mjs)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}
const writes = [
  [/\b(INSERT|REPLACE)\s+(OR\s+\w+\s+)?INTO\b/i, "SQL INSERT/REPLACE"],
  [/\bUPDATE\s+["`\w]+\s+SET\b/i, "SQL UPDATE"],
  [/\bDELETE\s+FROM\b/i, "SQL DELETE"],
  [/\b(CREATE|DROP|ALTER)\s+(TABLE|INDEX|VIEW|TRIGGER)\b/i, "SQL DDL"],
  [/\.insert\(\s*[\w.]+\s*\)\s*\.\s*values\(/, "drizzle insert"],
  [/\.update\(\s*[\w.]+\s*\)\s*\.\s*set\(/, "drizzle update"],
  [/\.delete\(\s*[\w.]+\s*\)\s*\.\s*where\(/, "drizzle delete"],
  [/@bd\/private-db/, "the private database package"],
];
for (const file of files("apps/web/src")) {
  const text = readFileSync(file, "utf8");
  for (const [pattern, what] of writes) {
    if (pattern.test(text)) failures.push(`${file}: ${what}`);
  }
  if (/from\s+["']bun:sqlite["']/.test(text) && !/readonly\s*:\s*true/.test(text)) {
    failures.push(`${file}: opens bun:sqlite without readonly: true`);
  }
}

const deps = spawnSync("bun", ["run", "check:deps"], { encoding: "utf8" });
if (deps.status !== 0) {
  failures.push(`bun run check:deps failed:\n${deps.stdout}${deps.stderr}`);
}

if (failures.length > 0) {
  console.error(
    `FAIL: the site with the desk is not shown to never write:\n- ${failures.join("\n- ")}`,
  );
  process.exit(1);
}
console.log(
  "PASS: the site serves the desk, binds only bd-pipeline (a desk entrypoint included) and no store it could write, holds no write in its source, and check:deps passes",
);
