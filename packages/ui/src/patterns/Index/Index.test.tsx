/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import { INDEX_PHONE_ROWS } from "../../tokens/index.ts";
import type { IndexRowProps } from "../IndexRow/IndexRow.tsx";
import Index, { fillRows, type IndexProps } from "./Index.island.tsx";
import indexStates from "./Index.states.tsx";

// The index's styles and their tests: `packages/ui/src/styles/styles.test.ts`.
// The button's click is the browser's: verify-local drives it on a phone width.

const rows = (count: number): IndexRowProps[] =>
  Array.from({ length: count }, (_, k) => ({
    href: `/topic/w${k + 1}`,
    rank: k + 1,
    title: { lang: "en", text: `Wave ${k + 1}` },
    height: 200 - k * 10,
    formedToday: k === 1,
    change: k === 1 ? "new" : "+1%",
  }));

const props = (count: number, over: Partial<IndexProps> = {}): IndexProps => ({
  id: "index",
  name: "The index",
  order: "by height",
  rows: rows(count),
  note: "Red numbers formed today.",
  showAll: `Show all ${count} waves`,
  showFewer: `Show the top ${INDEX_PHONE_ROWS}`,
  ...over,
});

const html = (p: IndexProps) => renderDocument(<Index {...p} />).replace("<!doctype html>", "");

describe("the index", () => {
  test("an island around an aside named by its heading, every row in order, then the key", () => {
    const out = html(props(3));
    expect(out).toStartWith('<bd-island name="Index" props="');
    expect(out).toContain(
      '<aside class="Index" aria-labelledby="index-name"><div class="Index-head">' +
        '<h2 id="index-name" class="Index-name">The index</h2>' +
        '<span class="Index-order">by height</span></div>' +
        '<ol id="index-list" class="Index-list">',
    );
    const hrefs = [...out.matchAll(/<li class="Index-item"><a class="IndexRow" href="([^"]+)"/g)];
    expect(hrefs.map((m) => m[1])).toEqual(["/topic/w1", "/topic/w2", "/topic/w3"]);
    expect(out).toContain('</ol><p class="Index-note">Red numbers formed today.</p></aside>');
  });

  test("up to INDEX_PHONE_ROWS rows, no button", () => {
    expect(html(props(INDEX_PHONE_ROWS))).not.toContain("<button");
  });

  test("more rows than that: a button that shows them all, on the list it controls", () => {
    const out = html(props(16));
    expect(out).toContain(
      '<button type="button" class="Index-more" aria-controls="index-list" aria-expanded="false">Show all 16 waves</button>',
    );
    expect(out.match(/<li /g)).toHaveLength(16);
  });

  test("open: every row shows on phones and the button says it shows fewer", () => {
    const out = html(props(16, { open: true }));
    expect(out).toContain('<ol id="index-list" class="Index-list Index-open">');
    expect(out).toContain('aria-expanded="true">Show the top 8</button>');
  });

  test("all: the rows are the top few, and a link under them leads to the whole ranking", () => {
    const out = html(props(10, { all: { href: "/waves", text: "All 73 waves" } }));
    expect(out).not.toContain("<button");
    expect(out).toContain(
      '<p class="Index-note">Red numbers formed today.</p><a class="Index-all" href="/waves">All 73 waves</a></aside>',
    );
    expect(out).toContain('<ol id="index-list" class="Index-list">');
  });

  test("whole: every row shows at every width, with no button and no link", () => {
    const out = html(props(16, { whole: true }));
    expect(out).toContain('<ol id="index-list" class="Index-list Index-open">');
    expect(out).not.toContain("<button");
    expect(out).not.toContain("Index-all");
    expect(out.match(/<li /g)).toHaveLength(16);
  });

  test("the catalog states", () => {
    expect(Object.keys(indexStates.states)).toEqual([
      "default",
      "fill",
      "open",
      "quiet",
      "long",
      "zh",
      "ja",
      "top",
      "topZh",
      "whole",
    ]);
    for (const p of Object.values(indexStates.states)) {
      expect(html(p).match(/<li /g)).toHaveLength(p.rows.length);
    }
  });
});

describe("spare rows, shown where the column has room", () => {
  /** A stand-in row: only the attribute calls `fillRows` makes. */
  const row = () => {
    const attrs = new Set<string>();
    return {
      attrs,
      el: {
        setAttribute: (name: string) => void attrs.add(name),
        removeAttribute: (name: string) => void attrs.delete(name),
      } as unknown as Element,
    };
  };
  /** A column `others` tall whose index needs `base` plus `each` per spare row showing. */
  const column = (others: number, base: number, each: number, rows: { attrs: Set<string> }[]) =>
    ({
      getBoundingClientRect: () => ({
        height: Math.max(
          others,
          base + each * rows.filter((r) => r.attrs.has("data-shown")).length,
        ),
      }),
    }) as unknown as Element;

  test("the markup: rows from `first` on are spare, the ones before are not", () => {
    const out = html(props(6, { first: 4 }));
    expect(out.match(/<li class="Index-item">/g)?.length).toBe(4);
    expect(out.match(/<li class="Index-item" data-spare>/g)?.length).toBe(2);
    expect(html(props(6))).not.toContain("data-spare");
  });

  test("rows show in order for as long as the column does not grow", () => {
    const spare = [row(), row(), row(), row(), row()];
    // 1000 tall beside it; the index takes 700, then 68 a row: four fit (972), the fifth does not.
    const shown = fillRows(
      column(1000, 700, 68, spare),
      spare.map((r) => r.el),
      true,
    );
    expect(shown).toBe(4);
    expect(spare.map((r) => r.attrs.has("data-shown"))).toEqual([true, true, true, true, false]);
  });

  test("an index that is already the tallest column gets none", () => {
    const spare = [row(), row()];
    expect(
      fillRows(
        column(600, 700, 68, spare),
        spare.map((r) => r.el),
        true,
      ),
    ).toBe(0);
    expect(spare.some((r) => r.attrs.has("data-shown"))).toBe(false);
  });

  test("not in a column of its own: every spare row goes back", () => {
    const spare = [row(), row()];
    for (const r of spare) r.attrs.add("data-shown");
    expect(
      fillRows(
        column(1000, 700, 68, spare),
        spare.map((r) => r.el),
        false,
      ),
    ).toBe(0);
    expect(spare.some((r) => r.attrs.has("data-shown"))).toBe(false);
  });

  test("all of them when there is room for all", () => {
    const spare = [row(), row()];
    expect(
      fillRows(
        column(2000, 700, 68, spare),
        spare.map((r) => r.el),
        true,
      ),
    ).toBe(2);
  });
});
