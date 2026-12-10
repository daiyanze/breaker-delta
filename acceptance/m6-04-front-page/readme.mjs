// Helper for the m6-04-front-page checks (not a check): reads the README a
// visitor sees on the repository's front page and the files it points at.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);

export function fail(message) {
  console.log(`FAIL: ${message}`);
  process.exit(1);
}

export function readme() {
  return readFileSync(join(ROOT, "README.md"), "utf8");
}

/** Markdown text with fenced code blocks blanked (links in code are not links). */
export function prose(markdown) {
  return markdown.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, "");
}

/** The section under the first heading matching `title`, up to the next heading of the same or a higher level. */
export function section(markdown, title) {
  const lines = markdown.split("\n");
  let start = -1;
  let level = 0;
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^(```|~~~)/.test(lines[i])) fence = !fence;
    if (fence) continue;
    const m = /^(#{1,6})\s+(.*)$/.exec(lines[i]);
    if (!m) continue;
    if (start < 0 && title.test(m[2])) {
      start = i;
      level = m[1].length;
    } else if (start >= 0 && m[1].length <= level) {
      return lines.slice(start, i).join("\n");
    }
  }
  return start < 0 ? null : lines.slice(start).join("\n");
}

/** Every link and image target in markdown prose: `[x](t)`, `![x](t)`, `<img src>`, `<a href>`. */
export function targets(markdown) {
  const text = prose(markdown);
  const out = [];
  for (const m of text.matchAll(/(!?)\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
    out.push({ image: m[1] === "!", alt: m[2].trim(), target: m[3] });
  }
  for (const m of text.matchAll(/<img\b[^>]*>/gi)) {
    const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(m[0]);
    const alt = /\balt\s*=\s*["']([^"']*)["']/i.exec(m[0]);
    if (src) out.push({ image: true, alt: alt ? alt[1].trim() : "", target: src[1] });
  }
  for (const m of text.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi)) {
    out.push({ image: false, alt: "", target: m[1] });
  }
  for (const m of text.matchAll(/^\s*\[([^\]]+)\]:\s*<?(\S+?)>?(?:\s+"[^"]*")?\s*$/gm)) {
    out.push({ image: false, alt: m[1], target: m[2] });
  }
  return out;
}

export const isRelative = (target) =>
  !/^[a-z][a-z0-9+.-]*:/i.test(target) && !target.startsWith("#") && !target.startsWith("//");

/** The repository file a relative target in `fromFile` names, or null when it is not a relative link. */
export function resolveTarget(fromFile, target) {
  if (!isRelative(target)) return null;
  const path = decodeURIComponent(target.split("#")[0].split("?")[0]);
  if (path === "") return null;
  return path.startsWith("/") ? join(ROOT, path) : resolve(dirname(join(ROOT, fromFile)), path);
}

/** True when git would publish `file`: tracked, or untracked and not ignored. */
export function published(file) {
  const rel = file.slice(ROOT.length + 1);
  try {
    execFileSync("git", ["check-ignore", "-q", "--no-index", rel], { cwd: ROOT, stdio: "ignore" });
    return false; // ignored
  } catch {
    return existsSync(file);
  }
}

/** Relative links in `fromFile`'s markdown that point at nothing a visitor could open. */
export function brokenLinks(fromFile, markdown) {
  const broken = [];
  for (const { target } of targets(markdown)) {
    const file = resolveTarget(fromFile, target);
    if (file === null) continue;
    if (!existsSync(file) || !published(file)) broken.push(target);
    else if (statSync(file).isDirectory() && target.endsWith(".md")) broken.push(target);
  }
  return broken;
}
