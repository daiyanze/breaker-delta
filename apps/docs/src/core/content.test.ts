import { describe, expect, test } from "bun:test";
import { PAGES } from "./content.gen.ts";
import { type DocPage, findPage, navPages } from "./content.ts";

const page = (lang: DocPage["lang"], path: string, extra: Partial<DocPage> = {}): DocPage => ({
  lang,
  path,
  title: `${lang}${path}`,
  summary: "s",
  updated: "2026-12-11",
  order: 0,
  sections: [],
  ...extra,
});

describe("finding a page", () => {
  const pages = [page("en", "/"), page("en", "/a"), page("ja", "/a")];

  test("its own language when translated, else English marked untranslated", () => {
    expect(findPage("ja", "/a", pages)).toEqual({ page: pages[2] as DocPage, translated: true });
    expect(findPage("zh", "/a", pages)).toEqual({ page: pages[1] as DocPage, translated: false });
    expect(findPage("en", "/a", pages)?.translated).toBe(true);
    expect(findPage("en", "/b", pages)).toBeNull();
  });

  test("the masthead lists pages with a nav label, in order, translated where they are", () => {
    const list = [
      page("en", "/", { order: 0 }),
      page("en", "/run", { nav: "Running", order: 20 }),
      page("en", "/read", { nav: "Reading", order: 10 }),
      page("zh", "/read", { nav: "阅读", order: 10 }),
    ];
    expect(navPages("zh", list).map((p) => p.nav)).toEqual(["阅读", "Running"]);
    expect(navPages("en", list).map((p) => p.nav)).toEqual(["Reading", "Running"]);
  });
});

test("the generated pages have an English first page and English for every page", () => {
  const english = new Set(PAGES.filter((p) => p.lang === "en").map((p) => p.path));
  expect(english.has("/")).toBe(true);
  for (const p of PAGES) expect(english.has(p.path)).toBe(true);
});
