/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import { ECHOES_SHOWN } from "../../tokens/index.ts";
import { ClassifiedAd } from "../ClassifiedAd/ClassifiedAd.tsx";
import waveEchoesStates from "./WaveEchoes.states.tsx";
import { WaveEchoes, type WaveEchoesProps } from "./WaveEchoes.tsx";

/** What the section renders to, through the one renderer the site uses. */
function html(node: VNode): string {
  const page = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return page.slice(page.indexOf("<body>") + 6, page.indexOf("</body>"));
}

function state(name: string): WaveEchoesProps {
  const props = waveEchoesStates.states[name];
  if (props === undefined) throw new Error(`the ${name} state`);
  return props;
}

const hrefs = (out: string) =>
  [...out.matchAll(/<a class="WaveEchoes-row" href="([^"]*)"/g)].map((m) => m[1]);

describe("the echoes already in a wave", () => {
  test("a band: the name, the note, then one link per row to the wave's page", () => {
    const props = state("default");
    const out = html(<WaveEchoes {...props} />);
    expect(out).toStartWith(
      '<section class="Band" aria-labelledby="band-in-wave"><div class="Band-rail"><h2 id="band-in-wave" class="Band-name">Already in a wave</h2><p class="Band-note">43 of today’s echoes belong to a wave.</p></div><div class="Band-body"><div class="WaveEchoes"><ul class="WaveEchoes-list">',
    );
    expect(hrefs(out)).toEqual(props.rows.map((r) => r.href));
    expect(out).not.toContain("style=");
  });

  test("a row: the source, its time, the source's own title, the wave and its height", () => {
    expect(html(<WaveEchoes {...state("default")} />)).toContain(
      '<li class="WaveEchoes-item"><a class="WaveEchoes-row" href="/topic/e41094"><span class="WaveEchoes-source"><span class="SourceTile" data-size="small"><span class="SourceTile-tile" data-fill="outline" aria-hidden="true"><svg class="SourceTile-glyph" viewBox="0 0 18 18" aria-hidden="true" data-kind="forum"><path d="M3 4 H15 V12 H8 L5 15 V12 H3 Z"></path></svg></span><span class="SourceTile-name">Hacker News</span></span><span class="WaveEchoes-time">13:40</span></span><span class="WaveEchoes-title" lang="en">Board will not bring the founder back</span><span class="WaveEchoes-wave"><span class="WaveEchoes-part">part of Founder CEO ousted</span><data class="WaveEchoes-height" value="196">196</data></span></a></li>',
    );
  });

  test("the source's tile is drawn as a classified's: the same markup for the same source", () => {
    const tile = (out: string) => /<span class="SourceTile"[\s\S]*?<\/svg><\/span>/.exec(out)?.[0];
    const source = { name: "Hacker News", kind: "forum" as const };
    const ad = html(
      <ClassifiedAd href="#" source={source} title={{ text: "T", lang: "en" }} text="x" />,
    );
    const props = state("default");
    const first = props.rows[0];
    if (first === undefined) throw new Error("no row");
    const row = html(<WaveEchoes {...props} rows={[{ ...first, source }]} />);
    expect(tile(row)).toBeDefined();
    expect(tile(row)).toBe(tile(ad));
  });

  test("with more, the first ECHOES_SHOWN.rows rows, then the rest folded under the button", () => {
    const props = state("folded");
    expect(props.rows.length).toBeGreaterThan(ECHOES_SHOWN.rows);
    const out = html(<WaveEchoes {...props} />);
    const [shown = "", rest = ""] = out.split('<details class="WaveEchoes-more">');
    expect(hrefs(shown)).toEqual(props.rows.slice(0, ECHOES_SHOWN.rows).map((r) => r.href));
    expect(rest).toStartWith(
      '<summary class="Button"><span class="WaveEchoes-showAll">Show 3 more</span><span class="WaveEchoes-showFewer">Show fewer</span></summary><ul class="WaveEchoes-list">',
    );
    expect(hrefs(rest)).toEqual(props.rows.slice(ECHOES_SHOWN.rows).map((r) => r.href));
    expect(html(<WaveEchoes {...state("open")} />)).toContain(
      '<details class="WaveEchoes-more" open>',
    );
  });

  test("no fold without more, or with no more rows than the screen", () => {
    const { more: _, ...plain } = state("folded");
    expect(html(<WaveEchoes {...plain} />)).not.toContain("<details");
    expect(html(<WaveEchoes {...state("default")} />)).not.toContain("<details");
  });

  test("with no row: the name and the sentence; no note, list or button", () => {
    expect(html(<WaveEchoes {...state("empty")} />)).toBe(
      '<section class="Band" aria-labelledby="band-in-wave"><div class="Band-rail"><h2 id="band-in-wave" class="Band-name">Already in a wave</h2></div><div class="Band-body"><div class="WaveEchoes"><p class="WaveEchoes-empty">No echo of today is in a wave yet.</p></div></div></section>',
    );
  });

  test("a height is shown whole, its value kept", () => {
    const props = state("default");
    const first = props.rows[0];
    if (first === undefined) throw new Error("no row");
    expect(html(<WaveEchoes {...props} rows={[{ ...first, height: 195.6 }]} />)).toContain(
      '<data class="WaveEchoes-height" value="195.6">196</data>',
    );
  });
});
