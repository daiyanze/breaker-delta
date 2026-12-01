/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import { LEDGER_ROWS } from "../../tokens/index.ts";
import { STAMP_KINDS } from "../Stamp/Stamp.tsx";
import ledgerStates from "./Ledger.states.tsx";
import { Ledger, type LedgerProps } from "./Ledger.tsx";

// The styles: `packages/ui/src/styles/ledger.test.ts`.

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

function state(name: string): LedgerProps {
  const props = ledgerStates.states[name];
  if (props === undefined) throw new Error(`the ${name} state`);
  return props;
}

const render = (name: string) => body(<Ledger {...state(name)} />);

describe("the ledger", () => {
  test("a row: the stamp, the test in its language, the wave, the evidence, the dates", () => {
    expect(render("overdue")).toContain(
      '<ul class="Ledger-list"><li class="Ledger-row">' +
        '<div class="Ledger-stamp"><span class="Stamp" data-kind="under_review">Under review</span></div>' +
        '<div class="Ledger-main"><div class="Ledger-call">' +
        '<p class="Ledger-criterion" lang="en">Another national security agency issues a similar warning.</p>' +
        '<a class="Ledger-topic" href="/topic/hacking-tool" lang="en">Security agency warns about an AI hacking tool</a>' +
        '<p class="Ledger-evidence" lang="en">The model proposes “hit”. Waiting for a person to confirm.</p></div>' +
        '<div class="Ledger-dates"><span>A wave since Nov 18</span><span>Due Dec 2</span></div></div></li></ul>',
    );
  });

  test("all six stamps, none of them loud", () => {
    const html = render("default");
    const kinds = [...html.matchAll(/class="Stamp" data-kind="(\w+)"/g)].map((m) => m[1]);
    expect(kinds).toEqual([...STAMP_KINDS]);
    expect(html).not.toContain("data-loud");
  });

  test("past six rows the rest are in a details, closed until asked; six or fewer are not folded", () => {
    const html = render("folded");
    const [shown = "", rest = ""] = html.split('<details class="Ledger-more">');
    expect(shown.match(/<li class="Ledger-row">/g)).toHaveLength(LEDGER_ROWS);
    expect(rest).toStartWith(
      '<summary class="Button"><span class="Ledger-showAll">Show all 8 waves</span><span class="Ledger-showFewer">Show fewer</span></summary><ul class="Ledger-list">',
    );
    expect(rest.match(/<li class="Ledger-row">/g)).toHaveLength(8 - LEDGER_ROWS);
    expect(render("open")).toContain('<details class="Ledger-more" open>');
    expect(state("default").rows).toHaveLength(LEDGER_ROWS);
    expect(render("default")).not.toContain("<details");
  });

  test("without `more` every row shows, however many", () => {
    const { more: _, ...props } = state("folded");
    const html = body(<Ledger {...props} />);
    expect(html).not.toContain("<details");
    expect(html.match(/<li class="Ledger-row">/g)).toHaveLength(8);
  });

  test("a revised verdict stays, struck through, after the current one's evidence", () => {
    expect(render("revised")).toContain(
      'One booking platform followed. No airline did.</p><p class="Ledger-evidence">Earlier verdict: <s>Undecided. <span lang="en">No report mentioned a booking platform.</span></s></p>',
    );
  });

  test("with no row, one sentence in their place", () => {
    const html = render("empty");
    expect(html).toContain('<div class="Ledger"><p class="Ledger-empty">Nothing is overdue.');
    expect(html).not.toContain("Ledger-list");
  });

  test("text is text", () => {
    const html = body(
      <Ledger
        id="x"
        name="X"
        empty=""
        rows={[
          {
            id: "a",
            stamp: { kind: "hit", label: "<i>" },
            criterion: { text: "<script>", lang: "en" },
            topic: { text: "&", lang: "en", href: "/t?a=1&b=2" },
            dates: ["<b>"],
          },
        ]}
      />,
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain(">&lt;script></p>");
    expect(html).toContain('href="/t?a=1&amp;b=2"');
    expect(html).toContain("<span>&lt;b></span>");
  });

  test("its states", () => {
    expect(Object.keys(ledgerStates.states)).toEqual([
      "default",
      "folded",
      "open",
      "revised",
      "overdue",
      "empty",
      "long",
      "zh",
      "ja",
    ]);
  });
});
