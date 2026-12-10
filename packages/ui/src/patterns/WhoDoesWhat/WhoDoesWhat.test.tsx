/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import whoStates from "./WhoDoesWhat.states.tsx";
import { WhoDoesWhat, type WhoDoesWhatProps } from "./WhoDoesWhat.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const props = whoStates.states.default as WhoDoesWhatProps;

/** Each side: who, its heading, its items and its line. */
const sides = (html: string) =>
  [
    ...html.matchAll(
      /<div class="WhoDoesWhat-side" data-who="(\w+)"><h3 class="WhoDoesWhat-title">([^<]+)<\/h3><ul class="WhoDoesWhat-list">(.*?)<\/ul>(?:<p class="WhoDoesWhat-note">([^<]+)<\/p>)?<\/div>/g,
    ),
  ].map(([, who, title, list, note]) => ({
    who,
    title,
    items: [...(list ?? "").matchAll(/<li class="WhoDoesWhat-item">([^<]+)<\/li>/g)].map(
      (m) => m[1],
    ),
    note,
  }));

describe("who does what (issue 132)", () => {
  test("a band with its anchor; the model's side, then the code's, each a heading and a list", () => {
    const html = body(<WhoDoesWhat {...props} />);
    expect(html).toStartWith('<section class="Band" id="who" aria-labelledby="band-who">');
    expect(sides(html)).toEqual([
      { who: "model", title: props.model.title, items: [...props.model.items], note: undefined },
      { who: "code", title: props.code.title, items: [...props.code.items], note: props.code.note },
    ]);
  });

  test("a side without a line has no empty paragraph; words are text", () => {
    const html = body(<WhoDoesWhat {...props} code={{ title: "<b>", items: ["a & b"] }} />);
    expect(html.match(/WhoDoesWhat-note/g)).toBeNull();
    expect(html).toContain('<h3 class="WhoDoesWhat-title">&lt;b></h3>');
    expect(html).toContain('<li class="WhoDoesWhat-item">a &amp; b</li>');
  });
});
