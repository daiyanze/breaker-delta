/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import waveHeightStates from "./WaveHeight.states.tsx";
import { WaveHeight, type WaveHeightProps } from "./WaveHeight.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const props = waveHeightStates.states.default as WaveHeightProps;

describe("how tall is a wave (issue 132)", () => {
  test("a band with its anchor; the parts as a list of names and sentences, then the chart and its line", () => {
    const html = body(<WaveHeight {...props} />);
    expect(html).toStartWith('<section class="Band" id="height" aria-labelledby="band-height">');
    const parts = [
      ...html.matchAll(
        /<div class="WaveHeight-part"><dt class="WaveHeight-name">([^<]+)<\/dt><dd class="WaveHeight-text">([^<]+)<\/dd><\/div>/g,
      ),
    ].map(([, name, text]) => ({ name, text }));
    expect(parts).toEqual([...props.parts]);
    expect(html).toContain(
      `</dl><svg class="WaveHeight-chart" viewBox="0 0 520 196" role="img" aria-label="${props.chart.label}">`,
    );
    expect(html).toContain(`</svg><p class="WaveHeight-caption">${props.caption}</p></div>`);
  });

  test("the chart halves with each half-life: 200, 100, 50, each drawn at its height", () => {
    const html = body(<WaveHeight {...props} />);
    const marks = [
      ...html.matchAll(/<circle class="WaveHeight-(?:start|mark)" cx="(\d+)" cy="([\d.]+)"/g),
    ].map(([, x, y]) => ({ x: Number(x), rise: 160 - Number(y) }));
    expect(marks.map((m) => m.x)).toEqual([20, 140, 260]);
    expect(marks.map((m) => m.rise)).toEqual([140, 70, 35]);
    const labels = [...html.matchAll(/class="WaveHeight-height"[^>]*>(\d+)<\/text>/g)].map(
      (m) => m[1],
    );
    expect(labels).toEqual(["200", "100", "50"]);
    const times = [...html.matchAll(/class="WaveHeight-time"[^>]*>([^<]+)<\/text>/g)].map(
      (m) => m[1],
    );
    expect(times).toEqual([props.chart.first, props.chart.second]);
  });

  test("the page's words are escaped; no shape is coloured by an attribute", () => {
    const html = body(
      <WaveHeight
        {...props}
        parts={[{ name: "<b>", text: "a & b" }]}
        chart={{ ...props.chart, first: "<1>" }}
      />,
    );
    expect(html).toContain(
      '<dt class="WaveHeight-name">&lt;b></dt><dd class="WaveHeight-text">a &amp; b</dd>',
    );
    expect(html).toContain(">&lt;1></text>");
    expect(html).not.toMatch(/\s(fill|stroke)="/);
  });
});
