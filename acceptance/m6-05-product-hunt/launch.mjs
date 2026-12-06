/**
 * Helper for the m6-05 checks (not a check): where the assets live, the
 * sections of the text file read as plain text, and the local site.
 */
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, "../..");
export const LAUNCH = join(ROOT, "docs/launch");
export const TEXT = join(LAUNCH, "product-hunt.md");

/** Markdown to the plain text a reader sees. */
export function plain(md) {
  return md
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/```[^\n]*\n?/g, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/^\s*([-*+]|\d+[.)])\s+/gm, "")
    .replace(/[*_`~]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n\n")
    .trim();
}

/**
 * The sections of the text file: `{ title, level, body }` per heading, body
 * running to the next heading of the same or a higher level.
 */
export function sections(md) {
  const lines = md.split("\n");
  const heads = [];
  let fence = false;
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) fence = !fence;
    const m = !fence && /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (m) heads.push({ i, level: m[1].length, title: m[2] });
  });
  return heads.map((h, k) => {
    let end = lines.length;
    for (const next of heads.slice(k + 1)) {
      if (next.level <= h.level) {
        end = next.i;
        break;
      }
    }
    return { title: h.title, level: h.level, body: lines.slice(h.i + 1, end).join("\n") };
  });
}

export function readText() {
  if (!existsSync(TEXT)) return null;
  return readFileSync(TEXT, "utf8");
}

/** Every image file under docs/launch, as paths from the repository root. */
export function launchFiles(pattern) {
  if (!existsSync(LAUNCH)) return [];
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (pattern.test(name)) out.push(relative(ROOT, path));
    }
  };
  walk(LAUNCH);
  return out.sort();
}

/** Width and height from a PNG's IHDR, or null when it is not a PNG. */
export function pngSize(buffer) {
  const sig = "89504e470d0a1a0a";
  if (buffer.length < 24 || buffer.subarray(0, 8).toString("hex") !== sig) return null;
  if (buffer.subarray(12, 16).toString("latin1") !== "IHDR") return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

/** Starts the local site over the fixtures (see site.ts). */
export function startSite() {
  const child = spawn("bun", [join(HERE, "site.ts")], {
    cwd: ROOT,
    stdio: ["pipe", "pipe", "inherit"],
  });
  return new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error("site did not start in 60 s")), 60_000);
    child.on("exit", (code) => no(new Error(`site exited with ${code}`)));
    child.on("error", no);
    createInterface({ input: child.stdout }).once("line", (line) => {
      clearTimeout(timer);
      ok({
        ...JSON.parse(line),
        stop() {
          child.stdin.end();
          child.kill("SIGTERM");
        },
      });
    });
  });
}
