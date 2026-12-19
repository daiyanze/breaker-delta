import { describe, expect, spyOn, test } from "bun:test";
import type { Language, ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import type { ShareCardRequest, ShareCards } from "@bd/ports";
import { SITE_CARDS, siteCardPath } from "../core/card-path.ts";
import { prefixOf } from "../core/languages.ts";
import { siteCardOf } from "../core/pages/head.tsx";
import { REMOVED_PATHS, ROUTES } from "../core/routes.ts";
import { createSite } from "../core/site.ts";

const REMOVED: ReadonlySet<string> = new Set(REMOVED_PATHS);

// #129 and #154: a share card as the site answers it. The drawing is the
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
    createSite(() => q, { cards }).fetch(new Request(`https://news.example${path}`, { headers }));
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
            url: `https://news.example${lang === "en" ? "" : `/${prefixOf(lang as Language)}`}/topic/${SLUG}`,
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
    `/zh-hans/og/topic/${SLUG}/zh-landscape.png`,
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
    const placeholder = createSite(() => null, { cards: { card: async () => PNG } });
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
      [`/zh-hans/topic/${SLUG}`, "zh"],
      [`/ja/topic/${SLUG}`, "ja"],
    ]) {
      const html = await (await get(path as string)).text();
      const title = /<title>([^<]*)<\/title>/.exec(html)?.[1];
      expect(metas(html).slice(0, 6)).toEqual([
        ["og:image", `https://news.example/og/topic/${SLUG}/${lang}-landscape.png`],
        ["og:image:type", "image/png"],
        ["og:image:width", "1200"],
        ["og:image:height", "630"],
        ["twitter:card", "summary_large_image"],
        ["og:title", title ?? "no <title>"],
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
      [`/zh-hans/topic/${SLUG}`, "zh", "保存图片"],
      [`/ja/topic/${SLUG}`, "ja", "画像を保存"],
    ]) {
      expect(save(await (await get(path as string)).text())).toBe(
        `<a class="Button" href="/og/topic/${SLUG}/${lang}-tall.png" download="${SLUG}-${lang}.png" data-variant="secondary">${label}</a>`,
      );
    }
  });

  test("a topic with no card shows the About card, and offers none to save (issue 154)", async () => {
    const { get } = site();
    // The fixture set has no card for this one.
    const html = await (await get("/zh-hans/topic/ai-lab-sued-over-agents")).text();
    expect(html).toContain("TopicHeader-actions");
    expect(metas(html)[0]).toEqual(["og:image", "https://news.example/og/site/about/zh.png"]);
    expect(save(html)).toBeUndefined();
  });

  test("a site with no pipeline names no image", async () => {
    const bare = createSite(() => createFixtureReadQueries("busy"));
    for (const path of [`/topic/${SLUG}`, "/", "/waves", "/ja/"]) {
      const html = await (await bare.fetch(new Request(`https://news.example${path}`))).text();
      expect(html).toContain("</head>");
      expect(metas(html).filter(([name]) => name?.startsWith("og:image"))).toEqual([]);
      // Without an image, the small Twitter card (#71).
      expect(metas(html).filter(([name]) => name === "twitter:card")).toEqual([
        ["twitter:card", "summary"],
      ]);
      expect(save(html)).toBeUndefined();
    }
  });

  test("a topic page's preview is titled by its headline, with cards or without (#69)", async () => {
    const bare = createSite(() => createFixtureReadQueries("busy"));
    const { get } = site();
    for (const [path, title] of [
      [`/topic/${SLUG}`, "Chipmaker board rules out bringing back its founder CEO · Breaker Delta"],
      [`/zh-hans/topic/${SLUG}`, undefined],
    ] as const) {
      for (const html of [
        await (await get(path)).text(),
        await (await bare.fetch(new Request(`https://news.example${path}`))).text(),
      ]) {
        const own = /<title>([^<]*)<\/title>/.exec(html)?.[1];
        expect(own).toEndWith(" · Breaker Delta");
        if (title !== undefined) expect(own).toBe(title);
        expect(metas(html).filter(([name]) => name === "og:title")).toEqual([["og:title", own]]);
      }
    }
  });

  test("other pages' previews are titled by their own <title> (#71)", async () => {
    const { get } = site();
    for (const path of ["/", "/waves", "/ja/", "/sources"]) {
      const html = await (await get(path)).text();
      const own = /<title>([^<]*)<\/title>/.exec(html)?.[1];
      expect([path, metas(html).filter(([name]) => name === "og:title")]).toEqual([
        path,
        [["og:title", own]],
      ]);
    }
  });
});

// #154: the site's own cards, and the preview image of every other page.
describe("the site's own cards", () => {
  const metas = (html: string) =>
    [
      ...html.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+)" content="([^"]*)"\/?>/g),
    ].map((m) => [m[1], m[2]]);

  for (const lang of ["en", "zh", "ja"] as const) {
    for (const card of SITE_CARDS) {
      test(`${card}, ${lang}: asks the pipeline with the read contract's data and the front page`, async () => {
        const { asked, get } = site();
        const res = await get(siteCardPath(card, lang));
        expect(res.status).toBe(200);
        expect(res.headers.get("content-type")).toBe("image/png");
        expect(res.headers.get("cache-control")).toBe("no-cache");
        const data = await createFixtureReadQueries("busy").shareCard({ kind: "site", card, lang });
        expect(data).not.toBeNull();
        expect(asked as unknown[]).toEqual([
          {
            orientation: "landscape",
            url: `https://news.example${lang === "en" ? "/" : `/${prefixOf(lang)}/`}`,
            siteName: "Breaker Delta",
            data,
          },
        ]);
      });
    }
  }

  const missing = [
    "/og/site/front/fr.png",
    "/og/site/topic/en.png",
    "/og/site/Front/en.png",
    "/og/site/front/en.png/x",
    "/og/site/front/en.jpg",
    "/og/site/front/en-tall.png",
    "/og/site/front.png",
    "/og/site//en.png",
    "/og/site/..%2Ffront/en.png",
    "/zh-hans/og/site/front/zh.png",
  ];
  for (const path of missing) {
    test(`${path} is a 404 and asks the pipeline nothing`, async () => {
      const { asked, get } = site();
      expect((await get(path)).status).toBe(404);
      expect(asked).toEqual([]);
    });
  }

  test("a language the site does not have has none: the quiet set is English only", async () => {
    const { asked, get } = site(createFixtureReadQueries("quiet"));
    expect((await get("/og/site/front/zh.png")).status).toBe(404);
    expect(asked).toEqual([]);
    expect((await get("/og/site/front/en.png")).status).toBe(200);
  });

  test("a topic's data for a site card, or a site card's for a topic, is not passed on", async () => {
    const q = createFixtureReadQueries("busy");
    const topic = await q.shareCard({ kind: "topic", slug: SLUG, lang: "en" });
    const swapped = site({ ...q, shareCard: async () => topic });
    expect((await swapped.get("/og/site/about/en.png")).status).toBe(404);
    expect(swapped.asked).toEqual([]);
  });

  test("with no pipeline to ask there are none", async () => {
    const bare = createSite(() => createFixtureReadQueries("busy"));
    const res = await bare.fetch(new Request("https://news.example/og/site/front/en.png"));
    expect(res.status).toBe(404);
  });

  test("which card a page shows: board 47's rule, except an edition shows the front page's (the agent's choice, departing from the board's catch-all)", () => {
    const cases: [string, string][] = [
      ["/", "front"],
      ["/edition/20261119T0500", "front"],
      ["/topic/anything", "about"],
      ["/sources", "front"],
      ["/sources/github-trending", "front"],
      ["/search", "front"],
      ["/about", "about"],
      ["/privacy", "about"],
      ["/terms", "about"],
      ["/subscribe/confirmed", "about"],
    ];
    expect(cases.map(([path]) => [path, siteCardOf(path)])).toEqual(cases);
  });

  test("every page the routes serve names a preview image in its language, and it answers", async () => {
    const values: Record<string, string> = {
      slug: SLUG,
      slot: "20261119T0500",
      group: "google_news",
      // A day of the busy set's imported topic (ADR 0029, item 9).
      day: "2026-11-12",
      // A report of the busy set's day.
      kind: "daily",
      period: "2026-11-19",
    };
    const { get } = site();
    // The pages taken off in 2026-12 only redirect.
    for (const route of ROUTES.filter((r) => !REMOVED.has(r.pattern.pathname))) {
      const path = route.pattern.pathname.replace(/:(\w+)/g, (_, name: string) => {
        const value = values[name];
        if (value === undefined) throw new Error(`no value for :${name}; add one here`);
        return value;
      });
      for (const lang of ["en", "zh", "ja"] as const) {
        const page = lang === "en" ? path : `/${prefixOf(lang)}${path === "/" ? "/" : path}`;
        const res = await get(page);
        expect([page, res.status]).toEqual([page, 200]);
        const [name, image] = metas(await res.text())[0] ?? [];
        expect([page, name]).toEqual([page, "og:image"]);
        const url = new URL(image ?? "");
        expect(url.origin).toBe("https://news.example");
        expect(url.pathname).toMatch(new RegExp(`/${lang}(-landscape)?\\.png$`));
        expect([page, (await get(url.pathname)).status]).toEqual([page, 200]);
      }
    }
  });

  test("the front page and an edition show their own", async () => {
    const { get } = site();
    for (const [path, image] of [
      ["/", "/og/site/front/en.png"],
      ["/ja/", "/og/site/front/ja.png"],
      ["/zh-hans/edition/20261119T0500", "/og/site/front/zh.png"],
    ] as const) {
      const html = await (await get(path)).text();
      expect([path, metas(html).slice(0, 5)]).toEqual([
        path,
        [
          ["og:image", `https://news.example${image}`],
          ["og:image:type", "image/png"],
          ["og:image:width", "1200"],
          ["og:image:height", "630"],
          ["twitter:card", "summary_large_image"],
        ],
      ]);
    }
  });
});

// #338: one site at two addresses shares one card when the canonical origin is set.
describe("the canonicalOrigin setting (issue 338)", () => {
  function twoOrigins(canonicalOrigin: string) {
    const q = createFixtureReadQueries("busy");
    const asked: ShareCardRequest[] = [];
    const cards: ShareCards = {
      card: (request) => {
        asked.push(request);
        return Promise.resolve(PNG);
      },
    };
    const meta = q.siteMeta();
    const s = createSite(
      () => ({ ...q, siteMeta: async () => ({ ...(await meta), canonicalOrigin }) }),
      { cards },
    );
    const get = (origin: string, path: string) => s.fetch(new Request(`${origin}${path}`));
    return { asked, get };
  }
  const ORIGINS = ["http://news.example", "https://bd-web.example.workers.dev"];

  test("set: both addresses ask for the same card, its QR code at the canonical URL", async () => {
    const { asked, get } = twoOrigins("https://news.example");
    for (const origin of ORIGINS) {
      expect((await get(origin, `/og/topic/${SLUG}/zh-tall.png`)).status).toBe(200);
      expect((await get(origin, "/og/site/about/en.png")).status).toBe(200);
    }
    const [topicA, siteA, topicB, siteB] = asked;
    expect(topicA?.url).toBe(`https://news.example/zh-hans/topic/${SLUG}`);
    expect(siteA?.url).toBe("https://news.example/");
    // The same request is the same stamp, so the pipeline draws once and
    // stores one file (`apps/pipeline/test/cards.test.ts`, "storage").
    expect(topicB).toEqual(topicA as ShareCardRequest);
    expect(siteB).toEqual(siteA as ShareCardRequest);
  });

  test("set: a page's og:image and og:url name the page at the canonical origin (issue 647)", async () => {
    const { get } = twoOrigins("https://news.example");
    const html = await (await get(ORIGINS[1] as string, `/topic/${SLUG}`)).text();
    expect(html).toContain(
      `<meta property="og:image" content="https://news.example/og/topic/${SLUG}/en-landscape.png"`,
    );
    expect(html).toContain(`<meta property="og:url" content="https://news.example/topic/${SLUG}"`);
  });

  test("empty: each address asks with its own origin, as before", async () => {
    const { asked, get } = twoOrigins("");
    for (const origin of ORIGINS) await get(origin, `/og/topic/${SLUG}/en-landscape.png`);
    expect(asked.map((r) => r.url)).toEqual(ORIGINS.map((o) => `${o}/topic/${SLUG}`));
  });
});
