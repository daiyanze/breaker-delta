/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument, states } from "../../runtime/index.ts";
import bandStates from "./Band.states.tsx";
import { Band } from "./Band.tsx";

// The band's styles and their tests: `packages/ui/src/styles/styles.test.ts`.
// Moved from `apps/web/src/core/layout.test.ts` (#271): the same landmark,
// ids, heading and text; the markup is Preact's, so no line breaks.

/** What the band renders to, through the one renderer the site uses. */
function renderToString(band: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {band}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

describe("band markup", () => {
  test("a band is a section named by its rail heading", () => {
    const html = renderToString(
      <Band id="tide" name="Tide table" note="What formed.">
        <p>x</p>
      </Band>,
    );
    expect(html).toStartWith('<section class="Band" aria-labelledby="band-tide">');
    expect(html).toContain(
      '<div class="Band-rail"><h2 id="band-tide" class="Band-name">Tide table</h2>',
    );
    expect(html).toContain('<p class="Band-note">What formed.</p>');
    expect(html).toContain('<div class="Band-body"><p>x</p></div>');
  });

  test("name and note are text, children are elements", () => {
    const html = renderToString(
      <Band id="a" name="<b>" note="&">
        <em>ok</em>
      </Band>,
    );
    expect(html).toContain("&lt;b></h2>");
    expect(html).toContain('<p class="Band-note">&amp;</p>');
    expect(html).toContain("<em>ok</em>");
  });

  test("an anchor is the section's own id; without one the section has none (issue 132)", () => {
    expect(renderToString(<Band id="who" anchor="who" name="Who?" />)).toStartWith(
      '<section class="Band" id="who" aria-labelledby="band-who">',
    );
    expect(renderToString(<Band id="a" name="A" />)).toStartWith(
      '<section class="Band" aria-labelledby="band-a">',
    );
  });

  test("no note, no empty paragraph", () => {
    expect(renderToString(<Band id="a" name="A" />)).not.toContain("Band-note");
  });

  test("a highlighted name is marked inside its heading; a plain one is not", () => {
    expect(renderToString(<Band id="a" name="A?" highlight />)).toContain(
      '<h2 id="band-a" class="Band-name"><span class="Band-mark">A?</span></h2>',
    );
    expect(renderToString(<Band id="a" name="A" />)).not.toContain("Band-mark");
  });

  test("a link comes after the content, and marks the band", () => {
    const html = renderToString(
      <Band id="a" name="A" link={{ href: "/record", text: "Open the track record" }}>
        <p>x</p>
      </Band>,
    );
    expect(html).toStartWith('<section class="Band" aria-labelledby="band-a" data-link>');
    expect(html).toEndWith(
      '<div class="Band-body"><p>x</p></div><a class="Band-link" href="/record">Open the track record</a></section>',
    );
    expect(renderToString(<Band id="a" name="A" />)).not.toContain("data-link");
  });

  test("the rail's own content follows the note, inside the rail, issue 122", () => {
    const html = renderToString(
      <Band id="a" name="A" note="N" rail={<a href="/x">More</a>}>
        <p>x</p>
      </Band>,
    );
    expect(html).toContain(
      '<div class="Band-rail"><h2 id="band-a" class="Band-name">A</h2><p class="Band-note">N</p><a href="/x">More</a></div><div class="Band-body">',
    );
  });

  test("a drawing follows the heading in the rail, which is marked, issue 130", () => {
    const html = renderToString(
      <Band id="a" name="A" note="N" art={<svg viewBox="0 0 1 1" />}>
        <p>x</p>
      </Band>,
    );
    expect(html).toContain(
      '<div class="Band-rail" data-art><div class="Band-heading"><h2 id="band-a" class="Band-name">A</h2><p class="Band-note">N</p></div><svg viewBox="0 0 1 1"></svg></div><div class="Band-body">',
    );
    const plain = renderToString(<Band id="a" name="A" />);
    expect(plain).not.toContain("data-art");
    expect(plain).not.toContain("Band-heading");
  });

  test("with a link too, the same rail, and the link after the content, issue 124", () => {
    const html = renderToString(
      <Band id="a" name="A" link={{ href: "/x", text: "More" }} art={<svg viewBox="0 0 1 1" />}>
        <p>x</p>
      </Band>,
    );
    expect(html).toBe(
      '<section class="Band" aria-labelledby="band-a" data-link>' +
        '<div class="Band-rail" data-art><div class="Band-heading"><h2 id="band-a" class="Band-name">A</h2></div>' +
        '<svg viewBox="0 0 1 1"></svg></div><div class="Band-body"><p>x</p></div>' +
        '<a class="Band-link" href="/x">More</a></section>',
    );
  });

  test("no aside, no right rail", () => {
    const html = renderToString(<Band id="a" name="A" />);
    expect(html).not.toContain("Band-aside");
    expect(html).not.toContain("data-variant");
  });

  test("with an aside, the front band: still named by its heading, the aside after the content", () => {
    const html = renderToString(
      <Band id="front" name="Front page" aside={<aside>index</aside>}>
        <p>x</p>
      </Band>,
    );
    expect(html).toBe(
      '<section class="Band" data-variant="front" aria-labelledby="band-front">' +
        '<div class="Band-rail"><h2 id="band-front" class="Band-name">Front page</h2></div>' +
        '<div class="Band-body"><p>x</p></div>' +
        '<div class="Band-aside"><aside>index</aside></div></section>',
    );
  });

  test("with an aside and a start, the start comes last in the markup, so last on phones", () => {
    const html = renderToString(
      <Band id="front" name="Front page" aside={<aside>box</aside>} start={<aside>index</aside>}>
        <p>x</p>
      </Band>,
    );
    expect(html).toEndWith(
      '<div class="Band-body"><p>x</p></div>' +
        '<div class="Band-aside"><aside>box</aside></div>' +
        '<div class="Band-start"><aside>index</aside></div></section>',
    );
  });

  test("a wide band says so; with an aside it is the front band all the same", () => {
    const wide = renderToString(
      <Band id="x" name="X" wide>
        <p>x</p>
      </Band>,
    );
    expect(wide).toStartWith('<section class="Band" data-variant="wide" aria-labelledby="band-x">');
    const front = renderToString(
      <Band id="x" name="X" wide aside={<aside>index</aside>}>
        <p>x</p>
      </Band>,
    );
    expect(front).toContain('data-variant="front"');
  });

  test("a start without an aside is not rendered: it belongs to the front band", () => {
    const html = renderToString(
      <Band id="x" name="X" start={<aside>index</aside>}>
        <p>x</p>
      </Band>,
    );
    expect(html).not.toContain("Band-start");
  });
});

describe("band states", () => {
  test("every state renders a band", () => {
    for (const props of Object.values(bandStates.states)) {
      expect(renderToString(<Band {...props} />)).toMatch(
        /^(<div class="Band-sea"><div class="page">)?<section class="Band"/,
      );
    }
  });

  test("no band has a rule above it; in a page column every second one lies on the sea", async () => {
    const html = renderToString(
      <Band id="beats" anchor="beats" name="Beats">
        <p>x</p>
      </Band>,
    );
    expect(html).toStartWith('<section class="Band" id="beats" aria-labelledby="band-beats">');
    const css = await Bun.file(`${import.meta.dir}/Band.css`).text();
    expect(css).not.toContain("border-top");
    expect(css).toContain(".page > .Band:nth-child(even of .Band) {");
  });

  test("on the sea by name, the band is inside its strip and the page's column", () => {
    const html = renderToString(
      <Band id="how" anchor="how" name="How" tone="sea">
        <p>x</p>
      </Band>,
    );
    expect(html).toStartWith(
      '<div class="Band-sea"><div class="page"><section class="Band" id="how" aria-labelledby="band-how">',
    );
    expect(html).toEndWith("</section></div></div>");
  });

  test("a state with a prop the band does not take is a compile error", () => {
    // @ts-expect-error `variant` is not a Band prop (NoInfer, ADR 0020 section 3).
    const wrong = states(Band, { x: { id: "a", name: "A", variant: "solid" } });
    expect(Object.keys(wrong.states)).toEqual(["x"]);
  });
});
