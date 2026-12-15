import { describe, expect, test } from "bun:test";
import { LANGUAGE_TAGS } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { siteCardPath } from "../core/card-path.ts";
import { prefixOf } from "../core/languages.ts";
// head.tsx before routes.ts: importing routes.ts first meets a cycle through files.ts.
import { siteCardOf } from "../core/pages/head.tsx";
import { ROUTES } from "../core/routes.ts";
import { createSite } from "../core/site.ts";
import { translator } from "../core/strings/index.ts";

// #71: what every page type tells search engines and link previews: its
// title, description, share tags and schema.org structured data.

const ORIGIN = "https://news.example";
const SLUG = "chipmaker-board-founder-ceo";
const VALUES: Record<string, string> = {
  slug: SLUG,
  slot: "20261119T0500",
  group: "google_news",
  // A day of the busy set's imported topic (ADR 0029, item 9).
  day: "2026-11-12",
};
const LANGS = ["en", "zh", "ja"] as const;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

const withCards = createSite(() => createFixtureReadQueries("busy"), {
  cards: { card: async () => PNG },
});
const bare = createSite(() => createFixtureReadQueries("busy"));

async function page(path: string, site = withCards) {
  const res = await site.fetch(new Request(ORIGIN + path));
  expect([path, res.status]).toEqual([path, 200]);
  const html = await res.text();
  return { html, head: html.slice(0, html.indexOf("</head>")) };
}

const decode = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

/** The content of the `<meta>` named `key` (by `name` or `property`), each one. */
const metas = (head: string, key: string) =>
  [...head.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)"\/?>/g)]
    .filter((m) => m[1] === key)
    .map((m) => decode(m[2] ?? ""));

const title = (head: string) => decode(/<title>([^<]*)<\/title>/.exec(head)?.[1] ?? "");

type Node = { "@type": string; [key: string]: unknown };

/** The page's JSON-LD graph. */
function graph(head: string): Node[] {
  const scripts = [...head.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)];
  expect(scripts).toHaveLength(1);
  const data = JSON.parse(scripts[0]?.[1] ?? "");
  expect(data["@context"]).toBe("https://schema.org");
  return data["@graph"];
}

/** One path per route, in `lang`. */
function paths(lang: (typeof LANGS)[number]): [string, string][] {
  return ROUTES.map((route) => {
    const path = route.pattern.pathname.replace(/:(\w+)/g, (_, name: string) => {
      const value = VALUES[name];
      if (value === undefined) throw new Error(`no value for :${name}; add one here`);
      return value;
    });
    const at = lang === "en" ? path : `/${prefixOf(lang)}${path === "/" ? "/" : path}`;
    return [route.pattern.pathname, at];
  });
}

describe("every page type, in every language", () => {
  for (const lang of LANGS) {
    test(`${lang}: its own title and description, the share tags and a WebPage`, async () => {
      const titles = new Set<string>();
      const descriptions = new Set<string>();
      for (const [route, path] of paths(lang)) {
        const { head } = await page(path);
        const own = title(head);
        const [description] = metas(head, "description");
        expect([route, own.length > 0, (description ?? "").length > 0]).toEqual([
          route,
          true,
          true,
        ]);
        titles.add(own);
        descriptions.add(description ?? "");
        expect([route, metas(head, "og:title")]).toEqual([route, [own]]);
        expect([route, metas(head, "og:description")]).toEqual([route, [description ?? ""]]);
        expect([route, metas(head, "og:url")]).toEqual([route, [ORIGIN + path]]);
        expect([route, metas(head, "og:site_name")]).toEqual([route, ["Breaker Delta"]]);
        expect([route, metas(head, "og:type")]).toEqual([
          route,
          [route === "/topic/:slug" ? "article" : "website"],
        ]);
        expect([route, metas(head, "twitter:card")]).toEqual([route, ["summary_large_image"]]);
        const [site, node] = graph(head);
        expect([route, site?.["@type"], site?.name]).toEqual([route, "WebSite", "Breaker Delta"]);
        expect([route, node?.url, node?.name, node?.description, node?.inLanguage]).toEqual([
          route,
          ORIGIN + path,
          own,
          description,
          LANGUAGE_TAGS[lang],
        ]);
        const image = metas(head, "og:image")[0];
        expect(node?.image).toBe(image);
        if (route !== "/topic/:slug") {
          const at = path.replace(/^\/(zh-hans|ja)(?=\/)/, "").split("?")[0] ?? "";
          expect([route, image]).toEqual([route, ORIGIN + siteCardPath(siteCardOf(at), lang)]);
        }
      }
      // Each page type is its own page to a search engine.
      expect(titles.size).toBe(ROUTES.length);
      expect(descriptions.size).toBe(ROUTES.length);
    });
  }

  test("the description is in the page's language", async () => {
    for (const lang of LANGS) {
      const { head } = await page(lang === "en" ? "/" : `/${prefixOf(lang)}/`);
      expect(metas(head, "description")).toEqual([translator(lang)("meta.front")]);
    }
  });
});

describe("each page type's structured data", () => {
  test("the front page is the site, with its search", async () => {
    const { head } = await page("/zh-hans/");
    const [site, node] = graph(head);
    expect(site).toMatchObject({
      "@type": "WebSite",
      url: `${ORIGIN}/zh-hans/`,
      inLanguage: ["en", "zh-Hans", "ja"],
      potentialAction: { "@type": "SearchAction", target: `${ORIGIN}/zh-hans/search?q={query}` },
    });
    expect(node?.["@type"]).toBe("WebPage");
    // Other pages name the site but not its search.
    const [other] = graph((await page("/record")).head);
    expect(other?.potentialAction).toBeUndefined();
  });

  test("a topic is a news article with its headline, date and card", async () => {
    for (const lang of LANGS) {
      const { head } = await page(
        lang === "en" ? `/topic/${SLUG}` : `/${prefixOf(lang)}/topic/${SLUG}`,
      );
      const [, node] = graph(head);
      const headline = title(head).replace(/ · Breaker Delta$/, "");
      expect(node).toMatchObject({
        "@type": "NewsArticle",
        headline,
        author: { "@id": `${ORIGIN}/#organization` },
        publisher: { "@id": `${ORIGIN}/#organization` },
        image: `${ORIGIN}/og/topic/${SLUG}/${lang}-landscape.png`,
      });
      expect(Number.isNaN(Date.parse(String(node?.datePublished)))).toBe(false);
      // Changed in substance no earlier than it formed (issue 647).
      expect(Date.parse(String(node?.dateModified))).toBeGreaterThanOrEqual(
        Date.parse(String(node?.datePublished)),
      );
      // The reports it rests on, by URL (issue 647).
      const based = node?.isBasedOn as unknown as string[];
      expect(based.length).toBeGreaterThan(0);
      for (const url of based) expect(url).toStartWith("http");
      expect(metas(head, "description")[0]).toStartWith(headline);
    }
  });

  test("lists are collection pages, and search a results page", async () => {
    for (const [path, type] of [
      ["/edition/20261119T0500", "CollectionPage"],
      ["/changes", "CollectionPage"],
      ["/echoes", "CollectionPage"],
      ["/sources", "CollectionPage"],
      ["/sources/google_news", "CollectionPage"],
      ["/search?q=chip", "SearchResultsPage"],
      ["/record", "Dataset"],
    ] as const) {
      const [, node] = graph((await page(path)).head);
      expect([path, node?.["@type"]]).toEqual([path, type]);
    }
  });

  test("every page names the site's publisher, one Organization with its repository (issue 647)", async () => {
    for (const path of ["/", "/zh-hans/about", `/ja/topic/${SLUG}`, "/record"]) {
      const nodes = graph((await page(path)).head);
      const [site] = nodes;
      expect([path, site?.publisher]).toEqual([path, { "@id": `${ORIGIN}/#organization` }]);
      const org = nodes.find((n) => n["@type"] === "Organization");
      expect([path, org]).toEqual([
        path,
        {
          "@type": "Organization",
          "@id": `${ORIGIN}/#organization`,
          name: "Breaker Delta",
          url: path.startsWith("/zh-hans/")
            ? `${ORIGIN}/zh-hans/`
            : path.startsWith("/ja/")
              ? `${ORIGIN}/ja/`
              : `${ORIGIN}/`,
          logo: `${ORIGIN}/icons/icon-512.png`,
          sameAs: ["https://github.com/daiyanze/breaker-delta"],
        },
      ]);
    }
  });

  test("the track record is a dataset, downloadable at the read API (issue 647)", async () => {
    const [, node] = graph((await page("/record")).head);
    expect(node).toMatchObject({
      "@type": "Dataset",
      creator: { "@id": `${ORIGIN}/#organization` },
      license: "https://www.apache.org/licenses/LICENSE-2.0",
      distribution: [
        {
          "@type": "DataDownload",
          encodingFormat: "application/json",
          contentUrl: `${ORIGIN}/api/v1/record`,
        },
      ],
    });
  });

  test("a source page's title and description name its group", async () => {
    const { head } = await page("/sources/google_news");
    const name = title(head).split(" · ")[0] ?? "";
    expect(name.length).toBeGreaterThan(0);
    expect(metas(head, "description")[0]).toContain(name);
  });

  test("the URL of a search page leaves out the query", async () => {
    const { head } = await page("/search?q=chip");
    expect(metas(head, "og:url")).toEqual([`${ORIGIN}/search`]);
  });

  test("without cards there is no image, and the Twitter card is the small one", async () => {
    const { head } = await page(`/topic/${SLUG}`, bare);
    expect(metas(head, "og:image")).toEqual([]);
    expect(metas(head, "twitter:card")).toEqual(["summary"]);
    expect(graph(head)[1]?.image).toBeUndefined();
  });
});
