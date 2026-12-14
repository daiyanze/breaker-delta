import { describe, expect, test } from "bun:test";
import { THEME_SCRIPT, THEME_SCRIPT_HASH } from "@bd/ui/runtime";
import { BEATS } from "./beats.ts";
import { BASELINE_HEADERS } from "./headers.ts";
import { createLanding } from "./landing.ts";
import { STRINGS } from "./strings/index.ts";

const landing = createLanding({ beats: BEATS, boards: async () => null });
const get = (path: string) => landing.fetch(new Request(`https://example.org${path}`));

// Dark mode (ADR 0026, section 7; #489): the site's, from `@bd/ui`. The page
// follows the system until the reader picks a theme; the pick is kept and
// applied by the early script before the first paint, so the other theme
// never shows first. The browser side (no flash with a stored choice either
// way, the system's dark with none) is in the PR's evidence; here, what makes it so.
describe("the landing page's dark mode (issue 489)", () => {
  for (const path of ["/", "/zh-hans/", "/ja/", "/nowhere"]) {
    test(`${path}: the early theme script runs in the head, before the stylesheet and the body, and the policy allows it`, async () => {
      const res = await get(path);
      const html = await res.text();
      const script = html.indexOf(`<script>${THEME_SCRIPT}</script>`);
      expect(script).toBeGreaterThan(html.indexOf("<head>"));
      expect(script).toBeLessThan(html.indexOf('rel="stylesheet"'));
      expect(script).toBeLessThan(html.indexOf("<body"));
      expect(res.headers.get("content-security-policy")).toContain(THEME_SCRIPT_HASH);
      expect(BASELINE_HEADERS["content-security-policy"]).not.toContain("unsafe-inline");
    });
  }

  test("the server sets no theme: the page follows the system until the reader picks one", async () => {
    const html = await (await get("/")).text();
    expect(html).not.toMatch(/<html[^>]*data-theme/);
  });

  for (const [path, lang] of [
    ["/", "en"],
    ["/zh-hans/", "zh"],
    ["/ja/", "ja"],
  ] as const) {
    test(`${path}: the theme switch, the site's island, in the page's language`, async () => {
      const html = await (await get(path)).text();
      expect(html).toContain('<bd-island name="ThemeSwitch"');
      expect(html).toContain(STRINGS[lang]["theme.toDark"]);
      expect(html).toContain('<script type="module" src="/client/loader.js"');
    });
  }
});
