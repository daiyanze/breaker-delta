import { describe, expect, test } from "bun:test";
import { BEATS } from "./beats.ts";
import { createLanding } from "./landing.ts";
import { STRINGS } from "./strings/index.ts";

const landing = createLanding({ beats: BEATS });
const page = async (path: string) =>
  (await landing.fetch(new Request(`https://example.org${path}`))).text();
const beat = BEATS[0];

/** The boards' sample headline, in each language (ADR 0026, section 4: sample data). */
const SAMPLE_HEADLINES = [
  "Chipmaker board rules out its founder CEO",
  "芯片制造商董事会排除创始人回任 CEO 的可能",
  "半導体メーカーの取締役会、創業者のCEO復帰を否定",
];

describe("the front page: masthead and first screen (issue 484)", () => {
  for (const [path, lang] of [
    ["/", "en"],
    ["/zh-hans/", "zh"],
    ["/ja/", "ja"],
  ] as const) {
    test(`${path}: the masthead is a header before <main>, the first screen the first thing in it`, async () => {
      const html = await page(path);
      const header = html.indexOf('<header class="page">');
      const main = html.indexOf('<main id="main"');
      expect(header).toBeGreaterThan(-1);
      expect(header).toBeLessThan(main);
      expect(html.slice(header, main)).toContain("data-compact");
      expect(html.slice(header, main)).not.toContain("<h1");
      expect(html.slice(main)).toMatch(
        /^<main id="main" tabindex="-1"><section class="LandingHero">/,
      );
      expect(html.match(/<h1/g)?.length).toBe(1);
      const text = STRINGS[lang];
      for (const key of [
        "landing.headline",
        "landing.intro",
        "landing.cta.how",
        "nav.record",
      ] as const) {
        expect(html).toContain(text[key].replaceAll("&", "&amp;"));
      }
    });
  }

  test("the first button opens the live beat, named in the page's language", async () => {
    expect(await page("/")).toContain(`href="${beat?.origin}/"`);
    expect(await page("/zh-hans/")).toContain(`href="${beat?.origin}/zh-hans/"`);
    expect(await page("/ja/")).toContain(`${beat?.name.ja}版を開く`);
  });

  test("the masthead links to the page's sections and the language menu to each language's front page", async () => {
    const html = await page("/zh-hans/");
    for (const anchor of ["#beats", "#how", "#record", "#run"])
      expect(html).toContain(`href="${anchor}"`);
    for (const href of ['href="/"', 'href="/zh-hans/"', 'href="/ja/"'])
      expect(html).toContain(href);
    expect(html).toContain('class="Masthead-home" href="/zh-hans/"'); // the wordmark, in the page's language
    expect(html).toContain('<bd-island name="ThemeSwitch"');
  });

  test("after the sections, the masthead links to the docs site in the page's language (owner, 2026-12-13)", async () => {
    for (const [path, href, label] of [
      ["/", "https://docs.breakerdelta.com/", "Docs"],
      ["/zh-hans/", "https://docs.breakerdelta.com/zh-hans/", "文档"],
      ["/ja/", "https://docs.breakerdelta.com/ja/", "ドキュメント"],
    ] as const) {
      const html = await page(path);
      const run = html.indexOf('<a class="Masthead-link" href="#run">');
      const docs = html.indexOf(`<a class="Masthead-link" href="${href}">${label}</a>`);
      expect(run).toBeGreaterThan(-1);
      expect(docs).toBeGreaterThan(run);
    }
  });

  test("the masthead's last section link is the boards' word for running your own", async () => {
    expect(await page("/zh-hans/")).toContain('<a class="Masthead-link" href="#run">自己运行</a>');
    expect(await page("/ja/")).toContain('<a class="Masthead-link" href="#run">自分で動かす</a>');
  });

  test("no sample figure from the boards is written into the page", async () => {
    for (const path of ["/", "/zh-hans/", "/ja/"]) {
      const html = (await page(path)).replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]*>/g, " ");
      for (const sample of ["196", "181", "171"]) expect(html).not.toContain(sample);
      for (const headline of SAMPLE_HEADLINES) expect(html).not.toContain(headline);
    }
  });

  test("a list with no live beat fails at start, not as a front page that answers 404", () => {
    expect(() => createLanding({ beats: BEATS.map((b) => ({ ...b, live: false })) })).toThrow(
      "no live beat",
    );
  });
});
