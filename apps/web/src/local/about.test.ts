import { describe, expect, test } from "bun:test";
import { LANGUAGE_TAGS, type ReadQueries, SettingsSchema } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../core/site.ts";

// The about page (#132), as the site serves it. The site core cannot import
// fixtures (check-deps), so it is checked here.

async function page(q: ReadQueries, path = "/about"): Promise<string> {
  const res = await createSite(() => q).fetch(new Request(`http://x${path}`));
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  return res.text();
}

const main = (html: string) => html.slice(html.indexOf("<main"), html.indexOf("</main>"));

describe("the about page, issue 132", () => {
  test("in every language, marked in the masthead, with the four anchors the site links to", async () => {
    const q = createFixtureReadQueries("busy");
    for (const [path, lang] of [
      ["/about", "en"],
      ["/zh-hans/about", "zh"],
      ["/ja/about", "ja"],
    ] as const) {
      const html = await page(q, path);
      expect(html).toContain(`<html lang="${LANGUAGE_TAGS[lang]}">`);
      expect(html).toContain(`href="${path}" aria-current="page"`);
      const ids = [...main(html).matchAll(/<section class="Band" id="(\w+)"/g)].map((m) => m[1]);
      expect(ids).toEqual(["height", "who", "own", "open"]);
    }
  });

  test("the sections in the boards' order, the numbers the site has, the links that exist", async () => {
    const html = main(await page(createFixtureReadQueries("busy")));
    expect(html).toContain('<h1 class="PageHero-title">News, measured as waves.</h1>');
    const names = [...html.matchAll(/class="Band-name">([^<]+)</g)].map((m) => m[1]);
    expect(names).toEqual([
      "How tall is a wave?",
      "What counts as independent?",
      "Who does what?",
      "Run your own",
      "Take the data",
    ]);
    const defaults = SettingsSchema.parse({});
    expect(html).toContain(`every hour. When ${defaults.waveThreshold} independent sources`);
    expect(html).toContain(`halves every ${defaults.halfLifeHours} hours.`);
    expect(html).not.toContain("14 days later");
    expect(html).toContain('<a class="Band-link" href="/sources">See every source we read</a>');
    expect(html).toContain(
      '<code class="RunYourOwn-command">bun install &amp;&amp; bun run local</code>',
    );
    const away = [...html.matchAll(/href="(https?:[^"]+)"/g)].map((m) => m[1] ?? "");
    expect(away.length).toBeGreaterThan(0);
    for (const href of away) expect(href).toStartWith("https://github.com/daiyanze/breaker-delta");
    expect(html).not.toContain("summarize@");
  });

  test("the daily email only where the site sends mail", async () => {
    const busy = createFixtureReadQueries("busy");
    expect(main(await page(busy))).toContain("Daily email");
    const off: ReadQueries = {
      ...busy,
      siteMeta: async () => ({ ...(await busy.siteMeta()), mail: { enabled: false } }),
    };
    expect(main(await page(off))).not.toContain("Daily email");
  });

  test("Take the data: the feed in the page's language, the API and the export marked planned", async () => {
    const q = createFixtureReadQueries("busy");
    for (const [path, feed, planned] of [
      ["/about", "/feed.xml", "Planned:"],
      ["/zh-hans/about", "/zh-hans/feed.xml", "计划中"],
      ["/ja/about", "/ja/feed.xml", "準備中"],
    ] as const) {
      const html = main(await page(q, path));
      const open = html.slice(html.indexOf('id="open"'));
      expect(open).toContain(`href="${feed}"`);
      expect(open).toContain("/issues/68");
      expect(open).toContain("/issues/85");
      expect(open.split(planned).length - 1).toBeGreaterThanOrEqual(2);
      expect(html).not.toContain("deploy-cloudflare");
    }
  });
});
