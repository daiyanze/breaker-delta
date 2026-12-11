/**
 * The footer's "GitHub" link, from the `sourceRepository` setting: the
 * project's own repository by default, a fork when an operator sets one,
 * and no link when it is empty.
 */
import { describe, expect, test } from "bun:test";
import type { ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../src/core/site.ts";
import { STRINGS } from "../src/core/strings/index.ts";

function footerWith(sourceRepository?: string) {
  const q = createFixtureReadQueries("busy");
  const layer: ReadQueries = {
    ...q,
    siteMeta: async () => ({
      ...(await q.siteMeta()),
      ...(sourceRepository === undefined ? {} : { sourceRepository }),
    }),
  };
  const site = createSite(() => layer);
  return async (url: string) => {
    const html = await (await site.fetch(new Request(url), { address: "127.0.0.1" })).text();
    return html.slice(html.indexOf("<footer"));
  };
}

const LABEL = `>${STRINGS.en["footer.github"]}<`;

describe("the footer's source link", () => {
  test("by default, the project's own repository", async () => {
    expect(await footerWith()("http://localhost/")).toContain(
      `href="https://github.com/daiyanze/breaker-delta"${LABEL}`,
    );
  });

  test("an operator's fork when set", async () => {
    const html = await footerWith("https://github.com/someone/breaker-delta")("http://localhost/");
    expect(html).toContain(`href="https://github.com/someone/breaker-delta"${LABEL}`);
    expect(html).not.toContain("github.com/daiyanze");
  });

  test("no link when empty", async () => {
    expect(await footerWith("")("http://localhost/")).not.toContain(LABEL);
  });
});
