/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import fieldStates from "./WaveField.states.tsx";
import { WaveField, type WaveFieldProps } from "./WaveField.tsx";

// The styles: `packages/ui/src/styles/record.test.ts`.

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

function state(name: string): WaveFieldProps {
  const props = fieldStates.states[name];
  if (props === undefined) throw new Error(`the ${name} state`);
  return props;
}

describe("every wave so far", () => {
  test("a section named by its heading, then the marks and their legend", () => {
    const html = body(<WaveField {...state("default")} />);
    expect(html).toStartWith(
      '<section class="WaveField" aria-labelledby="field-waves"><div class="WaveField-text">' +
        '<h2 id="field-waves" class="WaveField-name">Every wave so far</h2>' +
        '<p class="WaveField-note">41 registered, oldest first. One mark each.</p></div>' +
        '<div class="WaveField-marks"><div class="VerdictMarks">',
    );
    expect(html.match(/<li><svg class="VerdictMark"/g)).toHaveLength(41);
    expect(html).toContain('<ul class="VerdictMarks-legend">');
    expect(html).not.toContain("WaveField-empty");
  });

  test("with no wave, one sentence in the field's place", () => {
    const html = body(<WaveField {...state("empty")} />);
    expect(html).toContain(
      '<div class="WaveField-marks"><p class="WaveField-empty">No waves yet. Each one gets a mark here when it forms.</p></div>',
    );
    expect(html).not.toContain("VerdictMark");
    expect(html).not.toContain("WaveField-note");
  });

  test("its states: default, waiting, empty, long, zh, ja", () => {
    expect(Object.keys(fieldStates.states)).toEqual([
      "default",
      "waiting",
      "empty",
      "long",
      "zh",
      "ja",
    ]);
    expect(state("waiting").field.marks.every((m) => m.mark === "waiting")).toBe(true);
  });
});
