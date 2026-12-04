/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import emptyStateStates from "./EmptyState.states.tsx";
import { EmptyState } from "./EmptyState.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

describe("the empty state (issue 137)", () => {
  test("the title as a heading, the text, then the one button, a link", () => {
    expect(
      body(
        <EmptyState
          title="No <waves> yet."
          text="The first scan runs at 15:00."
          action={{ href: "/sources?a=1&b=2", label: "Check the sources" }}
        />,
      ),
    ).toBe(
      '<section class="EmptyState"><h2 class="EmptyState-title">No &lt;waves> yet.</h2>' +
        '<p class="EmptyState-text">The first scan runs at 15:00.</p>' +
        '<a class="Button" href="/sources?a=1&amp;b=2">Check the sources</a></section>',
    );
  });

  test("without an action it has no button", () => {
    const html = body(<EmptyState title="No waves yet." text="Next scan at 15:00." />);
    expect(html).not.toContain("Button");
    expect(html).not.toContain("<a");
  });

  test("no state has more than one button (the README: 最多一个按钮)", () => {
    for (const [name, props] of Object.entries(emptyStateStates.states)) {
      const html = body(<EmptyState {...props} />);
      expect({ name, buttons: html.match(/class="Button"/g)?.length ?? 0 }).toEqual({
        name,
        buttons: name === "no-action" ? 0 : 1,
      });
    }
  });
});
