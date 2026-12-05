/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import deskTabsStates from "./DeskTabs.states.tsx";
import { DeskTabs, moveTo } from "./DeskTabs.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const state = (name: string) => {
  const props = deskTabsStates.states[name];
  if (props === undefined) throw new Error(`no state ${name}`);
  return props;
};

/** Each tab: its name, whether it is selected, and the panel it controls. */
const tabs = (html: string) =>
  [...html.matchAll(/<a class="DeskTabs-tab" role="tab"([^>]*)>([^<]*)<\/a>/g)].map(
    ([, attributes = "", name]) => ({
      name,
      selected: /aria-selected="([^"]*)"/.exec(attributes)?.[1],
      controls: /aria-controls="([^"]*)"/.exec(attributes)?.[1],
      tabindex: /tabindex="([^"]*)"/.exec(attributes)?.[1],
    }),
  );

/** Each panel: its id and whether it is hidden. */
const panels = (html: string) =>
  [...html.matchAll(/<section class="DeskTabs-panel" role="tabpanel"([^>]*)>/g)].map(
    ([, attributes = ""]) => ({
      id: /id="([^"]*)"/.exec(attributes)?.[1],
      hidden: attributes.includes(" hidden"),
    }),
  );

describe("the desk's tabs (issue 139)", () => {
  test("five tabs in board 24's order, the open one selected and the only one in the tab order", () => {
    const html = body(<DeskTabs {...state("default")} />);
    expect(html).toContain('<bd-island name="DeskTabs"');
    expect(html).toContain('<div class="DeskTabs-list" role="tablist" aria-label="Desk">');
    expect(tabs(html)).toEqual([
      { name: "Settings", selected: "true", controls: "DeskTabs-panel-settings", tabindex: "0" },
      { name: "Verdicts", selected: "false", controls: "DeskTabs-panel-verdicts", tabindex: "-1" },
      { name: "Topics", selected: "false", controls: "DeskTabs-panel-topics", tabindex: "-1" },
      {
        name: "Corrections",
        selected: "false",
        controls: "DeskTabs-panel-corrections",
        tabindex: "-1",
      },
      { name: "Scans", selected: "false", controls: "DeskTabs-panel-scans", tabindex: "-1" },
    ]);
  });

  test("each tab is a link to the desk with it open, for a page without scripts", () => {
    const html = body(<DeskTabs {...state("default")} />);
    expect(html).toContain('href="/admin?tab=topics"');
    expect(html.match(/<a class="DeskTabs-tab"/g)?.length).toBe(5);
  });

  test("one panel per tab, all but the open one hidden, each named by its tab", () => {
    const html = body(<DeskTabs {...state("topics")} />);
    expect(panels(html)).toEqual([
      { id: "DeskTabs-panel-settings", hidden: true },
      { id: "DeskTabs-panel-verdicts", hidden: true },
      { id: "DeskTabs-panel-topics", hidden: false },
      { id: "DeskTabs-panel-corrections", hidden: true },
      { id: "DeskTabs-panel-scans", hidden: true },
    ]);
    expect(html).toContain('aria-labelledby="DeskTabs-tab-topics"');
    expect(html).toContain('<h1 class="DeskTabs-title">Fix a topic</h1>');
  });

  test("a selected id that names no tab opens the first", () => {
    const html = body(<DeskTabs {...state("default")} selected="mail" />);
    expect(tabs(html).map((t) => t.selected)).toEqual(["true", "false", "false", "false", "false"]);
    expect(panels(html).map((p) => p.hidden)).toEqual([false, true, true, true, true]);
  });

  test("a panel holds what the page passes, after its title and sentence", () => {
    const html = body(
      <DeskTabs
        label="Desk"
        selected="a"
        tabs={[{ id: "a", label: "A", href: "?tab=a", title: "T", note: "N", content: <p>C</p> }]}
      />,
    );
    expect(html).toContain(
      '<div class="DeskTabs-head"><h1 class="DeskTabs-title">T</h1><p class="DeskTabs-note">N</p></div><p>C</p></section>',
    );
  });

  test("arrow keys move round the row; Home and End go to its ends; other keys do nothing", () => {
    expect(moveTo("ArrowRight", 0, 5)).toBe(1);
    expect(moveTo("ArrowRight", 4, 5)).toBe(0);
    expect(moveTo("ArrowLeft", 0, 5)).toBe(4);
    expect(moveTo("Home", 3, 5)).toBe(0);
    expect(moveTo("End", 1, 5)).toBe(4);
    expect(moveTo("Enter", 1, 5)).toBeNull();
  });

  test("its states, and none with a style attribute", () => {
    expect(Object.keys(deskTabsStates.states)).toEqual(["default", "topics", "long", "zh", "ja"]);
    for (const props of Object.values(deskTabsStates.states)) {
      const html = body(<DeskTabs {...props} />);
      expect(html).not.toContain("style=");
      expect(tabs(html).filter((t) => t.selected === "true").length).toBe(1);
    }
  });
});
