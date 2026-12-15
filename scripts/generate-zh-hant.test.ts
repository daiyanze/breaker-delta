import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, TARGETS } from "./generate-zh-hant.ts";

const ROOT = join(import.meta.dir, "..");

test("the Traditional Chinese tables are up to date (run bun scripts/generate-zh-hant.ts)", () => {
  for (const target of TARGETS) {
    expect({ out: target.out, text: readFileSync(join(ROOT, target.out), "utf8") }).toEqual({
      out: target.out,
      text: render(target),
    });
  }
});
