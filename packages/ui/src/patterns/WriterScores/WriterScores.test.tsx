/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { Document, renderDocument } from "../../runtime/index.ts";
import writerStates from "./WriterScores.states.tsx";
import { WriterScores } from "./WriterScores.tsx";

// The styles: `packages/ui/src/styles/ledger.test.ts`.

function render(name: string): string {
  const props = writerStates.states[name];
  if (props === undefined) throw new Error(`the ${name} state`);
  return renderDocument(
    <Document lang="en" title="T">
      <WriterScores {...props} />
    </Document>,
  );
}

describe("scores by summary writer", () => {
  test("a line per writer, its name as stored, over a bar as long as its rate", () => {
    const html = render("default");
    expect(html).toContain(
      '<p class="WriterScores-text"><strong>Provider 1 in the chain</strong>, 24 summaries, 73% held up</p>' +
        '<svg class="WriterScores-bar" viewBox="0 0 100 1" preserveAspectRatio="none" aria-hidden="true">' +
        '<rect class="WriterScores-track" width="100" height="1"></rect>' +
        '<rect class="WriterScores-rate" width="73" height="1"></rect></svg>',
    );
    expect(html.match(/<li class="WriterScores-row">/g)).toHaveLength(2);
    expect(html).not.toContain("WriterScores-empty");
  });

  test("0% is a bar with no length; no rate is no bar", () => {
    const html = render("ends");
    expect([...html.matchAll(/WriterScores-rate" width="(\d+)"/g)].map((m) => m[1])).toEqual([
      "100",
      "0",
    ]);
    expect(html).toContain("<strong>trial</strong>, 1 summary, no hit rate yet</p></li>");
  });

  test("with no writer, one sentence in the list's place", () => {
    const html = render("empty");
    expect(html).toContain('<div class="WriterScores"><p class="WriterScores-empty">Every summary');
    expect(html).not.toContain("WriterScores-list");
  });

  test("its states", () => {
    expect(Object.keys(writerStates.states)).toEqual([
      "default",
      "ends",
      "empty",
      "long",
      "zh",
      "ja",
    ]);
  });
});
