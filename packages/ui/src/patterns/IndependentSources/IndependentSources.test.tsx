/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import independentStates from "./IndependentSources.states.tsx";
import { IndependentSources, type IndependentSourcesProps } from "./IndependentSources.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const props = independentStates.states.default as IndependentSourcesProps;

describe("what counts as independent (issue 132)", () => {
  test("the paragraph, the two roles with their squares, the rule, and the band's one link", () => {
    const html = body(<IndependentSources {...props} />);
    expect(html).toContain(
      `<div class="Band-body"><div class="IndependentSources"><p class="IndependentSources-text">${props.text}</p><ul class="IndependentSources-roles">`,
    );
    const roles = [
      ...html.matchAll(
        /<li class="IndependentSources-role"><span class="IndependentSources-swatch" data-kind="(\w+)" aria-hidden="true"><\/span><span><strong>([^<]+)<\/strong> ([^<]+)<\/span><\/li>/g,
      ),
    ].map(([, kind, name, text]) => ({ name, text, kind }));
    expect(roles).toEqual([...props.roles]);
    expect(html).toContain(`</ul><p class="IndependentSources-text">${props.rule}</p></div></div>`);
    expect(html).toContain('<a class="Band-link" href="/sources">See every source we read</a>');
    expect(html.match(/<a /g)?.length).toBe(1);
  });

  test("the words are text", () => {
    const html = body(<IndependentSources {...props} text="<b>" rule="a & b" />);
    expect(html).toContain('<p class="IndependentSources-text">&lt;b></p>');
    expect(html).toContain('<p class="IndependentSources-text">a &amp; b</p>');
  });
});
