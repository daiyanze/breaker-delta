/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import directoryStates from "./BeatDirectory.states.tsx";
import { BeatDirectory } from "./BeatDirectory.tsx";

function renderToString(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const { states } = directoryStates;
const state = (name: string) => {
  const found = states[name];
  if (found === undefined) throw new Error(`no state ${name}`);
  return found;
};

describe("the landing page's beat directory (issue 485)", () => {
  test("the big card first, then the small cards in order", () => {
    const html = renderToString(<BeatDirectory {...state("twoBeats")} />);
    const card = html.indexOf('class="BeatCard"');
    const tiles = html.indexOf('class="BeatDirectory-tiles"');
    expect(card).toBeGreaterThan(-1);
    expect(tiles).toBeGreaterThan(card);
    expect(html.indexOf("Climate and energy")).toBeLessThan(html.indexOf("Your own beat"));
  });

  test("no small cards, no row", () => {
    const html = renderToString(<BeatDirectory {...state("default")} tiles={[]} />);
    expect(html).not.toContain("BeatDirectory-tiles");
  });

  test("its states", () => {
    expect(Object.keys(states)).toEqual(["default", "noBoard", "twoBeats", "zh", "ja"]);
  });
});
