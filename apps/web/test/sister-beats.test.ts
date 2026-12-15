/**
 * The project's other beats on the site (ADR 0026, section 11; issue 491):
 * the masthead's beat menu and the footer's "Sister beats", from the
 * `sisterBeats` and `beatsDirectory` settings.
 */
import { describe, expect, test } from "bun:test";
import type { ReadQueries, SiteMeta } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../src/core/site.ts";

const HERE = "https://ai-tech.example.org";
const SEA = "https://sea.example.org";
const BEATS: SiteMeta["sisterBeats"] = [
  {
    origin: HERE,
    name: [
      { lang: "en", text: "AI and tech" },
      { lang: "zh", text: "AI 与科技" },
      { lang: "ja", text: "AI とテック" },
    ],
    line: [{ lang: "en", text: "Models, chips and the companies behind them." }],
  },
  {
    origin: SEA,
    name: [
      { lang: "en", text: "The sea" },
      { lang: "zh", text: "海洋" },
    ],
    line: [
      { lang: "en", text: "Tides, ships and ports." },
      { lang: "zh", text: "潮汐、船只和港口。" },
    ],
  },
];

function siteWith(beats: Partial<Pick<SiteMeta, "sisterBeats" | "beatsDirectory">>) {
  const q = createFixtureReadQueries("busy");
  const layer: ReadQueries = {
    ...q,
    siteMeta: async () => ({ ...(await q.siteMeta()), ...beats }),
  };
  const site = createSite(() => layer);
  return async (url: string) => {
    const res = await site.fetch(new Request(url), { address: "127.0.0.1" });
    return { status: res.status, html: await res.text() };
  };
}

describe("the beat menu and Sister beats (issue 491)", () => {
  test("with the defaults, neither is on any page", async () => {
    const get = siteWith({});
    for (const path of ["/", "/zh-hans/", "/ja/", "/about", "/record", "/changes", "/nowhere"]) {
      const { html } = await get(`${HERE}${path}`);
      expect({ path, menu: html.includes("Masthead-beat") }).toEqual({ path, menu: false });
      expect({ path, list: html.includes("Footer-beats") }).toEqual({ path, list: false });
    }
  });

  test("this site's own beat is marked in the menu and left out of the footer", async () => {
    const get = siteWith({ sisterBeats: BEATS, beatsDirectory: "https://breakerdelta.com/#beats" });
    const { status, html } = await get(`${HERE}/`);
    expect(status).toBe(200);
    expect(html).toContain('aria-label="Beat: AI and tech">AI and tech<svg');
    expect(html).toContain(
      `<a class="Masthead-beat" href="${HERE}/" aria-current="true"><span class="Masthead-beat-name">AI and tech</span><span class="Masthead-beat-line">You are here</span></a>`,
    );
    expect(html).toContain(
      `<a class="Masthead-beat" href="${SEA}/"><span class="Masthead-beat-name">The sea</span><span class="Masthead-beat-line">Tides, ships and ports.</span></a>`,
    );
    expect(html).toContain(
      '<a class="Masthead-beat-all" href="https://breakerdelta.com/#beats">All beats at breakerdelta.com</a>',
    );
    const start = html.indexOf('<section class="Footer-beats"');
    const footer = html.slice(start, html.indexOf("</section>", start));
    expect(footer).toContain(">Sister beats</h2>");
    expect(footer).toContain(`<a class="Footer-beat-name" href="${SEA}/">The sea</a>`);
    expect(footer).not.toContain(`href="${HERE}/"`);
    expect(footer).toContain("Every Breaker Delta beat, on one page, at breakerdelta.com.");
  });

  test("each page takes a beat's text in its language, else the first", async () => {
    const get = siteWith({ sisterBeats: BEATS });
    const zh = (await get(`${HERE}/zh-hans/`)).html;
    expect(zh).toContain('aria-label="版面：AI 与科技">AI 与科技<svg');
    expect(zh).toContain('<span class="Masthead-beat-line">你在这里</span>');
    expect(zh).toContain(
      '<span class="Masthead-beat-name">海洋</span><span class="Masthead-beat-line">潮汐、船只和港口。</span>',
    );
    expect(zh).toContain(">姐妹版面</h2>");
    const ja = (await get(`${HERE}/ja/`)).html;
    expect(ja).toContain('aria-label="版：AI とテック">AI とテック<svg');
    // No Japanese name or line for the sea: its first, English.
    expect(ja).toContain(
      '<span class="Masthead-beat-name">The sea</span><span class="Masthead-beat-line">Tides, ships and ports.</span>',
    );
    expect(ja).toContain(">ほかの版</h2>");
  });

  test("with no directory there is no All beats link", async () => {
    const { html } = await siteWith({ sisterBeats: BEATS })(`${HERE}/`);
    expect(html).not.toContain("Masthead-beat-all");
    expect(html).not.toContain(">All beats</a>");
  });

  test("on an address the list does not name, no beat is marked and the footer lists them all", async () => {
    const { html } = await siteWith({ sisterBeats: BEATS })("https://bd-web.example.workers.dev/");
    expect(html).toContain('aria-label="Beats">Beats<svg');
    expect(html).not.toContain('aria-current="true"><span class="Masthead-beat-name">');
    const start = html.indexOf('<section class="Footer-beats"');
    const footer = html.slice(start, html.indexOf("</section>", start));
    expect(footer).toContain(`href="${HERE}/"`);
    expect(footer).toContain(`href="${SEA}/"`);
  });

  test("a list naming only this site shows neither", async () => {
    const [own] = BEATS;
    if (own === undefined) throw new Error("no beat");
    const { html } = await siteWith({
      sisterBeats: [own],
      beatsDirectory: "https://breakerdelta.com",
    })(`${HERE}/`);
    expect(html).not.toContain("Masthead-beat");
    expect(html).not.toContain("Footer-beats");
  });
});
