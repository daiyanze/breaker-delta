import { describe, expect, test } from "bun:test";
import { BEATS } from "./beats.ts";
import { createLanding } from "./landing.ts";
import { REPOSITORY, RUN_COMMAND } from "./links.ts";
import { STRINGS } from "./strings/index.ts";

const beat = BEATS[0];
if (beat === undefined) throw new Error("no beat");
const landing = createLanding({ beats: BEATS, boards: async () => null });
const page = async (path: string) =>
  (await landing.fetch(new Request(`https://example.org${path}`))).text();

describe("the landing page's middle sections (issue 486)", () => {
  test("every masthead link and the hero's second button lead to a section on the page", async () => {
    const html = await page("/");
    for (const anchor of ["beats", "how", "record", "run"]) {
      expect(html).toContain(`href="#${anchor}"`);
      expect(html).toMatch(new RegExp(`<section class="Band" id="${anchor}"`));
    }
  });

  test("no rule between the sections: every other one lies on the sea, the rest have none above (owner, 2026-12-12)", async () => {
    const html = await page("/");
    for (const anchor of ["how", "run"]) {
      expect(html).toContain(
        `<div class="Band-sea"><div class="page"><section class="Band" id="${anchor}" data-rule="none"`,
      );
    }
    for (const anchor of ["beats", "record"]) {
      expect(html).toContain(
        `<div class="page"><section class="Band" id="${anchor}" data-rule="none"`,
      );
    }
    expect(html).toContain('<div class="Footer-top" data-rule="none">');
  });

  test("the sections come in the boards' order, after the beats", async () => {
    const html = await page("/");
    const at = ["beats", "how", "record", "run"].map((a) => html.indexOf(`id="${a}"`));
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  for (const [path, lang, prefix] of [
    ["/", "en", ""],
    ["/zh/", "zh", "/zh"],
    ["/ja/", "ja", "/ja"],
  ] as const) {
    test(`${path}: the track record on the beat in the page's language, the repository, the command`, async () => {
      const html = await page(path);
      expect(html).toContain(`href="${beat.origin}${prefix}/record"`);
      expect(html).toContain(`href="${REPOSITORY}"`);
      expect(html).toContain(`<code>${RUN_COMMAND.replaceAll("&", "&amp;")}</code>`);
      const t = STRINGS[lang];
      for (const key of [
        "landing.how.echo.text",
        "landing.record.kicker",
        "landing.run.text",
        "landing.record.link",
        "landing.run.title",
      ] as const) {
        expect(html).toContain(t[key]);
      }
    });
  }
});
