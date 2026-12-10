/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import heroStates from "./LandingHero.states.tsx";
import { LandingHero } from "./LandingHero.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const props = {
  tagline: "News, measured as waves",
  title: "Catch waves <before> they break.",
  intro: "One source is an echo.",
  primary: { href: "https://beat.example.org/?a=1&b=2", label: "Open the beat" },
  secondary: { href: "#how", label: "How a wave forms" },
  pictureLabel: "A lighthouse",
  gullLabel: "Breaker the gull",
};

describe("the landing page's first screen (issue 484)", () => {
  test("the title is the page's h1, after the tagline, then the intro and two buttons", () => {
    const html = body(<LandingHero {...props} />);
    const order = [
      '<p class="LandingHero-tagline">News, measured as waves</p>',
      '<h1 class="LandingHero-title">Catch waves &lt;before> they break.</h1>',
      '<p class="LandingHero-intro">One source is an echo.</p>',
      '<a class="Button" href="https://beat.example.org/?a=1&amp;b=2" data-variant="solid">Open the beat</a>',
      '<a class="Button" href="#how">How a wave forms</a>',
    ].map((part) => html.indexOf(part));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  test("one mascot, Breaker standing, and the picture, each named for assistive technology", () => {
    const html = body(<LandingHero {...props} />);
    expect(html.match(/class="Mascot"/g)).toHaveLength(1);
    expect(html).toContain(
      'data-mascot="breaker" data-pose="standing" role="img" aria-label="Breaker the gull"',
    );
    expect(html).toContain(
      'class="LandingHero-picture" viewBox="0 0 512 512" role="img" aria-label="A lighthouse"',
    );
  });

  test("it is one section: no masthead of its own, so the page keeps its header outside <main>", () => {
    const html = body(<LandingHero {...props} />);
    expect(html.startsWith('<section class="LandingHero">')).toBe(true);
    expect(html).not.toContain("Masthead");
    expect(html).not.toContain("<main");
  });

  test("its states: default, long, zh, ja", () => {
    expect(Object.keys(heroStates.states)).toEqual(["default", "long", "zh", "ja"]);
  });
});
