/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import { ScanHistory } from "../ScanHistory/ScanHistory.tsx";
import { SourceEchoes } from "../SourceEchoes/SourceEchoes.tsx";
import { SourceMembers } from "../SourceMembers/SourceMembers.tsx";
import sourceHeaderStates from "./SourceHeader.states.tsx";
import { SourceHeader, type SourceHeaderProps } from "./SourceHeader.tsx";

// A group's page's parts (issue 136): SourceHeader, ScanHistory,
// SourceEchoes and SourceMembers. Their styles: `styles/sources.test.ts`.

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const failing = sourceHeaderStates.states.failing;

describe("a group page's header", () => {
  test("one h1: the large tile and the group's name", () => {
    const html = body(<SourceHeader {...(failing as SourceHeaderProps)} />);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain(
      '<h1 class="SourceHeader-title"><span class="SourceTile" data-size="large">',
    );
    expect(html).toContain('<span class="SourceTile-name">Google News, tech and AI topics</span>');
  });

  test("the breadcrumb goes back to the sources page and names where the group is", () => {
    const html = body(<SourceHeader {...(failing as SourceHeaderProps)} />);
    expect(html).toContain(
      '<nav class="SourceHeader-crumbs" aria-label="Breadcrumb"><a class="SourceHeader-home" href="/sources">Sources</a><span aria-hidden="true">/</span><span class="SourceHeader-here" aria-current="page">Where they spread</span></nav>',
    );
  });

  test("the status is a figure in words, marked for red when it is a problem", () => {
    const html = body(<SourceHeader {...(failing as SourceHeaderProps)} />);
    expect(html).toContain(
      '<span class="SourceHeader-value" data-problem>Failing since 11:00</span><span class="SourceHeader-label">last scan 10:00</span>',
    );
    expect(html.match(/data-problem/g)).toHaveLength(1);
  });
});

const legend = { reported: "reported", late: "late", missed: "missed" } as const;
const scans = (results: ("reported" | "late" | "missed")[]) => (
  <ScanHistory
    id="scans"
    name="Has it missed scans?"
    note="The last scans."
    scans={results}
    label="The scans"
    legend={legend}
    summary="Counts."
    empty="Not scanned yet."
  />
);

describe("the scan strip", () => {
  test("a cell per scan, each result by its own shape, in rows of 24", () => {
    const results = [
      ...Array.from({ length: 24 }, () => "reported" as const),
      "late" as const,
      "missed" as const,
    ];
    const html = body(scans(results));
    expect(html.match(/class="ScanHistory-reported"/g)).toHaveLength(24 + 1);
    expect(html.match(/class="ScanHistory-late"/g)).toHaveLength(1 + 1);
    expect(html.match(/class="ScanHistory-missed"/g)).toHaveLength(1 + 1);
    expect(html.match(/class="ScanHistory-cross"/g)).toHaveLength(1 + 1);
    // Two rows, a full row wide: board 22's 522 by 46.
    expect(html).toContain('viewBox="0 0 522 46" role="img" aria-label="The scans"');
    // The 25th scan starts the second row.
    expect(html).toContain('<rect class="ScanHistory-late" x="1" y="27" width="14" height="18"');
  });

  test("with fewer scans than a row the strip is still a row wide, so cells keep their size", () => {
    expect(body(scans(["reported", "late"]))).toContain('viewBox="0 0 522 20"');
  });

  test("with no scan, the sentence and no strip", () => {
    const html = body(scans([]));
    expect(html).toContain('<div class="ScanHistory"><p class="ScanHistory-empty">');
    expect(html).not.toContain("<svg");
  });
});

describe("the day's echoes", () => {
  const echo = {
    id: "e1",
    href: "https://a.example/1",
    seen: { text: "13:20", at: "2026-11-19T13:20:00+09:00" },
    title: { text: "Ein Titel", lang: "de" },
    note: "Seeks a second source",
  };
  const echoes = (list: (typeof echo | Omit<typeof echo, "href">)[]) => (
    <SourceEchoes id="today" name="Today" note="Newest first." echoes={list} empty="None." />
  );

  test("a row links to the original, with its time and its own language", () => {
    expect(body(echoes([echo]))).toContain(
      '<a class="SourceEchoes-row" href="https://a.example/1"><time class="SourceEchoes-time" datetime="2026-11-19T13:20:00+09:00">13:20</time><span class="SourceEchoes-title" lang="de">Ein Titel</span><span class="SourceEchoes-note">Seeks a second source</span></a>',
    );
  });

  test("without an address it is the same row without a link", () => {
    const { href: _, ...plain } = echo;
    const html = body(echoes([plain]));
    expect(html).toContain('<div class="SourceEchoes-row">');
    expect(html).not.toContain("<a ");
  });

  test("with no echo, the sentence", () => {
    expect(body(echoes([]))).toContain(
      '<div class="SourceEchoes"><p class="SourceEchoes-empty">None.</p></div>',
    );
  });
});

describe("who is inside a group", () => {
  test("a band with one list item per member, in the given order, names as given", () => {
    const html = body(
      <SourceMembers
        id="inside"
        name="Who is inside"
        note="2 names, read as one source."
        members={["Technology", "Artificial intelligence"]}
      />,
    );
    expect(html).toContain('<h2 id="band-inside" class="Band-name">Who is inside</h2>');
    expect(html).toContain("2 names, read as one source.");
    expect(html).toContain(
      '<ul class="SourceMembers"><li class="SourceMembers-item">Technology</li><li class="SourceMembers-item">Artificial intelligence</li></ul>',
    );
    expect(html).not.toContain("<a ");
  });
});
