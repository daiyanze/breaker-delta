/**
 * The footer's link to the docs site (issue 564), from the `docsUrl`
 * setting: none by default, so a self-hosted instance links nowhere.
 */
import { describe, expect, test } from "bun:test";
import type { ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../src/core/site.ts";
import { STRINGS } from "../src/core/strings/index.ts";

function siteWith(docsUrl: string) {
  const q = createFixtureReadQueries("busy");
  const layer: ReadQueries = {
    ...q,
    siteMeta: async () => ({ ...(await q.siteMeta()), docsUrl }),
  };
  const site = createSite(() => layer);
  return async (url: string) => {
    const res = await site.fetch(new Request(url), { address: "127.0.0.1" });
    return await res.text();
  };
}

const footerOf = (html: string) => html.slice(html.indexOf("<footer"));

describe("the footer's docs link (issue 564)", () => {
  test("with the default, no page links to a docs site", async () => {
    const html = footerOf(await siteWith("")("http://localhost/"));
    expect(html).not.toContain(`>${STRINGS.en["footer.docs"]}<`);
  });

  test("with docsUrl set, the footer links to it in the page's language", async () => {
    const get = siteWith("https://doc.breakerdelta.com");
    expect(footerOf(await get("http://localhost/"))).toContain(
      `href="https://doc.breakerdelta.com">${STRINGS.en["footer.docs"]}<`,
    );
    expect(footerOf(await get("http://localhost/zh-hans/"))).toContain(
      `>${STRINGS.zh["footer.docs"]}<`,
    );
  });
});
