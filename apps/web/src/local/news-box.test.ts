import { describe, expect, test } from "bun:test";
import type { ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../core/site.ts";
import { handle } from "../select.ts";

// The newspaper box (front page redesign, 2026-12), as the site serves it:
// on an edition's own page since the latest front page became the mosaic
// (2026-12-19). The site core cannot import fixtures (check-deps), so it
// is checked here. Every address is under example.org.

const busy = createFixtureReadQueries("busy");
const LATEST = "20261119T0500";
const OLDER = "20261119T0200";

async function page(q: ReadQueries, path = `/edition/${LATEST}`): Promise<string> {
  const res = await createSite(() => q).fetch(new Request(`http://x${path}`));
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  return res.text();
}

/** The box's markup: from its section to the index that follows it in the rail. */
function box(html: string): string {
  const from = html.indexOf('<section class="NewsBox"');
  expect(from).toBeGreaterThan(-1);
  return html.slice(from, html.indexOf('<bd-island name="Index"', from));
}

const rack = (html: string) =>
  [...box(html).matchAll(/<li class="NewsBox-paper"><a class="EditionPaper" href="([^"]+)"/g)].map(
    (m) => m[1],
  );

describe("the newspaper box on an edition's page", () => {
  test("at the top of the front band's rail: the edition, the tallest wave's headline, the facts", async () => {
    const edition = await busy.edition();
    if (edition === null) throw new Error("busy has an edition");
    const html = await page(busy);
    expect(html).toContain(
      '<div class="Band-aside"><section class="NewsBox" aria-label="Newspaper box">',
    );
    const top = edition.ranking[0];
    const title = top?.headlines.find((h) => h.lang === "en")?.text ?? top?.sourceHeadline.text;
    expect(title).toBeDefined();
    expect(box(html)).toContain(
      '<p class="NewsBox-sign">Self-service papers</p><div class="NewsBox-window">' +
        '<h2 class="NewsBox-title">The 14:00 edition</h2>' +
        `<p class="NewsBox-headline" lang="en">${title}</p>` +
        '<p class="NewsBox-facts">Sea state: choppy. 16 waves up, 5 new today.</p></div>',
    );
    expect(box(html)).not.toContain("NewsBox-back");
  });

  test("the slot is the subscribe form with its own field and button; the footer keeps its form", async () => {
    const html = await page(busy, `/zh-hans/edition/${LATEST}`);
    const slot = box(html);
    expect(slot).toContain('<div class="NewsBox-slot"><bd-island name="SubscribeForm"');
    expect(slot).toContain('action="/zh-hans/subscribe"');
    expect(slot).toContain('id="news-box-email"');
    expect(slot).toContain(">取报（订阅）</button>");
    expect(slot).toMatch(/<input type="hidden" name="since" value="\d+"\/>/);
    expect(slot).toContain('<a class="SubscribeForm-privacy" href="/zh-hans/privacy">');
    expect(html.match(/<form class="SubscribeForm-form"/g)).toHaveLength(2);
  });

  test("a site that sends no email: the box has no slot, and the page no form", async () => {
    const off: ReadQueries = {
      ...busy,
      siteMeta: async () => ({ ...(await busy.siteMeta()), mail: { enabled: false } }),
    };
    const html = await page(off);
    expect(box(html)).not.toContain("NewsBox-slot");
    expect(html).not.toContain('<form class="SubscribeForm-form"');
  });

  test("the rack: the three newest runs other than the page's, newest first, and the link to the stand", async () => {
    const html = await page(busy);
    expect(rack(html)).toEqual([
      "/edition/20261119T0400",
      "/edition/20261119T0300",
      "/edition/20261119T0200",
    ]);
    expect(box(html)).toContain(
      '<a class="NewsBox-earlier" href="#newsstand">Earlier editions</a>',
    );
    expect(html).toContain('<section class="Newsstand" id="newsstand"');
    // The latest front page has neither the box nor the stand (2026-12), nor has the tide page.
    for (const path of ["/", "/tide"]) {
      const other = await page(busy, path);
      expect(other).not.toContain('<section class="Newsstand"');
      expect(other).not.toContain('<section class="NewsBox"');
    }
    const older = await page(busy, `/edition/${OLDER}`);
    expect(box(older)).toContain(
      '<a class="NewsBox-earlier" href="#newsstand">Earlier editions</a>',
    );
    expect(older).toContain('<section class="Newsstand" id="newsstand"');
  });

  test("an older edition's page: the way back in the window, and the rack leaves that edition out", async () => {
    const html = await page(busy, `/edition/${OLDER}`);
    expect(box(html)).toContain('<h2 class="NewsBox-title">The 11:00 edition</h2>');
    expect(box(html)).toContain('<a class="NewsBox-back" href="/">Back to the latest edition</a>');
    expect(rack(html)).toEqual([
      "/edition/20261119T0500",
      "/edition/20261119T0400",
      "/edition/20261119T0300",
    ]);
  });

  test("no wave up: no front band, so no box", async () => {
    expect(await page(createFixtureReadQueries("fresh"), "/")).not.toContain("NewsBox");
  });
});

describe("the answer to a post of the subscribe form shows in the mosaic's tile", () => {
  const post = async () => {
    const res = await handle(
      new Request("http://site/subscribe", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", origin: "http://site" },
        body: new URLSearchParams({ email: "reader@example.org", since: "1" }).toString(),
      }),
      { READ_SOURCE: "fixtures", FIXTURE_SET: "busy" },
      undefined,
      {
        cards: null,
        desk: null,
        subscriptions: {
          subscribe: async () => ({ kind: "sent" }) as const,
        } as never,
      },
      null,
      { address: "127.0.0.9" },
    );
    return res.text();
  };

  test("with the tile on the page, the tile answers and the footer's form rests", async () => {
    const html = await post();
    expect(html.match(/data-state="sent"/g)).toHaveLength(1);
    expect(html).toContain(
      '<div class="Mosaic-subscribe"><div class="SubscribeForm" data-state="sent">',
    );
    const footer = html.slice(html.indexOf("<footer"));
    expect(footer).toContain('<form class="SubscribeForm-form"');
    expect(footer).not.toContain("reader@example.org");
  });
});
