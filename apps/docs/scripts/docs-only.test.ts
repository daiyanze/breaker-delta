import { expect, test } from "bun:test";
import { blocking, isDocs } from "./docs-only.ts";

test("the docs' text is the Markdown and the generated file", () => {
  expect(isDocs("docs/guide/en/index.md")).toBe(true);
  expect(isDocs("apps/docs/src/core/content.gen.ts")).toBe(true);
  expect(isDocs("apps/docs/src/core/pages.tsx")).toBe(false);
  expect(isDocs("docs/settings.md")).toBe(false);
});

test("docs fixes and changes that leave the docs alone hold nothing back", () => {
  expect(
    blocking([
      { sha: "a", files: ["docs/guide/en/index.md", "apps/docs/src/core/content.gen.ts"] },
      { sha: "b", files: ["apps/web/src/core/site.ts"] },
    ]),
  ).toEqual([]);
});

test("a change that touches the docs and code holds the docs until the release", () => {
  expect(
    blocking([
      { sha: "a", files: ["docs/guide/en/index.md"] },
      { sha: "f", files: ["docs/guide/en/running.md", "packages/contracts/src/model.ts"] },
    ]),
  ).toEqual(["f"]);
});
