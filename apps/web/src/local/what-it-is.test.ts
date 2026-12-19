import { describe, expect, test } from "bun:test";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../core/site.ts";

// #647: the about page says what the site is with its own numbers, and a
// topic says what it measured right under its headline, so a reader, a
// search engine or an AI answer can quote either on its own.

const site = createSite(() => createFixtureReadQueries("busy"));
const SLUG = "chipmaker-board-founder-ceo";
const html = async (path: string) =>
  (await site.fetch(new Request(`https://news.example${path}`))).text();

describe("what the site and a topic say first (issue 647)", () => {
  test("the about page says what the site is, with its numbers; no masthead has a line under it (owner, 2026-12-19)", async () => {
    expect(await html("/about")).toContain(
      "Breaker Delta reads the places where news starts, every hour. When 3 independent sources pick up the same story, it becomes a wave.",
    );
    expect(await html("/zh-hans/about")).toContain("Breaker Delta 每小时");
    for (const path of ["/", "/zh-hans/", "/edition/20261119T0200", "/tide", "/waves"]) {
      expect({ path, line: (await html(path)).includes("Masthead-tagline") }).toEqual({
        path,
        line: false,
      });
    }
  });

  test("a topic's sentence under its headline names its sources, echoes, day and height, then its lead time", async () => {
    const page = await html(`/topic/${SLUG}`);
    const dek = page.match(/<p class="TopicHeader-dek">(.*?)<\/p>/)?.[1] ?? "";
    expect(dek).toMatch(
      /^\d+ independent sources have reported this story, in \d+ echoes\. Breaker Delta called it a wave on .+; its wave height is now \d+\.( We first saw it .+ before it became a wave\.| It became a wave on the run that first saw it\.) .+\.$/,
    );
    // It comes right after the headline.
    expect(page.indexOf("TopicHeader-dek")).toBeGreaterThan(page.indexOf("</h1>"));
    expect(page.indexOf("TopicHeader-dek") - page.indexOf("</h1>")).toBeLessThan(20);
  });
});
