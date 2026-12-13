import { describe, expect, test } from "bun:test";
import type { Language, ReadQueries } from "@bd/contracts";
import { LANGUAGE_TAGS } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { retryHref } from "../core/pages/failed.tsx";
import { createSite } from "../core/site.ts";

// #138: what a reader sees when something fails. A page's own read that
// fails gives the page that did not load (masthead, one paragraph, a retry);
// a section's own read that fails replaces that section only; an address the
// site does not have is the not-found page with status 404. The site core
// cannot import fixtures (check-deps), so it is checked here.

/** The busy set with the named reads rejecting, as a broken database would. */
function failing(...names: (keyof ReadQueries)[]): ReadQueries {
  return failingIn("busy", ...names);
}

function failingIn(
  set: Parameters<typeof createFixtureReadQueries>[0],
  ...names: (keyof ReadQueries)[]
): ReadQueries {
  const q = createFixtureReadQueries(set);
  const out = { ...q } as Record<string, unknown>;
  for (const name of names) out[name] = () => Promise.reject(new Error(`read failed: ${name}`));
  return out as unknown as ReadQueries;
}

async function get(q: ReadQueries | null, path: string): Promise<Response> {
  return createSite(() => q).fetch(new Request(`http://x${path}`));
}

const main = (html: string) =>
  html.slice(
    html.indexOf('<main class="page" id="main" tabindex="-1">'),
    html.indexOf("</main>") + 7,
  );

const quiet = async <T>(run: () => Promise<T>): Promise<T> => {
  const error = console.error;
  console.error = () => {};
  try {
    return await run();
  } finally {
    console.error = error;
  }
};

describe("an address the site does not have (issue 138)", () => {
  const LANGS: readonly [Language, string][] = [
    ["en", ""],
    ["zh", "/zh-hans"],
    ["ja", "/ja"],
  ];
  for (const [lang, prefix] of LANGS) {
    test(`${lang}: 404 with the lifebuoy and two ways out in the path's language`, async () => {
      const res = await get(createFixtureReadQueries("busy"), `${prefix}/no-such-page`);
      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toStartWith("text/html");
      const html = await res.text();
      expect(html).toContain(`<html lang="${LANGUAGE_TAGS[lang]}"`);
      const m = main(html);
      expect(m).toContain('class="NotFound"');
      expect(m).toContain(`href="${prefix}/"`);
      expect(m).toContain(`href="${prefix}/search"`);
      expect(m.match(/role="img"/g)?.length).toBe(1);
    });
  }

  test("a topic, source or edition that does not exist is the same page", async () => {
    for (const path of [
      "/topic/no-such-topic",
      "/sources/no-such-group",
      "/edition/1999-01-01T00",
    ]) {
      const res = await get(createFixtureReadQueries("busy"), path);
      expect(res.status).toBe(404);
      expect(main(await res.text())).toContain('class="NotFound"');
    }
  });

  test("with no query layer too, in English", async () => {
    const res = await get(null, "/no-such-page");
    expect(res.status).toBe(404);
    expect(main(await res.text())).toContain('class="NotFound"');
  });

  test("when the latest edition cannot be read either, it still answers, without the strip", async () => {
    const res = await quiet(() => get(failing("edition"), "/no-such-page"));
    expect(res.status).toBe(404);
    const html = await res.text();
    expect(html).not.toContain("DateStrip-when");
    expect(main(html)).toContain('class="NotFound"');
  });
});

describe("a page whose own read fails (issue 138)", () => {
  const CASES: readonly [string, keyof ReadQueries][] = [
    ["/", "edition"],
    ["/topic/chipmaker-board-founder-ceo", "topic"],
    ["/sources", "sources"],
    ["/ja/", "edition"],
  ];
  for (const [path, read] of CASES) {
    test(`${path} with ${read} failing: 503, the masthead, one paragraph and a retry to the same address`, async () => {
      const res = await quiet(() => get(failing(read), `${path}?day=x`));
      expect(res.status).toBe(503);
      expect(res.headers.get("cache-control")).toBe("no-store");
      const html = await res.text();
      expect(html).toContain('<header class="page">');
      const m = main(html);
      expect(m.match(/<p[ >]/g)?.length).toBe(1);
      expect(m.match(/<a /g)?.length).toBe(1);
      expect(m).toContain(`href="${path}?day=x"`);
      expect(m).not.toContain("Band");
    });
  }

  test("the words are board 20's", async () => {
    const m = main(await (await quiet(() => get(failing("edition"), "/"))).text());
    expect(m).toContain("This page did not load.");
    expect(m).toContain(
      "Check your connection. If you run your own instance, check that it is still running.",
    );
    expect(m).toContain(">Try again</a>");
  });

  test("the retry stays on this site when the path starts with two slashes", async () => {
    expect(retryHref(new URL("http://x//evil.example/x?y=1"))).toBe("/evil.example/x?y=1");
    // Such a path names no language, route or file, so since #327 it is the
    // not-found page before any read (no database is opened for it).
    const res = await quiet(() => get(failing("siteMeta"), "//evil.example/x?y=1"));
    expect(res.status).toBe(404);
    expect(main(await res.text())).not.toContain('href="//');
  });

  test("when the site's settings cannot be read, the same page in English", async () => {
    const res = await quiet(() => get(failing("siteMeta"), "/zh-hans/"));
    expect(res.status).toBe(503);
    const html = await res.text();
    expect(html).toContain('<html lang="en"');
    expect(main(html)).toContain("This page did not load.");
  });
});

describe("a section whose own read fails (issue 138)", () => {
  const CASES: readonly [keyof ReadQueries, string, string][] = [
    ["editionList", "The earlier editions did not load.", 'class="Newsstand"'],
    ["echoes", "The echoes did not load.", 'class="Classifieds'],
  ];
  for (const [read, title, gone] of CASES) {
    test(`${read} failing: only that section is replaced, the page answers 200`, async () => {
      const good = main(await (await get(createFixtureReadQueries("busy"), "/")).text());
      const res = await quiet(() => get(failing(read), "/"));
      expect(res.status).toBe(200);
      const bad = main(await res.text());
      expect(good).toContain(gone);
      expect(bad).not.toContain(gone);
      expect(bad).toContain(title);
      // Everything else stays: the headlines, the tide table, the fading notices.
      for (const kept of ['class="Headline', 'class="TideTable', 'class="FadingNotices']) {
        expect(good).toContain(kept);
        expect(bad).toContain(kept);
      }
    });
  }
});

describe("the verdicts band's own read fails (issue 138)", () => {
  test("with no recent verdicts and the track record failing, only that band is replaced", async () => {
    const res = await quiet(() => get(failingIn("quiet", "trackRecord"), "/"));
    expect(res.status).toBe(200);
    const bad = main(await res.text());
    expect(bad).toContain("The track record did not load.");
    expect(bad).toContain('class="Headline');
  });
});

describe("the not-found page's search link (issue 138)", () => {
  test("names the site from its settings", async () => {
    const q = createFixtureReadQueries("busy");
    const meta = await q.siteMeta();
    const renamed = { ...q, siteMeta: async () => ({ ...meta, siteName: "Harbour Watch" }) };
    // A route's bare 404: an unknown root path is answered before settings are read (#327).
    const m = main(await (await get(renamed, "/topic/no-such-topic")).text());
    expect(m).toContain("Search Harbour Watch");
  });
});
