import { describe, expect, test } from "bun:test";
import type { Image, ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../core/site.ts";

// News images (ADR 0031) as the site serves them, on the busy fixtures with
// images added here: addresses on example hosts, never a real news image.
// The site core cannot import fixtures (check-deps), so they are checked here.

const busy = createFixtureReadQueries("busy");

const imageOf = (slug: string): Image => ({
  url: `https://img.example.com/${slug}.jpg`,
  host: "press.example.com",
  echoId: `echo-${slug}`,
  echoUrl: `https://press.example.com/${slug}`,
  width: 1200,
  height: 675,
});

/** The busy set with news images on; every wave but the third has one, and the topic's clippings too. */
function withImages(q: ReadQueries, on = true): ReadQueries {
  return {
    ...q,
    siteMeta: async () => ({ ...(await q.siteMeta()), newsImages: on }),
    edition: async (opts) => {
      const e = await q.edition(opts);
      if (e === null || !on) return e;
      return {
        ...e,
        ranking: e.ranking.map((r, i) => ({ ...r, image: i === 2 ? null : imageOf(r.slug) })),
      };
    },
    topic: async (slug) => {
      const found = await q.topic(slug);
      if (found?.kind !== "topic" || !on) return found;
      const t = found.topic;
      return {
        kind: "topic",
        topic: {
          ...t,
          image: imageOf(t.slug),
          clippings: t.clippings.map((c) => ({ ...c, image: imageOf(`${t.slug}-${c.id}`) })),
        },
      };
    },
  };
}

async function fetchPage(q: ReadQueries, path = "/"): Promise<Response> {
  const res = await createSite(() => q).fetch(new Request(`http://x${path}`));
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  return res;
}

/** The latest edition's own page: the three tiers of headlines, where the front page's images are. */
const EDITION = "/edition/20261119T0500";
const page = async (q: ReadQueries, path = EDITION) => (await fetchPage(q, path)).text();
const frames = (html: string) => html.match(/<figure class="NewsImage">/g)?.length ?? 0;

describe("news images on an edition's page (ADR 0031, section 4)", () => {
  test("off: no frame, no picture, and the baseline policy", async () => {
    const res = await fetchPage(withImages(busy, false));
    const html = await res.text();
    expect(html).not.toContain("NewsImage");
    expect(html).not.toContain("WaveArt");
    expect(res.headers.get("content-security-policy")).not.toContain("https:;");
  });

  test("on: the lead and the two second-tier stories, each in its frame; images from any https: host", async () => {
    const res = await fetchPage(withImages(busy), EDITION);
    const html = await res.text();
    expect(frames(html)).toBe(3);
    const top = (await busy.edition())?.ranking[0];
    expect(html).toContain(
      `<img class="NewsImage-image" src="https://img.example.com/${top?.slug}.jpg" alt width="1200" height="675" loading="eager"`,
    );
    expect(html).toContain(
      `<a class="NewsImage-source" href="https://press.example.com/${top?.slug}">Image: press.example.com</a>`,
    );
    // The third wave has no image: its own picture, and a line that says so.
    expect(html).toContain(
      `<figcaption class="NewsImage-credit">Our own picture, not the source's</figcaption>`,
    );
    expect(res.headers.get("content-security-policy")).toContain("img-src 'self' data: https:");
  });

  // The mosaic (2026-12-19) has no design for a picture yet.
  test("the latest front page's mosaic has none", async () => {
    expect(frames(await page(withImages(busy), "/"))).toBe(0);
  });

  test("never in the index, the third tier or the rail", async () => {
    const html = await page(withImages(busy));
    const thirdTier = html.indexOf('<div class="Headline-columns Headline-columns-third">');
    expect(thirdTier).toBeGreaterThan(-1);
    expect(html.indexOf('<figure class="NewsImage">', thirdTier)).toBe(-1);
  });

  test("in the page's language", async () => {
    const html = await page(withImages(busy), `/zh-hans${EDITION}`);
    expect(html).toContain(">图片：press.example.com</a>");
  });
});

describe("news images on the topic page", () => {
  test("the image in the What happened rail, and a thumbnail on each clipping of the first screen", async () => {
    const top = (await busy.edition())?.ranking[0];
    const html = await page(withImages(busy), `/topic/${top?.slug}`);
    expect(html).toContain('<div class="WhatHappened-rail"><figure class="NewsImage">');
    expect(html).toContain('<img class="Clipping-thumb"');
    expect(await page(withImages(busy, false), `/topic/${top?.slug}`)).not.toContain(
      "Clipping-thumb",
    );
  });
});

describe("the text pages", () => {
  test("on: the privacy page names the publishers, the terms say how to have an image taken down", async () => {
    expect(await page(withImages(busy), "/privacy")).toContain("News images are loaded straight");
    expect(await page(withImages(busy), "/terms")).toContain('id="band-images"');
    expect(await page(withImages(busy, false), "/privacy")).not.toContain("News images");
    expect(await page(withImages(busy, false), "/terms")).not.toContain('id="band-images"');
  });
});
