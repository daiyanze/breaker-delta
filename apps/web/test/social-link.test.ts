/**
 * The footer's "Follow" column (owner, 2026-12-19), from the `socialX`
 * setting: none by default, so a self-hosted instance names no account.
 */
import { describe, expect, test } from "bun:test";
import type { ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../src/core/site.ts";
import { STRINGS } from "../src/core/strings/index.ts";

function siteWith(socialX: string) {
  const q = createFixtureReadQueries("busy");
  const layer: ReadQueries = {
    ...q,
    siteMeta: async () => ({ ...(await q.siteMeta()), socialX }),
  };
  const site = createSite(() => layer);
  return async (url: string) => {
    const res = await site.fetch(new Request(url), { address: "127.0.0.1" });
    return await res.text();
  };
}

const footerOf = (html: string) => html.slice(html.indexOf("<footer"));

describe("the footer's Follow column", () => {
  test("with the default, no page has the column or the link", async () => {
    const html = footerOf(await siteWith("")("http://localhost/"));
    expect(html).not.toContain(`>${STRINGS.en["footer.col.follow"]}<`);
    expect(html).not.toContain("x.com");
  });

  test("with socialX set, the column is the last one, in the page's language", async () => {
    const get = siteWith("https://x.com/daiyanze");
    const en = footerOf(await get("http://localhost/"));
    expect(en).toContain(`href="https://x.com/daiyanze">${STRINGS.en["footer.x"]}<`);
    expect(en.indexOf(`>${STRINGS.en["footer.col.follow"]}<`)).toBeGreaterThan(
      en.indexOf(`>${STRINGS.en["footer.col.about"]}<`),
    );
    for (const path of ["/zh-hans/", "/tide", "/about"]) {
      expect(footerOf(await get(`http://localhost${path}`))).toContain(
        'href="https://x.com/daiyanze"',
      );
    }
    expect(footerOf(await get("http://localhost/zh-hans/"))).toContain(
      `>${STRINGS.zh["footer.col.follow"]}<`,
    );
  });
});
