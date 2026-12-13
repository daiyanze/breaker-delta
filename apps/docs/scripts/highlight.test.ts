import { describe, expect, test } from "bun:test";
import type { CodePart } from "@bd/ui/patterns";
import { readGuide } from "./generate-content.ts";
import { highlight } from "./highlight.ts";

const joined = (parts: readonly CodePart[]) =>
  parts.map((p) => (typeof p === "string" ? p : p.text)).join("");

describe("highlight", () => {
  test("a shell session: commands, flags, strings, names and comments", () => {
    expect(
      highlight(
        '# sign in\nbun x --bun wrangler login\n(cd apps/pipeline && bun run deploy) | tee "out.log"\nBD_DATA_DIR=$HOME/bd ./breaker-delta',
        "sh",
      ),
    ).toEqual([
      { text: "# sign in", kind: "comment" },
      "\n",
      { text: "bun", kind: "keyword" },
      " x ",
      { text: "--bun", kind: "name" },
      " wrangler login\n(",
      { text: "cd", kind: "keyword" },
      " apps/pipeline && ",
      { text: "bun", kind: "keyword" },
      " run deploy) | ",
      { text: "tee", kind: "keyword" },
      " ",
      { text: '"out.log"', kind: "string" },
      "\n",
      { text: "BD_DATA_DIR", kind: "name" },
      "=",
      { text: "$HOME", kind: "name" },
      "/bd ",
      { text: "./breaker-delta", kind: "keyword" },
    ]);
  });

  test("a line ending in a backslash goes on: the next line starts no command", () => {
    expect(highlight("curl \\\n  https://example.com/health", "sh")).toEqual([
      { text: "curl", kind: "keyword" },
      " \\\n  https://example.com/health",
    ]);
  });

  test("a hyphen inside a word is no flag", () => {
    expect(highlight("tar -xzf breaker-delta-macos.tar.gz", "sh")).toEqual([
      { text: "tar", kind: "keyword" },
      " ",
      { text: "-xzf", kind: "name" },
      " breaker-delta-macos.tar.gz",
    ]);
  });

  test("JSON: keys are names, other strings strings, numbers and null literals", () => {
    expect(highlight('{ "error": "not found", "n": -1.5, "x": null }', "json")).toEqual([
      "{ ",
      { text: '"error"', kind: "name" },
      ": ",
      { text: '"not found"', kind: "string" },
      ", ",
      { text: '"n"', kind: "name" },
      ": ",
      { text: "-1.5", kind: "literal" },
      ", ",
      { text: '"x"', kind: "name" },
      ": ",
      { text: "null", kind: "literal" },
      " }",
    ]);
  });

  test("INI: sections, keys and comments", () => {
    expect(highlight("# unit\n[Service]\nRestart=on-failure", "ini")).toEqual([
      { text: "# unit", kind: "comment" },
      "\n",
      { text: "[Service]", kind: "keyword" },
      "\n",
      { text: "Restart", kind: "name" },
      "=on-failure",
    ]);
  });

  test("plain text, or code with nothing to colour, has no parts", () => {
    expect(highlight("news.example.com {\n}", "text")).toBeUndefined();
    expect(highlight("[1, 2]".replace(/\d/g, "a"), "json")).toBeUndefined();
  });

  test("every code block in the guide joins back to its code", () => {
    let coloured = 0;
    for (const page of readGuide())
      for (const s of page.sections)
        for (const b of s.body)
          if (typeof b === "object" && !Array.isArray(b) && "code" in b && b.parts !== undefined) {
            coloured++;
            expect(joined(b.parts)).toBe(b.code);
          }
    expect(coloured).toBeGreaterThan(0);
  });
});
