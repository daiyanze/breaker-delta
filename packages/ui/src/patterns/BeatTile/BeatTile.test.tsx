/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import tileStates from "./BeatTile.states.tsx";
import { BeatTile } from "./BeatTile.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const link = { href: "https://x.example.org/?a=1&b=2", label: "Open the beat" };

describe("the landing page's small beat card (issue 485)", () => {
  test("a live beat: the mark, the name as h3, the line and the link", () => {
    const html = body(<BeatTile name="Climate" line="Grids." live="Live" link={link} />);
    expect(html).toContain(
      '<span class="BeatTile-live">Live</span><h3 class="BeatTile-name">Climate</h3>',
    );
    expect(html).toContain('href="https://x.example.org/?a=1&amp;b=2"');
    expect(html).not.toContain("data-own");
  });

  test("the own card: dashed (data-own), no mark", () => {
    const html = body(
      <BeatTile name="Your own beat" line="Open source." live="Live" link={link} own />,
    );
    expect(html).toContain('<div class="BeatTile" data-own>');
    expect(html).not.toContain("BeatTile-live");
  });

  test("its states", () => {
    expect(Object.keys(tileStates.states)).toEqual(["beat", "own", "long", "zh", "ja"]);
  });
});
