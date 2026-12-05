// Helper for the m4-13 checks: finds the self-check workflow(s) and parses them.
// A self-check workflow is a file in .github/workflows that reads the run report:
// it names the `/__report` route or a secret whose name holds REPORT.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = ".github/workflows";

export function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

function parseYaml(text) {
  // Node has no YAML parser; Bun (the project's runtime) has one.
  const out = execFileSync(
    "bun",
    ["-e", "const t = await Bun.stdin.text(); console.log(JSON.stringify(Bun.YAML.parse(t)));"],
    { input: text, encoding: "utf8" },
  );
  return JSON.parse(out);
}

export function selfCheckWorkflows() {
  if (!existsSync(DIR)) fail(`${DIR} does not exist`);
  const found = [];
  for (const name of readdirSync(DIR)) {
    if (!/\.ya?ml$/.test(name)) continue;
    const path = join(DIR, name);
    const text = readFileSync(path, "utf8");
    if (!/__report/.test(text) && !/secrets\.[A-Za-z0-9_]*REPORT[A-Za-z0-9_]*/i.test(text))
      continue;
    found.push({ path, text, doc: parseYaml(text) });
  }
  if (found.length === 0) {
    fail(`no workflow in ${DIR} reads the run report (/__report or a REPORT secret)`);
  }
  return found;
}

/** The `on:` block as an object of trigger name -> config. */
export function triggers(doc) {
  const on = doc.on ?? doc.true; // a YAML 1.1 reader takes a bare `on` as true
  if (typeof on === "string") return { [on]: null };
  if (Array.isArray(on)) return Object.fromEntries(on.map((t) => [t, null]));
  return on ?? {};
}

/** Text of the workflow plus every repository file its steps name. */
export function workflowAndScripts(wf) {
  let text = wf.text;
  const seen = new Set();
  for (const m of wf.text.matchAll(/[\w./-]+\.(?:ts|mts|js|mjs|sh|py)\b/g)) {
    const p = m[0].replace(/^\.\//, "");
    if (seen.has(p) || !existsSync(p)) continue;
    seen.add(p);
    text += `\n${readFileSync(p, "utf8")}`;
  }
  return text;
}
