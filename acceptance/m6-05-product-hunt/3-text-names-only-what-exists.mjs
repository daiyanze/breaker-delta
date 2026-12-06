/**
 * Criterion: the assets are complete; the first comment (and the rest of the
 * text) names nothing the project does not have.
 *
 * Every link and path in `docs/launch/product-hunt.md`:
 *   - a site path (`/about`, `/topic/...`, in a link or in the prose) must
 *     answer 200 on this checkout's local site over the fixtures;
 *   - a relative link (an image, another file) must be a file in the
 *     repository;
 *   - a github.com link must point into this repository (its `origin`), and a
 *     `blob` or `tree` link must name a path that exists in this checkout;
 *   - any other host must be named somewhere else in the repository's tracked
 *     files (outside docs/launch and acceptance), so the text invents no
 *     domain. The page behind such a link is not fetched (no network).
 * Every PNG under docs/launch must also be used by the text, so the gallery
 * and the text describe the same assets.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { launchFiles, plain, ROOT, readText, startSite, TEXT } from "./launch.mjs";

const where = relative(ROOT, TEXT);
const md = readText();
if (md === null) {
  console.log(`FAIL: ${where} does not exist`);
  process.exit(1);
}

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
const origin = git("remote", "get-url", "origin")
  .replace(/^git@github\.com:/, "https://github.com/")
  .replace(/\.git$/, "");
const repoPath = new URL(origin).pathname.toLowerCase();

const text = md.replace(/<!--[\s\S]*?-->/g, "");
const targets = new Set();
for (const m of text.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) targets.add(m[1]);
for (const m of text.matchAll(/<(https?:\/\/[^>\s]+)>/g)) targets.add(m[1]);
for (const m of text.matchAll(/https?:\/\/[^\s)<>"'`\]]+/g))
  targets.add(m[0].replace(/[.,;:!?]+$/, ""));
const prose = plain(text.replace(/\]\([^)]*\)/g, "]"));
for (const m of prose.matchAll(/(?:^|[\s("'])(\/[a-z0-9][\w\-./]*)/gim))
  targets.add(m[1].replace(/[.,;:!?]+$/, ""));

const problems = [];
const sitePaths = [];
const files = [];
const urls = [];
for (const t of targets) {
  if (t.startsWith("#") || t.startsWith("mailto:")) continue;
  if (/^https?:\/\//.test(t)) {
    const u = new URL(t);
    if (u.hostname === "github.com" || u.hostname === "www.github.com") {
      const p = decodeURIComponent(u.pathname).replace(/\/+$/, "");
      if (p.toLowerCase() !== repoPath && !p.toLowerCase().startsWith(`${repoPath}/`)) {
        problems.push(`${t} is on GitHub but not in this repository (${origin})`);
        continue;
      }
      const rest = p.slice(repoPath.length).split("/").filter(Boolean);
      if ((rest[0] === "blob" || rest[0] === "tree") && rest.length > 2) {
        const path = rest.slice(2).join("/");
        if (!existsSync(join(ROOT, path)))
          problems.push(`${t} names ${path}, which this checkout does not have`);
      }
      urls.push(t);
      continue;
    }
    let named = "";
    try {
      named = git("grep", "-l", "-F", u.hostname, "--", ".", ":!docs/launch", ":!acceptance");
    } catch {}
    if (!named)
      problems.push(`${t}: the host ${u.hostname} is named nowhere else in the repository`);
    else urls.push(t);
    continue;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(t)) {
    problems.push(`${t}: an unknown kind of link`);
    continue;
  }
  if (t.startsWith("/")) {
    sitePaths.push(t);
    continue;
  }
  const file = resolve(dirname(TEXT), t.split(/[?#]/)[0]);
  if (!existsSync(file)) problems.push(`${t}: no such file (${relative(ROOT, file)})`);
  else files.push(relative(ROOT, file));
}

for (const png of launchFiles(/\.png$/i)) {
  if (!files.includes(png)) problems.push(`${png} is in docs/launch but the text does not use it`);
}

if (sitePaths.length > 0) {
  let site;
  try {
    site = await startSite();
  } catch (error) {
    console.log(`SETUP ERROR: ${error.message}`);
    process.exit(2);
  }
  try {
    for (const p of sitePaths) {
      const r = await fetch(site.url + p, { redirect: "follow" });
      if (r.status !== 200) problems.push(`${p} answers ${r.status} on the local site`);
    }
  } finally {
    site.stop();
  }
}

if (problems.length > 0) {
  console.log(`FAIL: ${where}: ${problems.join("; ")}`);
  process.exit(1);
}
console.log(
  `PASS: everything ${where} names exists: ${sitePaths.length} site path(s) answer 200 locally, ${files.length} file(s) exist (every gallery PNG used), ${urls.length} URL(s) point into this repository or a host it names`,
);
process.exit(0);
