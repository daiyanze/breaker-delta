// Shared helpers for the model-chains checks.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

export const WORKERS_AI_MODEL = "@cf/openai/gpt-oss-120b";
export const ADR = "docs/adr/0023-model-selection.md";

export function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

/** One local-mode run (local-run.ts): seeded settings, model requests, steps. */
export function localRun(keys, answer) {
  return JSON.parse(
    execFileSync("bun", ["acceptance/model-chains/local-run.ts", keys, answer], {
      encoding: "utf8",
      maxBuffer: 64 << 20,
    }),
  );
}

export const chatCalls = (r) => r.calls.filter((c) => c.model !== null);
export const host = (url) => {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
};
export const isWorkersAi = (p) => p.model === WORKERS_AI_MODEL;
export const isDeepSeek = (p) => /deepseek/i.test(`${p.name} ${p.baseUrl}`);

/** Every markdown table of a text: { header: string[], rows: string[][] }. */
export function tables(text) {
  const out = [];
  let cur = null;
  for (const line of text.split("\n")) {
    if (/^\s*\|/.test(line)) {
      const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
      if (!cur) cur = { header: cells, rows: [] };
      else if (!cells.every((c) => /^:?-{3,}:?$/.test(c))) cur.rows.push(cells);
    } else if (cur) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out;
}

export const read = (path) => readFileSync(path, "utf8");

/** Where `model` occurs in `text` as a whole name (not inside a longer one). */
export function modelAt(text, model) {
  const esc = model.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`(?<![\\w@/.-])${esc}(?![\\w/.-])`).exec(text);
  return m ? m.index : -1;
}

/** "n/m" with m > 0. */
export const count = (cell) => {
  const m = /\b(\d+)\s*\/\s*(\d+)\b/.exec(cell ?? "");
  return m && Number(m[2]) > 0 ? { n: Number(m[1]), m: Number(m[2]) } : null;
};
