/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import pageHeroStates from "./PageHero.states.tsx";
import { PageHero } from "./PageHero.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

/** Each link of the page header: its href as the browser reads it, and whether it is current. */
const links = (html: string) =>
  [...html.matchAll(/<a\b([^>]*)>/g)].map(([, attributes = ""]) => ({
    href: /href="([^"]*)"/.exec(attributes)?.[1]?.replaceAll("&amp;", "&"),
    current: /aria-current="([^"]*)"/.exec(attributes)?.[1],
  }));

describe("the list pages' header (issue 133)", () => {
  test("the title as the page's heading, the text, then the filters", () => {
    expect(
      body(
        <PageHero
          title="What <changed>?"
          text="Newest first."
          filters={{
            label: "Filter",
            items: [{ href: "/changes", label: "Everything", current: true }],
          }}
        />,
      ),
    ).toBe(
      '<div class="PageHero"><div class="PageHero-head">' +
        '<h1 class="PageHero-title">What &lt;changed>?</h1>' +
        '<p class="PageHero-text">Newest first.</p></div>' +
        '<nav class="Filters" aria-label="Filter">' +
        '<a class="Filters-item" href="/changes" aria-current="page">Everything</a></nav></div>',
    );
  });

  test("each filter is a link to its own URL, its whole query kept as passed in", () => {
    const hrefs = [
      "/zh/echoes?q=%E8%8A%AF%E7%89%87&day=2026-11-29",
      "/zh/echoes?q=%E8%8A%AF%E7%89%87&day=2026-11-29&source=forum",
      "/zh/echoes?q=%E8%8A%AF%E7%89%87&day=2026-11-29&source=lab+blog#list",
    ];
    const html = body(
      <PageHero
        title="T"
        text="T"
        filters={{
          label: "Filter",
          items: hrefs.map((href, i) => ({ href, label: `Filter ${i}`, current: i === 1 })),
        }}
      />,
    );
    expect(links(html)).toEqual([
      { href: hrefs[0], current: undefined },
      { href: hrefs[1], current: "page" },
      { href: hrefs[2], current: undefined },
    ]);
  });

  test("without filters there is no navigation and no link", () => {
    const html = body(<PageHero title="Where we listen." text="23 of 24 reported." />);
    expect(html).not.toContain("<nav");
    expect(links(html)).toEqual([]);
  });

  test("in every state: one h1, no island or form, one current filter, every filter its own URL", () => {
    expect(Object.keys(pageHeroStates.states)).toEqual([
      "default",
      "echoes",
      "no-filters",
      "long",
      "zh",
      "ja",
      "long-zh",
      "long-ja",
    ]);
    for (const [state, props] of Object.entries(pageHeroStates.states)) {
      const html = body(<PageHero {...props} />);
      expect(html.match(/<h1\b/g)?.length).toBe(1);
      for (const tag of ["<bd-island", "<script", "<button", "<form", "<input"]) {
        expect({ state, tag, found: html.includes(tag) }).toEqual({ state, tag, found: false });
      }
      const found = links(html);
      const filters = props.filters?.items.length ?? 0;
      expect(found.length).toBe(filters);
      expect(found.filter((l) => l.current === "page").length).toBe(filters === 0 ? 0 : 1);
      expect(new Set(found.map((l) => l.href)).size).toBe(filters);
    }
  });
});
