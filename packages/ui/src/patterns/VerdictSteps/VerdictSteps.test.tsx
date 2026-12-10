/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import stepsStates from "./VerdictSteps.states.tsx";
import { VerdictSteps } from "./VerdictSteps.tsx";

// The styles and the bob: `packages/ui/src/styles/record.test.ts`.

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

describe("how a verdict is made", () => {
  test("a band with the drawing in its rail, then the steps in order", () => {
    const html = body(<VerdictSteps name="How" art="A stamp" steps={["One.", "<b>two"]} />);
    expect(html).toStartWith(
      '<section class="Band" aria-labelledby="band-steps"><div class="Band-rail" data-art>' +
        '<div class="Band-heading"><h2 id="band-steps" class="Band-name">How</h2></div>' +
        '<svg class="VerdictSteps-art" viewBox="0 0 200 130" role="img" aria-label="A stamp">',
    );
    expect(html).toContain(
      '<ol class="VerdictSteps"><li class="VerdictSteps-step"><span class="VerdictSteps-number" aria-hidden="true">1</span><span class="VerdictSteps-text">One.</span></li>' +
        '<li class="VerdictSteps-step"><span class="VerdictSteps-number" aria-hidden="true">2</span><span class="VerdictSteps-text">&lt;b>two</span></li></ol>',
    );
    expect(html.match(/<svg /g)).toHaveLength(1);
  });

  test("its states: default, long, zh, ja, four steps each", () => {
    expect(Object.keys(stepsStates.states)).toEqual(["default", "long", "zh", "ja"]);
    for (const s of Object.values(stepsStates.states)) expect(s.steps).toHaveLength(4);
  });
});
