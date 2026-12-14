import { describe, expect, test } from "bun:test";
import { LANGUAGE_TAGS } from "@bd/contracts";
import { BEATS } from "./beats.ts";
import { createLanding } from "./landing.ts";
import { STRINGS } from "./strings/index.ts";

const landing = createLanding({ beats: BEATS, boards: async () => null });
const get = (path: string) => landing.fetch(new Request(`https://example.org${path}`));

describe("the landing page's 404 page (issue 534)", () => {
  for (const [path, lang, home] of [
    ["/nowhere", "en", "/"],
    ["/zh-hans/nowhere", "zh", "/zh-hans/"],
    ["/ja/nowhere", "ja", "/ja/"],
  ] as const) {
    test(`${path}: 404 in its language, the masthead before <main>, the switch, the menu, the page's margins`, async () => {
      const res = await get(path);
      expect(res.status).toBe(404);
      const html = await res.text();
      expect(html).toContain(`<html lang="${LANGUAGE_TAGS[lang]}"`);
      expect(html).toContain('<meta name="robots" content="noindex"/>');
      const header = html.indexOf('<header class="page">');
      const main = html.indexOf('<main class="page" id="main" tabindex="-1">');
      expect(header).toBeGreaterThan(-1);
      expect(main).toBeGreaterThan(header);
      expect(html.slice(header, main)).toContain('<bd-island name="ThemeSwitch"');
      for (const href of ['href="/"', 'href="/zh-hans/"', 'href="/ja/"'])
        expect(html).toContain(href);
      expect(html).toContain(`<a class="Masthead-home" href="${home}">`);
      // The sections are the front page's: its address and the anchor.
      expect(html).toContain(`<a class="Masthead-link" href="${home}#beats">`);
      expect(html.slice(main)).toContain(STRINGS[lang]["notFound.page"]);
      expect(html.slice(main)).toContain(`href="${home}"`);
    });
  }

  test("the front page's links stay bare anchors", async () => {
    expect(await (await get("/zh-hans/")).text()).toContain(
      '<a class="Masthead-link" href="#beats">',
    );
  });
});
