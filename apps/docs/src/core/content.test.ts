import { describe, expect, test } from "bun:test";
import { PAGES } from "./content.gen.ts";
import { type DocPage, findPage, neighbours, pageGroups, pageLabel } from "./content.ts";

const page = (lang: DocPage["lang"], path: string, extra: Partial<DocPage> = {}): DocPage => ({
  lang,
  path,
  title: `${lang}${path}`,
  summary: "s",
  updated: "2026-12-11",
  group: "reading",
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

  test("the list: by group, then by order, translated where it is", () => {
    const list = [
      page("en", "/run", { group: "self-hosting", order: 1 }),
      page("en", "/", { group: "start", order: 0 }),
      page("en", "/read", { title: "Reading.", group: "reading", order: 10 }),
      page("en", "/front", { title: "Front.", group: "reading", order: 5 }),
      // A translation cannot move a page to another group.
      page("zh", "/read", { title: "阅读。", group: "operating", order: 10 }),
    ];
    expect(pageGroups("zh", list).map((g) => [g.group, g.pages.map((p) => pageLabel(p))])).toEqual([
      ["start", ["en/"]],
      ["reading", ["Front", "阅读"]],
      ["self-hosting", ["en/run"]],
    ]);
  });

  test("a page's neighbours in the list, none past either end", () => {
    const list = [
      page("en", "/", { group: "start" }),
      page("en", "/a", { group: "reading", order: 1 }),
      page("en", "/b", { group: "reading", order: 2 }),
    ];
    expect(neighbours("en", "/a", list)).toEqual({
      prev: list[0] as DocPage,
      next: list[2] as DocPage,
    });
    expect(neighbours("en", "/", list)).toEqual({ next: list[1] as DocPage });
    expect(neighbours("en", "/b", list)).toEqual({ prev: list[1] as DocPage });
    expect(neighbours("en", "/missing", list)).toEqual({});
  });

  test("a page's name in the list: its nav, else its title without the full stop", () => {
    expect(pageLabel(page("en", "/", { title: "Deploying." }))).toBe("Deploying");
    expect(pageLabel(page("zh", "/", { title: "部署。" }))).toBe("部署");
    expect(pageLabel(page("en", "/", { title: "Docs.", nav: "Introduction" }))).toBe(
      "Introduction",
    );
  });
});

test("the generated pages have an English first page and English for every page", () => {
  for (const p of PAGES) {
    const english = PAGES.find((e) => e.lang === "en" && e.path === p.path);
    expect({ path: p.path, lang: p.lang, group: p.group }).toEqual({
      path: p.path,
      lang: p.lang,
      group: english?.group ?? p.group,
    });
  }
  const english = new Set(PAGES.filter((p) => p.lang === "en").map((p) => p.path));
  expect(english.has("/")).toBe(true);
  for (const p of PAGES) expect(english.has(p.path)).toBe(true);
});
