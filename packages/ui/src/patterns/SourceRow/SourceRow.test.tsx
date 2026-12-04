/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import { SourceList, shares } from "../SourceList/SourceList.tsx";
import { barShare, SourceRow, type SourceRowProps } from "./SourceRow.tsx";

// SourceRow and SourceList (issue 136): the markup and the bars' lengths;
// the styles are in `styles/sources.test.ts`.

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const ROW: SourceRowProps = {
  href: "/sources/google_news",
  name: "Google News",
  description: { text: "Topic feeds", lang: "en" },
  tile: { fill: "outline", kind: "search", label: "Source that picked it up later" },
  count: "276 echoes",
  share: 44.4,
  status: { text: "Failing since 11:00", problem: true },
};

describe("a source row", () => {
  test("the name links to the group's page; the line under it keeps its language", () => {
    const html = body(<SourceRow {...ROW} />);
    expect(html).toContain('<a class="SourceRow-link" href="/sources/google_news">');
    expect(html).toContain('<span class="SourceTile-name">Google News</span>');
    expect(html).toContain('<span class="SourceRow-description" lang="en">Topic feeds</span>');
  });

  test("the number is beside its bar, which is hidden from screen readers", () => {
    const html = body(<SourceRow {...ROW} />);
    const count = /<div class="SourceRow-count">([\s\S]*?)<\/div>/.exec(html)?.[1] ?? "";
    expect(count).toContain('aria-hidden="true"');
    expect(count).toContain('<rect class="SourceRow-value" width="44" height="1">');
    expect(count).toEndWith('<span class="SourceRow-number">276 echoes</span>');
  });

  test("a problem is marked for red; any other status is not", () => {
    expect(body(<SourceRow {...ROW} />)).toContain(
      '<p class="SourceRow-status" data-problem>Failing since 11:00</p>',
    );
    expect(body(<SourceRow {...ROW} status={{ text: "Paused", problem: false }} />)).toContain(
      '<p class="SourceRow-status">Paused</p>',
    );
  });

  test("a bar's length is a whole percent from 0 to 100", () => {
    expect([barShare(-3), barShare(0), barShare(44.5), barShare(100), barShare(140)]).toEqual([
      0, 0, 45, 100, 100,
    ]);
  });
});

describe("a group of rows", () => {
  test("each bar is against the most echoes in its own list", () => {
    expect(shares([{ echoes: 50 }, { echoes: 100 }, { echoes: 0 }])).toEqual([50, 100, 0]);
    expect(shares([{ echoes: 0 }, { echoes: 0 }])).toEqual([0, 0]);
    expect(shares([])).toEqual([]);
  });

  test("one list item per row, in order, each bar from its share", () => {
    const { share: _, ...row } = ROW;
    const html = body(
      <SourceList
        id="spread"
        name="Where they spread"
        note="Relaying sources."
        rows={[
          { ...row, href: "/sources/a", echoes: 30 },
          { ...row, href: "/sources/b", echoes: 120 },
        ]}
      />,
    );
    expect(html.match(/<li class="SourceList-item">/g)).toHaveLength(2);
    const widths = [...html.matchAll(/class="SourceRow-value" width="(\d+)"/g)].map((m) => m[1]);
    expect(widths).toEqual(["25", "100"]);
    expect(html.indexOf("/sources/a")).toBeLessThan(html.indexOf("/sources/b"));
  });
});
