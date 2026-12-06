// Summary item: contributing notes.
//
// A contributing file where GitHub shows it to a would-be contributor
// (CONTRIBUTING.md at the root, in docs/ or in .github/), published by git
// and linked from the README. What it tells a contributor must be true of
// this repository: every `bun run <script>` it names is a script in the root
// package.json, it names the gate a PR must pass (`bun run check`) and the
// branch PRs start from and go to (`develop`, AGENTS.md "How to work here"),
// it links to the rules in AGENTS.md, and every relative link in it opens a
// file the repository publishes.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { brokenLinks, fail, published, ROOT, readme, resolveTarget, targets } from "./readme.mjs";

const places = [
  "CONTRIBUTING.md",
  "docs/CONTRIBUTING.md",
  ".github/CONTRIBUTING.md",
  "CONTRIBUTING",
];
const found = places.filter((p) => existsSync(join(ROOT, p)) && published(join(ROOT, p)));
if (found.length === 0) fail(`no contributing notes where GitHub looks (${places.join(", ")})`);
const rel = found[0];
const file = join(ROOT, rel);
const body = readFileSync(file, "utf8");

if (!targets(readme()).some(({ target }) => resolveTarget("README.md", target) === file))
  fail(`the README does not link to ${rel}`);

const scripts = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).scripts ?? {};
const named = [...new Set([...body.matchAll(/\bbun\s+run\s+([\w:.-]+)/g)].map((m) => m[1]))];
const unknown = named.filter((s) => !scripts[s]);
if (unknown.length)
  fail(`${rel} names scripts that do not exist: ${unknown.map((s) => `bun run ${s}`).join(", ")}`);
if (!named.includes("check"))
  fail(`${rel} does not name the gate every PR must pass, \`bun run check\``);
if (!/`develop`|\bdevelop\b/.test(body))
  fail(`${rel} does not say that work branches from and goes back to \`develop\``);

const agents = join(ROOT, "AGENTS.md");
if (!targets(body).some(({ target }) => resolveTarget(rel, target) === agents))
  fail(`${rel} does not link to the rules in AGENTS.md`);

const broken = brokenLinks(rel, body);
if (broken.length) fail(`${rel} links to files a visitor cannot open: ${broken.join(", ")}`);

console.log(
  `PASS: ${rel} is linked from the README, names ${named.length} real script(s) including \`bun run check\`, the \`develop\` branch and AGENTS.md, and every relative link in it opens`,
);
