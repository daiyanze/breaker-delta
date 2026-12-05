/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import comicStates from "./AboutComic.states.tsx";
import { AboutComic, type AboutComicProps } from "./AboutComic.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const props = comicStates.states.default as AboutComicProps;

describe("the about page's comic (issue 132)", () => {
  test("an ordered list of three panels: echo, wave, verdict, each a drawing, a heading and a sentence", () => {
    const html = body(<AboutComic {...props} />);
    expect(html).toStartWith('<ol class="AboutComic">');
    const panels = [
      ...html.matchAll(
        /<li class="AboutComic-panel"><svg class="AboutComic-art" viewBox="0 0 300 200" role="img" aria-label="([^"]+)">[\s\S]*?<\/svg><h2 class="AboutComic-title">([^<]+)<\/h2><p class="AboutComic-text">([^<]+)<\/p><\/li>/g,
      ),
    ].map(([, art, title, text]) => ({ art, title, text }));
    expect(panels).toEqual(
      [props.echo, props.wave, props.verdict].map(({ art, title, text }) => ({ art, title, text })),
    );
  });

  test("the words are the page's, escaped; the stamp's word is on the third drawing", () => {
    const html = body(
      <AboutComic
        {...props}
        echo={{ ...props.echo, title: "<b>", art: 'a "ripple"' }}
        verdict={{ ...props.verdict, stamp: "Hit & miss" }}
      />,
    );
    expect(html).toContain('<h2 class="AboutComic-title">&lt;b></h2>');
    expect(html).toContain('aria-label="a &quot;ripple&quot;"');
    expect(html).toContain('font-size="26">Hit &amp; miss</text>');
  });

  test("every shape is coloured by a class, none by an attribute (so it follows the theme)", () => {
    const html = body(<AboutComic {...props} />);
    expect(html).not.toMatch(/\s(fill|stroke)="/);
    for (const shape of html.matchAll(/<(path|circle|rect|text)\s([^>]*)>/g)) {
      expect({ shape: shape[0], classed: /class="AboutComic-/.test(shape[2] ?? "") }).toEqual({
        shape: shape[0],
        classed: true,
      });
    }
  });
});
