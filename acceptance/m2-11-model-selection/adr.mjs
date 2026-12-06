// Helper: find the model-selection ADR. It is a new record in docs/adr
// (numbered after 0022, the last one before this sprint) that is about the
// assign and summarize chains.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const ADR_DIR = "docs/adr";

export function selectionAdrs() {
  return readdirSync(ADR_DIR)
    .filter((n) => /^\d{4}-.*\.md$/.test(n) && Number(n.slice(0, 4)) > 22)
    .map((n) => ({ name: n, text: readFileSync(join(ADR_DIR, n), "utf8") }))
    .filter(
      ({ text }) =>
        /assignProviders|\bassign\b/i.test(text) &&
        /summarizeProviders|\bsummari[sz]e\b/i.test(text) &&
        /\bchains?\b|\bmodel selection\b/i.test(text),
    );
}

/** Blocks of an ADR: paragraphs, list items and table rows. */
export function blocks(text) {
  const out = [];
  for (const para of text.split(/\n\s*\n/)) {
    const lines = para.split("\n");
    if (lines.every((l) => /^\s*\|/.test(l) || /^\s*[-*]\s/.test(l) || l.trim() === "")) {
      out.push(...lines.filter((l) => l.trim() !== ""));
    } else out.push(para);
  }
  return out;
}

export function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}
