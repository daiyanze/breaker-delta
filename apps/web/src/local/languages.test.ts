import { describe, expect, test } from "bun:test";
import { LANGUAGE_TAGS, type Language } from "@bd/contracts";
import { createFixtureReadQueries, FIXTURE_SET_NAMES } from "@bd/fixtures";
import { prefixOf } from "../core/languages.ts";
import { handle } from "../select.ts";

// #107, per-language pages, through the site a visitor reaches: each
// acceptance criterion as a check over every fixture set and language.

const ORIGIN = "https://bd.test";
const VARS = { READ_SOURCE: "fixtures" };

/** A request as a browser sends it: from a link on this site, or arriving from elsewhere. */
function visit(path: string, opts: { from?: "site" | "outside"; accept?: string } = {}) {
  const headers: Record<string, string> = {
    "sec-fetch-site": opts.from === "outside" ? "cross-site" : "same-origin",
  };
  if (opts.accept !== undefined) headers["accept-language"] = opts.accept;
  // Joined as text, not `new URL(path, ORIGIN)`: that would read `//host` as another host.
  const url = path.startsWith(ORIGIN) ? path : ORIGIN + path;
  return handle(new Request(url, { headers }), VARS);
}

interface Read {
  lang: string | null;
  alternates: { hreflang: string; href: string }[];
  menu: { href: string; lang: string; current: boolean }[];
  topics: string[];
}

/** What a page says about its languages, read with an HTML parser. */
async function read(html: string): Promise<Read> {
  const found: Read = { lang: null, alternates: [], menu: [], topics: [] };
  await new HTMLRewriter()
    .on("html", {
      element(el) {
        found.lang = el.getAttribute("lang");
      },
    })
    // The page in each language; the feed's alternate (#67) has no hreflang.
    .on('head link[rel="alternate"][hreflang]', {
      element(el) {
        found.alternates.push({
          hreflang: el.getAttribute("hreflang") ?? "",
          href: el.getAttribute("href") ?? "",
        });
      },
    })
    .on("a.LanguageMenu-link", {
      element(el) {
        found.menu.push({
          href: el.getAttribute("href") ?? "",
          lang: el.getAttribute("hreflang") ?? "",
          current: el.getAttribute("aria-current") === "true",
        });
      },
    })
    .on('main a[href^="/"]', {
      element(el) {
        found.topics.push(el.getAttribute("href") ?? "");
      },
    })
    .transform(new Response(html))
    .text();
  return found;
}

/** Every page of every set in every enabled language: its path and its set's languages. */
async function everyPage() {
  const out: { path: string; lang: string; languages: string[]; defaultLanguage: string }[] = [];
  for (const set of FIXTURE_SET_NAMES) {
    const meta = await createFixtureReadQueries(set).siteMeta();
    for (const lang of meta.languages) {
      const prefix = lang === meta.defaultLanguage ? "/" : `/${prefixOf(lang)}/`;
      // The front page, the track record page (#130) and the Echoes page (#135).
      for (const page of ["", "record", "echoes"]) {
        out.push({
          path: `${prefix}${page}?set=${set}`,
          ...meta,
          lang: LANGUAGE_TAGS[lang],
          languages: meta.languages.map((l) => LANGUAGE_TAGS[l]),
        });
      }
    }
  }
  return out;
}

describe("hreflang for every enabled language plus x-default", () => {
  test("each page's head declares the page in each enabled language, then x-default", async () => {
    for (const page of await everyPage()) {
      const res = await visit(page.path);
      expect({ page: page.path, status: res.status }).toEqual({ page: page.path, status: 200 });
      const { lang, alternates } = await read(await res.text());
      expect(lang).toBe(page.lang);
      expect(alternates.map((a) => a.hreflang)).toEqual([...page.languages, "x-default"]);
      for (const a of alternates) expect(a.href).toStartWith(`${ORIGIN}/`);
    }
  });

  test("each alternate is that page in that language; x-default is the page without a prefix", async () => {
    for (const page of await everyPage()) {
      const { alternates } = await read(await (await visit(page.path)).text());
      for (const a of alternates) {
        const res = await visit(a.href);
        expect({ href: a.href, status: res.status }).toEqual({ href: a.href, status: 200 });
        const there = await read(await res.text());
        expect(there.lang).toBe(a.hreflang === "x-default" ? page.defaultLanguage : a.hreflang);
        expect(there.alternates).toEqual(alternates);
      }
    }
  });

  test("an install with one language still declares it and x-default", async () => {
    const { alternates, menu } = await read(await (await visit("/?set=quiet")).text());
    expect(alternates).toEqual([
      { hreflang: "en", href: `${ORIGIN}/?set=quiet` },
      { hreflang: "x-default", href: `${ORIGIN}/?set=quiet` },
    ]);
    expect(menu).toEqual([]);
  });
});

describe("switching language lands on the same page in the other language", () => {
  test("each menu link opens the same page in its language, with the same menu", async () => {
    let followed = 0;
    for (const page of await everyPage()) {
      const here = await read(await (await visit(page.path)).text());
      if (page.languages.length < 2) continue;
      expect(here.menu.map((l) => l.lang)).toEqual(page.languages);
      expect(here.menu.filter((l) => l.current).map((l) => l.lang)).toEqual([page.lang]);
      for (const link of here.menu) {
        const res = await visit(link.href);
        expect({ href: link.href, status: res.status }).toEqual({ href: link.href, status: 200 });
        const there = await read(await res.text());
        expect(there.lang).toBe(link.lang);
        // The same page: the same set of alternates, and the same menu with
        // the language clicked marked current.
        expect(there.alternates).toEqual(here.alternates);
        expect(there.menu.map((l) => l.href)).toEqual(here.menu.map((l) => l.href));
        expect(there.menu.find((l) => l.current)?.href).toBe(link.href);
        followed += 1;
      }
    }
    // busy and fresh: three pages in three languages, three links each.
    expect(followed).toBe(54);
  });

  test("links on a page stay in its language", async () => {
    // Every link in the page's content: the topics and the track record (#123).
    const { topics } = await read(await (await visit("/zh-hans/")).text());
    expect(topics.length).toBeGreaterThan(0);
    // Topic pages, the changes that went flat (issue 122), the track record
    // (issue 123), the echoes and the site's own ad (issue 124), and the
    // newsstand's editions (issue 116) and the Back issues drawer's days (#117).
    const page =
      /^\/(?:edition\/\d{8}T\d{4}|\?day=\d{4}-\d{2}-\d{2}#back-issues|topic\/[a-z0-9-]+|changes\?type=went_flat|changes|record|echoes|waves|privacy|(?:\?tide=(?:24h|7d))?#tide|about#own)$/;
    expect(topics).toContain("/zh-hans/record");
    expect(topics).toContain("/zh-hans/echoes");
    for (const href of topics) expect(href.replace(/^\/zh-hans\//, "/")).toMatch(page);
    for (const href of topics) expect(href).toStartWith("/zh-hans/");
    const en = await read(await (await visit("/")).text());
    for (const href of en.topics) expect(href).toMatch(page);
  });

  test("choosing the default language from another one is not sent back by the browser's language", async () => {
    const res = await visit("/", { from: "site", accept: "ja" });
    expect(res.status).toBe(200);
    expect((await read(await res.text())).lang).toBe("en");
  });
});

describe("a visit without a language in the URL goes by the browser's language", () => {
  test("arriving at / with Japanese or Chinese first is sent to /ja/ or /zh-hans/", async () => {
    for (const [accept, to] of [
      ["ja-JP,ja;q=0.9,en;q=0.8", "/ja/"],
      ["zh-CN,zh;q=0.9", "/zh-hans/"],
      ["fr, zh-TW;q=0.5", "/zh-hans/"],
    ] as const) {
      const res = await visit("/", { from: "outside", accept });
      expect({ accept, status: res.status, to: res.headers.get("location") }).toEqual({
        accept,
        status: 302,
        to,
      });
      expect(res.headers.get("vary")).toBe("Accept-Language, Sec-Fetch-Site");
    }
  });

  test("the query goes along", async () => {
    const res = await visit("/?set=fresh", { from: "outside", accept: "ja" });
    expect(res.headers.get("location")).toBe("/ja/?set=fresh");
  });

  test("English first, no match or no header: the English page, which says it varies", async () => {
    for (const accept of ["en-US,en;q=0.9,ja;q=0.8", "fr-FR", undefined]) {
      const res = await visit(
        "/",
        accept === undefined ? { from: "outside" } : { from: "outside", accept },
      );
      expect({ accept, status: res.status }).toEqual({ accept, status: 200 });
      expect(res.headers.get("vary")).toBe("Accept-Language, Sec-Fetch-Site");
      expect((await read(await res.text())).lang).toBe("en");
    }
  });

  test("a URL with a language is never redirected by the browser's", async () => {
    const res = await visit("/zh-hans/", { from: "outside", accept: "ja" });
    expect(res.status).toBe(200);
    expect(res.headers.get("vary")).toBeNull();
    expect((await read(await res.text())).lang).toBe("zh-Hans");
  });

  test("an install with one language does not redirect", async () => {
    const res = await visit("/?set=quiet", { from: "outside", accept: "ja" });
    expect(res.status).toBe(200);
    expect(res.headers.get("vary")).toBeNull();
  });

  test("the default language's prefix, or one not enabled, goes to the page without it", async () => {
    for (const [path, to] of [
      ["/en/", "/"],
      ["/en/?set=fresh", "/?set=fresh"],
      ["/ja/?set=quiet", "/?set=quiet"],
    ] as const) {
      const res = await visit(path);
      expect({ path, status: res.status, to: res.headers.get("location") }).toEqual({
        path,
        status: 302,
        to,
      });
    }
  });

  test("the old Chinese address moves for good to zh-hans, the path and query kept (ADR 0032)", async () => {
    for (const [path, to] of [
      ["/zh", "/zh-hans/"],
      ["/zh/", "/zh-hans/"],
      ["/zh/record?set=fresh", "/zh-hans/record?set=fresh"],
      ["/zh/topic/a-b", "/zh-hans/topic/a-b"],
    ] as const) {
      const res = await visit(path, { from: "outside", accept: "ja" });
      expect({ path, status: res.status, to: res.headers.get("location") }).toEqual({
        path,
        status: 301,
        to,
      });
    }
  });

  test("a path no route has is a 404 in every language, not a redirect", async () => {
    for (const path of ["/nope", "/zh-hans/nope"]) {
      expect((await visit(path, { from: "outside", accept: "ja" })).status).toBe(404);
    }
  });
});

// Review of #278: a path after a language prefix went into `Location` as
// is, so `/en//evil.example/x` redirected to `//evil.example/x`, another
// host. Every redirect must be a path on this site.
describe("no redirect leaves the site", () => {
  const HOSTILE = [
    "//evil.example/x",
    "///evil.example/x",
    "/\\evil.example/x",
    "/\\/evil.example",
    "/%2F%2Fevil.example/x",
    "/%5C%5Cevil.example",
    "/%09/evil.example",
  ];

  /** What the site answers, and if it redirects, where the browser would go. */
  async function check(path: string, opts: Parameters<typeof visit>[1] = {}) {
    const res = await visit(path, opts);
    const location = res.headers.get("location");
    const resolved = location === null ? null : new URL(location, `${ORIGIN}/x`);
    return { path, status: res.status, location, origin: resolved?.origin ?? null };
  }

  test("after every language prefix, enabled, default or not enabled", async () => {
    const cases = [
      ...["en", "zh", "ja"].map((l) => ({ prefix: `/${prefixOf(l as Language)}`, query: "" })),
      { prefix: "/ja", query: "?set=quiet" },
      { prefix: "/zh-hans", query: "?set=quiet" },
    ];
    let redirects = 0;
    for (const { prefix, query } of cases) {
      for (const bad of HOSTILE) {
        for (const from of ["site", "outside"] as const) {
          const got = await check(`${prefix}${bad}${query}`, { from, accept: "ja" });
          if (got.location === null) continue;
          redirects += 1;
          expect(got.location).toMatch(/^\/(?![/\\])/);
          expect(got).toEqual({ ...got, origin: ORIGIN });
        }
      }
    }
    // `/en` (the default) and `/ja`, `/zh-hans` on quiet (not enabled) always redirect.
    expect(redirects).toBeGreaterThanOrEqual(HOSTILE.length * 2 * 3);
  });

  test("the reported cases go to a path on this site", async () => {
    expect(await check("/en//evil.example/x")).toMatchObject({
      status: 302,
      location: "/evil.example/x",
      origin: ORIGIN,
    });
    expect(await check("/ja//evil.example?set=quiet")).toMatchObject({
      status: 302,
      location: "/evil.example?set=quiet",
      origin: ORIGIN,
    });
  });

  test("a path that starts with // and has no prefix is a 404, not a page or a redirect", async () => {
    for (const bad of HOSTILE) {
      for (const from of ["site", "outside"] as const) {
        const got = await check(bad, { from, accept: "ja" });
        expect({ bad, from, status: got.status }).toEqual({ bad, from, status: 404 });
      }
    }
  });
});
