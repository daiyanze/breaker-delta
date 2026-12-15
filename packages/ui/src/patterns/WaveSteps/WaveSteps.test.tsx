/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import stepsStates from "./WaveSteps.states.tsx";
import { WaveSteps } from "./WaveSteps.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const steps = [
  { title: "Echo", text: "One <source>." },
  { title: "Wave", text: "Two sources." },
] as const;

describe("the landing page's steps (issue 486)", () => {
  test("two steps in order, each numbered under an h3, as a list", () => {
    const html = body(<WaveSteps steps={steps} />);
    expect(html.startsWith('<ol class="WaveSteps">')).toBe(true);
    expect(html.match(/<li class="WaveSteps-step">/g)?.length).toBe(2);
    // The list numbers the steps for assistive technology; the drawn number is hidden from it.
    expect(html).toContain(
      '<h3 class="WaveSteps-title"><span class="WaveSteps-number" aria-hidden="true">1</span> Echo</h3>',
    );
    expect(html.indexOf("Echo")).toBeLessThan(html.indexOf("Wave<"));
    expect(html).toContain("One &lt;source>.");
  });

  test("each drawing is hidden from assistive technology", () => {
    const html = body(<WaveSteps steps={steps} />);
    expect(html).not.toContain("Stamp");
    expect(html.match(/<svg class="WaveSteps-art"[^>]*aria-hidden="true"/g)?.length).toBe(2);
  });

  test("its states", () => {
    expect(Object.keys(stepsStates.states)).toEqual(["default", "long", "zh", "ja"]);
  });
});
