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

const EDITION = "/edition/20261119T0200";
const page = async (q: ReadQueries, path = "/") => (await fetchPage(q, path)).text();
const frames = (html: string) => html.match(/<figure class="NewsImage">/g)?.length ?? 0;

describe("news images and the front page (ADR 0031, section 4)", () => {
  test("off: no frame, no picture, and the baseline policy", async () => {
    const res = await fetchPage(withImages(busy, false));
    const html = await res.text();
    expect(html).not.toContain("NewsImage");
    expect(html).not.toContain("WaveArt");
    expect(res.headers.get("content-security-policy")).not.toContain("https:;");
  });

  // The mosaic (2026-12-19) has no design for a picture yet: the latest
  // front page and an edition's own page show none, on or off.
  test("on: the mosaic has none, on the latest front page or an edition's", async () => {
    for (const path of ["/", EDITION, `/zh-hans${EDITION}`]) {
      expect({ path, frames: frames(await page(withImages(busy), path)) }).toEqual({
        path,
        frames: 0,
      });
    }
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
