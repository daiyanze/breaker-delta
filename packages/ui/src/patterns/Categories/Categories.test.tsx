/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import categoriesStates from "./Categories.states.tsx";
import { CATEGORY_MORE, Categories, type CategoriesProps } from "./Categories.tsx";

const html = (p: CategoriesProps) =>
  renderDocument(<Categories {...p} />).replace("<!doctype html>", "");

function state(name: string): CategoriesProps {
  const props = categoriesStates.states[name];
  if (props === undefined) throw new Error(`no state ${name}`);
  return props;
}

const count = (text: string, part: string) => text.split(part).length - 1;

describe("the front page's categories block (owner, 2026-12-19)", () => {
  test("a named section with its heading and its note", () => {
    expect(html(state("default"))).toStartWith(
      '<section class="Categories" aria-label="Sections"><div class="Categories-head">' +
        '<h2 class="Categories-title">Sections</h2>' +
        '<p class="Categories-note">Eight sections, each with its tallest waves.</p></div>' +
        '<ul class="Categories-grid">',
    );
  });

  test("one item per category, in the order given: its name, its count, its tallest wave as the heading", () => {
    const out = html(state("default"));
    expect(count(out, '<li class="Categories-item">')).toBe(8);
    expect(out).toContain(
      '<li class="Categories-item"><p class="Categories-label"><strong class="Categories-name">Models</strong>' +
        '<span class="Categories-count">3 waves</span></p><h3 class="Categories-lead">' +
        '<a class="Categories-link" href="/topic/flagship-benchmarks" lang="en">',
    );
    expect(out.indexOf(">Models<")).toBeLessThan(out.indexOf(">Agents<"));
    expect(count(out, "<h3")).toBe(8);
  });

  test("at most two more waves under the lead, each row a link", () => {
    const out = html(state("default"));
    // Agents has four waves: the lead and two rows; the fourth is not drawn.
    expect(out).toContain('href="/topic/agent-week"');
    expect(out).not.toContain('href="/topic/agent-registry"');
    expect(CATEGORY_MORE).toBe(2);
    // Research has one wave: no list under it.
    expect(count(html(state("one")), '<ul class="Categories-more">')).toBe(0);
  });

  test("a wave formed today has a marked number; a category with no wave is not drawn", () => {
    const out = html(state("zh"));
    expect(out).toContain('<span class="Categories-number" data-new="true">171</span>');
    expect(out).toContain('<span class="Categories-number">144</span>');
    expect(out).toContain('<span class="Categories-row-number" data-new="true">151</span>');
    const empty = html({
      ...state("one"),
      categories: [{ key: "x", name: "Empty", count: "0 waves", waves: [] }],
    });
    expect(empty).not.toContain("Empty");
  });

  test("text is rendered as text, with no style attribute", () => {
    const base = state("one");
    const out = html({ ...base, title: "<b>x</b>" });
    expect(out).toContain("&lt;b>x&lt;/b>");
    expect(out).not.toContain("style=");
  });
});
