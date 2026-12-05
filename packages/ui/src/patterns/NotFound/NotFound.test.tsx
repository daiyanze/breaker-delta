/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import { NotFound } from "./NotFound.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const props = {
  title: "This wave never <formed>.",
  text: "There is no page at this address.",
  home: { href: "/?a=1&b=2", text: "Go to the front page" },
  search: { href: "/search", text: "Search Breaker Delta" },
  lifebuoy: "A red and white lifebuoy floating on the sea",
};

describe("the not-found content (issue 138)", () => {
  test("the heading is the page's h1, then the text and the two ways out", () => {
    const html = body(<NotFound {...props} />);
    expect(html).toContain('<h1 class="NotFound-title">This wave never &lt;formed>.</h1>');
    expect(html).toContain('<p class="NotFound-text">There is no page at this address.</p>');
    expect(html).toContain('<a class="Button" href="/?a=1&amp;b=2">Go to the front page</a>');
    expect(html).toContain('<a class="NotFound-link" href="/search">Search Breaker Delta</a>');
  });

  test("one button and one link: no second button", () => {
    const html = body(<NotFound {...props} />);
    expect(html.match(/class="Button"/g)?.length).toBe(1);
    expect(html.match(/<a /g)?.length).toBe(2);
  });

  test("the lifebuoy is one named drawing, after the text", () => {
    const html = body(<NotFound {...props} />);
    expect(html.match(/<svg/g)?.length).toBe(1);
    expect(html).toContain('role="img" aria-label="A red and white lifebuoy floating on the sea"');
    expect(html.indexOf("<svg")).toBeGreaterThan(html.indexOf("NotFound-ways"));
  });
});
