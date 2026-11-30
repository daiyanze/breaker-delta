/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import heroStates from "./RecordHero.states.tsx";
import { RecordHero } from "./RecordHero.tsx";

// The styles: `packages/ui/src/styles/record.test.ts`.

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

describe("the track record's header", () => {
  test("with a score: the heading, the note, the score, what it is of, the detail", () => {
    expect(
      body(
        <RecordHero
          title="T?"
          note="N"
          none="None."
          score={{ value: "71%", label: "of 28" }}
          detail="D"
        />,
      ),
    ).toBe(
      '<div class="RecordHero"><div class="RecordHero-lead"><h1 class="RecordHero-title">T?</h1>' +
        '<p class="RecordHero-note">N</p></div><div class="RecordHero-side">' +
        '<p class="RecordHero-score"><span class="RecordHero-value">71%</span> ' +
        '<span class="RecordHero-label">of 28</span></p><p class="RecordHero-detail">D</p></div></div>',
    );
  });

  test("without one: the sentence in its place, and no score", () => {
    const html = body(<RecordHero title="T?" note="N" none="None." detail="D" />);
    expect(html).toContain(
      '<p class="RecordHero-none">None.</p><p class="RecordHero-detail">D</p>',
    );
    expect(html).not.toContain("RecordHero-score");
    expect(html).not.toContain("%");
  });

  test("its text is text", () => {
    const html = body(<RecordHero title="<b>" note="&" none="<i>" detail="<u>" />);
    expect(html).toContain("&lt;b></h1>");
    expect(html).toContain("&lt;i></p>");
    expect(html).toContain("&lt;u></p>");
  });

  test("its states: default, none, long, zh, ja", () => {
    expect(Object.keys(heroStates.states)).toEqual(["default", "none", "long", "zh", "ja"]);
  });
});
