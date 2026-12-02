/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import { closeDrawer, type Drawer, escapeDrawer } from "./BackIssues.island.tsx";
import backIssuesStates from "./BackIssues.states.tsx";
import { BackIssues, type BackIssuesProps } from "./BackIssues.tsx";

// The Earlier pile and the Back issues drawer (#117). Where it stands in the
// newsstand, and that no box meets another, is measured in a browser (the PR); its styles: `src/styles/back-issues.test.ts`.

const all = backIssuesStates.states as Record<string, BackIssuesProps>;
const state = (name: string): BackIssuesProps => {
  const found = all[name];
  if (found === undefined) throw new Error(`no state ${name}`);
  return found;
};
const html = (p: BackIssuesProps) => renderDocument(<BackIssues {...p} />);
const body = (p: BackIssuesProps) => {
  const out = html(p);
  return out.slice(out.indexOf("<details"), out.lastIndexOf("</details>") + 10);
};

describe("the pile and the drawer", () => {
  test("a <details>: the pile is its summary, closed unless the page starts it open", () => {
    expect(body(state("default"))).toStartWith(
      '<details class="BackIssues"><summary class="BackIssues-pile"><span class="BackIssues-sheet"></span><span class="BackIssues-sheet"></span><span class="BackIssues-sheet"><span class="BackIssues-earlier">Earlier</span> <span class="BackIssues-held">7 days</span></span></summary>',
    );
    expect(body(state("open"))).toStartWith('<details class="BackIssues" open><summary');
  });

  test("the pile is selected when the edition shown is in it", () => {
    expect(body(state("picked"))).toContain(
      '<summary class="BackIssues-pile" aria-current="true">',
    );
    expect(body(state("default"))).not.toContain('class="BackIssues-pile" aria-current');
  });

  test("one place per run, in order: a paper, a dashed paper still to come, an empty place", () => {
    const out = body(state("open"));
    const places = [...out.matchAll(/<li class="BackIssues-place">(.*?)<\/li>/g)].map(
      ([, p = ""]) => p,
    );
    expect(places).toHaveLength(24);
    const kind = (p: string) =>
      p.startsWith('<a class="EditionPaper"')
        ? "printed"
        : (/^<span class="BackIssues-(later|missed)">/.exec(p)?.[1] ?? p);
    expect(places.map(kind).join(" ")).toBe(
      [
        ...Array.from({ length: 3 }, () => "printed"),
        "missed",
        ...Array.from({ length: 11 }, () => "printed"),
        ...Array.from({ length: 9 }, () => "later"),
      ].join(" "),
    );
    expect(places[3]).toBe(
      '<span class="BackIssues-missed"><span class="BackIssues-time">03:00</span> <span class="BackIssues-text">not printed</span></span>',
    );
    expect(places[15]).toBe(
      '<span class="BackIssues-later"><span class="BackIssues-time">15:00</span> <span class="BackIssues-text">not yet</span></span>',
    );
    // Only a printed run is a link; the edition shown is selected.
    expect(out.match(/<a class="EditionPaper"/g)).toHaveLength(14);
    expect(
      out.match(/class="EditionPaper" href="[^"]+" aria-label="[^"]+" aria-current/g),
    ).toHaveLength(1);
  });

  test("the days are links, the one shown current; the list is named for its day", () => {
    const out = body(state("earlier"));
    expect(out).toContain(
      '<nav class="Filters" aria-label="Day"><a class="Filters-item" href="/?day=2026-11-19#back-issues">Today</a><a class="Filters-item" href="/?day=2026-11-18#back-issues" aria-current="page">Wed 18</a>',
    );
    expect(out).toContain('<ol class="BackIssues-list" aria-label="The editions of Nov 18">');
    expect(out).toContain('<div class="BackIssues-panel" id="back-issues">');
  });

  test("the Close button is the island, after the days", () => {
    const out = body(state("open"));
    expect(out).toContain(
      '</nav><bd-island name="BackIssues" props="{&quot;label&quot;:&quot;Close&quot;}"><span class="BackIssues-close"><button type="button" class="Button" data-variant="secondary">Close</button></span></bd-island>',
    );
  });
});

/** A stand-in for the `<details>` element. */
function drawer(open: boolean) {
  const inside = { name: "a day" };
  const pile = {
    focused: false,
    focus() {
      this.focused = true;
    },
  };
  const d: Drawer & { pile: typeof pile } = {
    open,
    pile,
    contains: (other) => other === inside || other === pile,
    querySelector: () => pile,
  };
  return { d, inside, pile };
}

describe("closing (the island)", () => {
  test("Close shuts it and gives the focus to the pile", () => {
    const { d, pile } = drawer(true);
    closeDrawer(d);
    expect([d.open, pile.focused]).toEqual([false, true]);
  });

  test("Escape shuts it with the focus inside, on the pile or on nothing", () => {
    const body = { name: "body" };
    for (const focused of ["inside", "pile", "body", null] as const) {
      const { d, inside, pile } = drawer(true);
      const at = { inside, pile, body, null: null }[focused ?? "null"];
      expect([focused, escapeDrawer(d, at, body), d.open, pile.focused]).toEqual([
        focused,
        true,
        false,
        true,
      ]);
    }
  });

  test("Escape with the focus elsewhere, or on a shut drawer, does nothing", () => {
    const body = { name: "body" };
    const { d, pile } = drawer(true);
    expect([escapeDrawer(d, { name: "a menu" }, body), d.open, pile.focused]).toEqual([
      false,
      true,
      false,
    ]);
    const shut = drawer(false);
    expect([escapeDrawer(shut.d, body, body), shut.pile.focused]).toEqual([false, false]);
  });
});
