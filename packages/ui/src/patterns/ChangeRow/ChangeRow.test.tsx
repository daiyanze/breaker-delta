/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { ChangeTypeSchema } from "@bd/contracts";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import changeRowsStates from "../ChangeRows/ChangeRows.states.tsx";
import { ChangeRows, type ChangeRowsProps } from "../ChangeRows/ChangeRows.tsx";
import changeRowStates from "./ChangeRow.states.tsx";
import { CHANGE_KINDS, ChangeRow, type ChangeRowProps } from "./ChangeRow.tsx";

// The styles: `packages/ui/src/styles/change-row.test.ts`.

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

function rowState(name: string): ChangeRowProps {
  const props = changeRowStates.states[name];
  if (props === undefined) throw new Error(`the ${name} state`);
  return props;
}

function rowsState(name: string): ChangeRowsProps {
  const props = changeRowsStates.states[name];
  if (props === undefined) throw new Error(`the ${name} state`);
  return props;
}

describe("a change row", () => {
  test("the kinds are the seven change types the pipeline records (ADR 0014)", () => {
    expect([...CHANGE_KINDS].sort()).toEqual([...ChangeTypeSchema.options].sort());
    expect(new Set(CHANGE_KINDS).size).toBe(CHANGE_KINDS.length);
  });

  test("every kind has its own state", () => {
    for (const kind of CHANGE_KINDS) expect(rowState(kind).kind).toBe(kind);
  });

  test("the tag, the title as the link to the topic, the detail, the time", () => {
    expect(body(<ChangeRow {...rowState("corrected")} />)).toBe(
      '<div class="ChangeRow" data-kind="corrected">' +
        '<span class="ChangeRow-kind"><span class="ChangeRow-tag">Correction</span></span>' +
        '<span class="ChangeRow-body"><span class="ChangeRow-main">' +
        '<a class="ChangeRow-title" href="/topic/sample" lang="en">Six US banks go offline on the same afternoon</a>' +
        '<span class="ChangeRow-detail" lang="en">The outage report count now reads “more than 500”.</span>' +
        "</span>" +
        '<time class="ChangeRow-time" datetime="2026-11-19T12:05:00+09:00">12:05</time></span></div>',
    );
  });

  test("no detail, no line for it", () => {
    const html = body(<ChangeRow {...rowState("no-detail")} />);
    expect(html).not.toContain("ChangeRow-detail");
    expect(html).toContain('<a class="ChangeRow-title" href="/topic/decoy" lang="en">');
  });

  test("text is escaped by the renderer", () => {
    const html = body(
      <ChangeRow
        kind="verdict"
        tag="<b>"
        title={{ text: "<script>", lang: "en", href: "/topic/x" }}
        time={{ text: "12:00", at: "2026-11-19T12:00:00+09:00" }}
      />,
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script>");
  });
});

describe("the list of runs", () => {
  test("a band per run, its time and count in the rail, its rows in order", () => {
    const html = body(<ChangeRows {...rowsState("default")} />);
    expect(html.match(/<section class="Band"/g)).toHaveLength(4);
    expect(html).toContain(
      '<h2 id="band-changes-1400" class="Band-name">14:00</h2><p class="Band-note">4 changes in this edition</p>',
    );
    const kinds = [...html.matchAll(/class="ChangeRow" data-kind="(\w+)"/g)].map((m) => m[1]);
    expect(kinds).toEqual([
      "wave_formed",
      "wave_rising",
      "summary_updated",
      "went_flat",
      "summary_updated",
      "corrected",
      "withdrawn",
      "verdict",
      "wave_formed",
    ]);
    expect(html).toContain(
      '<p class="ChangeRows-earlier"><a class="Button" href="/changes?before=20261119T0200">Show earlier editions</a></p>',
    );
    expect(html).not.toContain("ChangeRows-empty");
  });

  test("no earlier run, no button", () => {
    expect(body(<ChangeRows {...rowsState("last")} />)).not.toContain("ChangeRows-earlier");
  });

  test("no run: the sentence alone", () => {
    const html = body(<ChangeRows {...rowsState("empty")} />);
    expect(html).toBe(
      '<div class="ChangeRows"><p class="ChangeRows-empty">Nothing has changed yet. After each scan, what changed shows here.</p></div>',
    );
  });
});
