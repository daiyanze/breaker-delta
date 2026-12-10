/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import cardStates from "./BeatCard.states.tsx";
import { BeatCard } from "./BeatCard.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const props = {
  name: "AI <and> tech",
  line: "Models & chips.",
  live: "Live",
  href: "https://beat.example.org/?a=1&b=2",
  open: "Open the beat",
  host: "beat.example.org",
  figures: [
    { value: "12", label: "waves up" },
    { value: "3", label: "new today" },
    { value: "142", label: "tallest wave" },
  ],
  board: {
    kicker: "Tallest wave right now",
    waves: [
      { headline: "First" },
      { headline: "Second", height: "118" },
      { headline: "Troisième", lang: "fr", height: "97" },
    ],
    front: { href: "https://beat.example.org", label: "Read the whole front page" },
  },
  catLabel: "Delta the cat, napping",
};

describe("the landing page's beat card (issue 485)", () => {
  test("name, line, figures in order, button, then the waves tallest first and the front-page link", () => {
    const html = body(<BeatCard {...props} />);
    const order = [
      "Live",
      "AI &lt;and> tech",
      "Models &amp; chips.",
      "waves up",
      "new today",
      "tallest wave",
      "Open the beat",
      "Tallest wave right now",
      "First",
      "Second",
      "Troisième",
      "Read the whole front page",
    ];
    let at = -1;
    for (const text of order) {
      const next = html.indexOf(text, at + 1);
      expect({ text, found: next > at }).toEqual({ text, found: true });
      at = next;
    }
    expect(html).toContain('href="https://beat.example.org/?a=1&amp;b=2"');
    expect(html).toContain('<li class="BeatCard-lead">First</li>');
    expect(html).toContain('<span class="BeatCard-headline" lang="fr">Troisième</span>');
  });

  test("a figure marked accent is drawn as a wave number", () => {
    const html = body(
      <BeatCard {...props} figures={[{ value: "142", label: "tallest wave", accent: true }]} />,
    );
    expect(html).toContain('<div class="BeatCard-figure" data-accent>');
  });

  test("the figures are a list of terms, each label with its number", () => {
    const html = body(<BeatCard {...props} />);
    expect(html).toContain(
      '<dt class="BeatCard-label">waves up</dt><dd class="BeatCard-value">12</dd>',
    );
  });

  test("without a board, no figures and no waves, and the rest stands", () => {
    const { figures: _f, board: _b, ...bare } = props;
    const html = body(<BeatCard {...bare} />);
    expect(html).not.toContain("BeatCard-figures");
    expect(html).not.toContain("BeatCard-board");
    expect(html).toContain("Open the beat");
    expect(html).toContain('aria-label="Delta the cat, napping"');
  });

  test("a board with no waves draws no right column", () => {
    const html = body(<BeatCard {...props} board={{ ...props.board, waves: [] }} />);
    expect(html).not.toContain("BeatCard-board");
  });

  test("one mascot, and its name is the beat's h3", () => {
    const html = body(<BeatCard {...props} />);
    expect(html.match(/class="Mascot"/g)?.length).toBe(1);
    expect(html).toContain('<h3 class="BeatCard-name">');
  });

  test("its states", () => {
    expect(Object.keys(cardStates.states)).toEqual([
      "default",
      "noBoard",
      "oneWave",
      "long",
      "zh",
      "ja",
      "noBoardZh",
      "noBoardJa",
    ]);
  });
});
