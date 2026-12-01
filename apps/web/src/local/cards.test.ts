import { describe, expect, spyOn, test } from "bun:test";
import type { ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import type { ShareCardRequest, ShareCards } from "@bd/ports";
import { createSite } from "../core/site.ts";

// #129: a topic's share card as the site answers it. The drawing is the
// pipeline's (`apps/pipeline/test/cards.test.ts`); here the port is a stand-in.

const SLUG = "chipmaker-board-founder-ceo";
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

function site(q: ReadQueries = createFixtureReadQueries("busy"), answer = async () => PNG) {
  const asked: ShareCardRequest[] = [];
  const cards: ShareCards = {
    card: (request) => {
      asked.push(request);
      return answer();
    },
  };
  const get = (path: string, headers: Record<string, string> = {}) =>
    createSite(() => q, cards).fetch(new Request(`https://news.example${path}`, { headers }));
  return { asked, get };
}

describe("the card's own URL", () => {
  for (const lang of ["en", "zh", "ja"]) {
    for (const orientation of ["landscape", "tall"]) {
      test(`${lang}, ${orientation}: asks the pipeline with the read contract's data`, async () => {
        const { asked, get } = site();
        const res = await get(`/og/topic/${SLUG}/${lang}-${orientation}.png`);
        expect(res.status).toBe(200);
        expect(res.headers.get("content-type")).toBe("image/png");
        expect(res.headers.get("cache-control")).toBe("no-cache");
        expect(new Uint8Array(await res.arrayBuffer())).toEqual(PNG);
        const data = await createFixtureReadQueries("busy").shareCard({
          kind: "topic",
          slug: SLUG,
          lang: lang as "en",
        });
        expect(data).not.toBeNull();
        expect(asked as unknown[]).toEqual([
          {
            orientation,
            url: `https://news.example${lang === "en" ? "" : `/${lang}`}/topic/${SLUG}`,
            siteName: "Breaker Delta",
            data,
          },
        ]);
      });
    }
  }

  test("is one address in every language: the browser's language moves no one", async () => {
    const { get } = site();
    const res = await get(`/og/topic/${SLUG}/en-landscape.png`, { "accept-language": "zh" });
    expect(res.status).toBe(200);
    expect(res.headers.get("vary")).toBeNull();
  });

  const missing = [
    "/og/topic/nope/en-landscape.png",
    // Merged into another topic: `ReadQueries.shareCard` has none for it.
    "/og/topic/chipmaker-founder-ousted/en-landscape.png",
    `/og/topic/${SLUG}/fr-landscape.png`,
    `/og/topic/${SLUG}/en-wide.png`,
    `/og/topic/${SLUG}/en-landscape.jpg`,
    `/og/topic/${SLUG}/en-landscape.png/x`,
    "/og/topic/..%2Fraw/en-landscape.png",
    "/og/topic/A_B/en-tall.png",
    "/og/topic//en-tall.png",
    "/og/site/front/en-landscape.png",
    "/og/",
    `/zh/og/topic/${SLUG}/zh-landscape.png`,
  ];
  for (const path of missing) {
    test(`${path} is a 404 and asks the pipeline nothing`, async () => {
      const { asked, get } = site();
      expect((await get(path)).status).toBe(404);
      expect(asked).toEqual([]);
    });
  }

  test("a language the site does not have has no card, whatever the query layer says", async () => {
    const q = createFixtureReadQueries("busy");
    const meta = await q.siteMeta();
    const { asked, get } = site({ ...q, siteMeta: async () => ({ ...meta, languages: ["en"] }) });
    expect((await get(`/og/topic/${SLUG}/zh-landscape.png`)).status).toBe(404);
    expect(asked).toEqual([]);
    expect((await get(`/og/topic/${SLUG}/en-landscape.png`)).status).toBe(200);
  });

  test("data that is not the topic's card is not passed on", async () => {
    const q = createFixtureReadQueries("busy");
    const { asked, get } = site({ ...q, shareCard: async () => ({ card: "about", lang: "en" }) });
    expect((await get(`/og/topic/${SLUG}/en-tall.png`)).status).toBe(404);
    expect(asked).toEqual([]);
  });

  test("a pipeline that fails is a 503, and its message stays out of the page and the log", async () => {
    const log = spyOn(console, "error").mockImplementation(() => {});
    try {
      const { get } = site(undefined, () => Promise.reject(new TypeError("fetched text")));
      const res = await get(`/og/topic/${SLUG}/en-tall.png`);
      expect(res.status).toBe(503);
      expect(await res.text()).toBe("share card unavailable");
      expect(log.mock.calls).toEqual([["[site] share card failed: TypeError"]]);
    } finally {
      log.mockRestore();
    }
  });

  test("with no pipeline to ask there are no cards", async () => {
    const q = createFixtureReadQueries("busy");
    const bare = createSite(() => q);
    const url = `https://news.example/og/topic/${SLUG}/en-landscape.png`;
    expect((await bare.fetch(new Request(url))).status).toBe(404);
    const placeholder = createSite(() => null, { card: async () => PNG });
    expect((await placeholder.fetch(new Request(url))).status).toBe(404);
  });
});

describe("the topic page", () => {
  const metas = (html: string) =>
    [
      ...html.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+)" content="([^"]*)"\/?>/g),
    ].map((m) => [m[1], m[2]]);
  const save = (html: string) => /<span class="TopicHeader-save">(.*?)<\/span>/.exec(html)?.[1];

  test("its preview image is the landscape card in the page's language, at an absolute URL", async () => {
    const { get } = site();
    for (const [path, lang] of [
      [`/topic/${SLUG}`, "en"],
      [`/zh/topic/${SLUG}`, "zh"],
      [`/ja/topic/${SLUG}`, "ja"],
    ]) {
      const html = await (await get(path as string)).text();
      expect(metas(html)).toEqual([
        ["og:image", `https://news.example/og/topic/${SLUG}/${lang}-landscape.png`],
        ["og:image:type", "image/png"],
        ["og:image:width", "1200"],
        ["og:image:height", "630"],
        ["twitter:card", "summary_large_image"],
      ]);
      expect(html.indexOf("og:image")).toBeLessThan(html.indexOf("</head>"));
    }
  });

  test("the image it names answers, and so does the one it offers to save", async () => {
    const { get } = site();
    const html = await (await get(`/ja/topic/${SLUG}`)).text();
    const image = new URL(metas(html)[0]?.[1] ?? "");
    expect((await get(image.pathname)).status).toBe(200);
    const href = /href="([^"]+)"/.exec(save(html) ?? "")?.[1];
    expect((await get(href ?? "")).status).toBe(200);
  });

  test("Save image saves the tall card in the page's language", async () => {
    const { get } = site();
    for (const [path, lang, label] of [
      [`/topic/${SLUG}`, "en", "Save image"],
      [`/zh/topic/${SLUG}`, "zh", "保存图片"],
      [`/ja/topic/${SLUG}`, "ja", "画像を保存"],
    ]) {
      expect(save(await (await get(path as string)).text())).toBe(
        `<a class="Button" href="/og/topic/${SLUG}/${lang}-tall.png" download="${SLUG}-${lang}.png" data-variant="secondary">${label}</a>`,
      );
    }
  });

  test("a topic with no card, and a site with no pipeline, name none", async () => {
    const { get } = site();
    // The fixture set has no card for this one.
    const without = await (await get("/topic/ai-lab-sued-over-agents")).text();
    const bare = await (
      await createSite(() => createFixtureReadQueries("busy")).fetch(
        new Request(`https://news.example/topic/${SLUG}`),
      )
    ).text();
    for (const html of [without, bare]) {
      expect(html).toContain("TopicHeader-actions");
      expect(metas(html)).toEqual([]);
      expect(save(html)).toBeUndefined();
    }
  });
});
