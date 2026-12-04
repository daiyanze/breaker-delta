/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import boxStates from "../SearchBox/SearchBox.states.tsx";
import { SearchBox } from "../SearchBox/SearchBox.tsx";
import noneStates from "../SearchNone/SearchNone.states.tsx";
import { SearchNone } from "../SearchNone/SearchNone.tsx";
import { markedParts } from "./marked.tsx";
import resultStates from "./SearchResults.states.tsx";
import { SearchResults } from "./SearchResults.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const state = <P,>(declared: { states: Record<string, P> }, name: string): P => {
  const s = declared.states[name];
  if (s === undefined) throw new Error(`no state ${name}`);
  return s;
};

describe("marked text, issue 142", () => {
  test("cuts the text into runs at the ranges, in order", () => {
    expect(
      markedParts("Chipmaker and chipmaker", [
        { start: 14, end: 23 },
        { start: 0, end: 9 },
      ]),
    ).toEqual([
      { text: "Chipmaker", marked: true },
      { text: " and ", marked: false },
      { text: "chipmaker", marked: true },
    ]);
  });

  test("merges ranges that overlap or touch", () => {
    expect(
      markedParts("abcdef", [
        { start: 1, end: 3 },
        { start: 2, end: 4 },
        { start: 4, end: 5 },
      ]),
    ).toEqual([
      { text: "a", marked: false },
      { text: "bcde", marked: true },
      { text: "f", marked: false },
    ]);
  });

  test("leaves out a range that does not fit the text, so no word is cut wrongly", () => {
    const parts = markedParts("short", [
      { start: 2, end: 9 },
      { start: -1, end: 2 },
      { start: 3, end: 3 },
      { start: 1.5, end: 3 },
    ]);
    expect(parts).toEqual([{ text: "short", marked: false }]);
  });

  test("counts in UTF-16 code units, as the read contract does", () => {
    // "🌊" is two code units: the word after it starts at 3.
    expect(markedParts("🌊 wave", [{ start: 3, end: 7 }])).toEqual([
      { text: "🌊 ", marked: false },
      { text: "wave", marked: true },
    ]);
  });

  test("a title is escaped, marks and all", () => {
    const html = body(
      <SearchResults
        sections={[
          {
            id: "echoes",
            name: "Echoes",
            note: "n",
            empty: "e",
            rows: [
              {
                kind: "echo",
                href: "https://x.example/?a=1&b=2",
                source: { name: "<b>Src</b>", kind: "forum" },
                title: {
                  text: "<script>x</script> & chip",
                  lang: "en",
                  marks: [{ start: 21, end: 25 }],
                },
                meta: "m",
              },
            ],
          },
        ]}
      />,
    );
    expect(html).toContain("&lt;b>Src&lt;/b>");
    expect(html).toContain(
      '&lt;script>x&lt;/script> &amp; <mark class="SearchResults-mark">chip</mark>',
    );
    expect(html).toContain('href="https://x.example/?a=1&amp;b=2"');
    expect(html).not.toContain("<script>x");
  });
});

describe("search results, issue 142", () => {
  const html = body(<SearchResults {...state(resultStates, "default")} />);

  test("three bands in order, each a list of links", () => {
    const names = [...html.matchAll(/<h2 id="band-(\w+)" class="Band-name">([^<]+)</g)].map((m) => [
      m[1],
      m[2],
    ]);
    expect(names).toEqual([
      ["waves", "Waves"],
      ["echoes", "Echoes"],
      ["sources", "Sources"],
    ]);
    expect(html.match(/<a class="SearchResults-row"/g)).toHaveLength(7);
  });

  test("an up wave shows its height, red when formed today; a flat one the tag in its place", () => {
    expect(html).toContain('<data class="SearchResults-number" value="196">196</data>');
    expect(html).toContain(
      '<data class="SearchResults-number SearchResults-new" value="88">88</data>',
    );
    expect(html).toContain(
      '<span class="SearchResults-title SearchResults-flat" data-kind="wave" lang="en"><mark class="SearchResults-mark">Chipmaker</mark> delays its Arizona plant by a year</span>',
    );
    expect(html).toContain('<span class="SearchResults-tag">Went flat</span>');
  });

  test("a source's name and description take their marks; a name has no language", () => {
    const long = body(<SearchResults {...state(resultStates, "long")} />);
    expect(long).toMatch(
      /<span class="SourceTile-name">[^<]+ <mark class="SearchResults-mark">chipmaker<\/mark> watch<\/span>/,
    );
    expect(long).toContain('data-kind="source" lang="en">');
  });

  test("the link to more of a section is a button; a section with no row says so", () => {
    expect(html).toContain(
      '<p class="SearchResults-more"><a class="Button" href="/search?q=chipmaker&amp;in=echoes">Show 28 more echoes</a></p>',
    );
    const empty = body(<SearchResults {...state(resultStates, "empty")} />);
    expect(empty).toContain('<p class="SearchResults-empty">No source mentions it.</p>');
    expect(empty).not.toContain("SearchResults-list");
  });

  test("an echo with no web address is a row, not a link", () => {
    const one = body(
      <SearchResults
        sections={[
          {
            id: "echoes",
            name: "Echoes",
            note: "n",
            empty: "e",
            rows: [
              {
                kind: "echo",
                source: { name: "S", kind: "press" },
                title: { text: "t", lang: "und", marks: [] },
                meta: "m",
              },
            ],
          },
        ]}
      />,
    );
    expect(one).toContain('<div class="SearchResults-row" data-kind="echo">');
    expect(one).not.toContain("<a ");
    expect(one).toContain('<span class="SearchResults-title" data-kind="echo">t</span>');
  });
});

describe("the search box, issue 142", () => {
  test("a GET form to the page itself, the label its h1, the sentence a status", () => {
    const html = body(<SearchBox {...state(boxStates, "default")} />);
    expect(html).toMatch(
      /^<div class="SearchBox"><search class="SearchBox-search"><form class="SearchBox-form" action="\/search" method="get"><h1 class="SearchBox-label"><label for="(search-q-[\w-]+)">Search headlines, summaries and source names<\/label><\/h1><input id="\1" class="SearchBox-field" type="search" name="q" value="chipmaker" autocomplete="off"\/><button type="submit" class="Button" data-variant="solid">Search<\/button><\/form><\/search>/,
    );
    expect(html).toContain(
      '<p class="SearchBox-summary" role="status">3 waves, 31 echoes and 1 source',
    );
    expect(html).toContain(
      '<a class="Filters-item" href="/search?q=chipmaker" aria-current="page">Everything</a>',
    );
  });

  test("before a search and with nothing found: the box alone", () => {
    for (const name of ["blank", "none"]) {
      const html = body(<SearchBox {...state(boxStates, name)} />);
      expect(html).not.toContain("SearchBox-summary");
      expect(html).not.toContain("Filters");
    }
  });
});

describe("nothing found, issue 142", () => {
  test("the telescope, the sentence, one button and one link", () => {
    const html = body(<SearchNone {...state(noneStates, "default")} />);
    expect(html).toContain('<svg class="SearchNone-art" viewBox="0 0 240 150" aria-hidden="true">');
    expect(html).toContain(
      '<h2 id="search-none" class="SearchNone-title">Nothing on the horizon for “quantum toaster”.</h2>',
    );
    expect(html.match(/class="Button"/g)).toHaveLength(1);
    expect(html).toContain(
      '<a class="Button" href="/">See the 16 waves up now</a><a class="SearchNone-link" href="/echoes">Browse today’s 214 echoes</a>',
    );
  });
});
