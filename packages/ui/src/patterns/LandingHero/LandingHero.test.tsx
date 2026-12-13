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
      '<p class="LandingHero-tagline"><span class="LandingHero-tag">News, measured as waves</span></p>',
      '<h1 class="LandingHero-title">Catch waves &lt;before> they break.</h1>',
      '<p class="LandingHero-intro">One source is an echo.</p>',
      '<a class="Button" href="https://beat.example.org/?a=1&amp;b=2" data-variant="solid">Open the beat</a>',
      '<a class="Button" href="#how">How a wave forms</a>',
    ].map((part) => html.indexOf(part));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  test("the scene is named once for assistive technology, and so is the gull; the drawings themselves are hidden", () => {
    const html = body(<LandingHero {...props} />);
    expect(html).toContain('<div class="LandingHero-island" role="img" aria-label="A lighthouse">');
    expect(html).toContain(
      '<div class="LandingHero-flight" role="img" aria-label="Breaker the gull">',
    );
    expect(html).toContain(
      '<svg class="LandingHero-scene" viewBox="-430 -360 840 590" aria-hidden="true">',
    );
    expect(html.match(/role="img"/g)).toHaveLength(2);
    // The water, the scene and every mascot: decoration.
    expect(html.match(/<svg /g)?.length).toBe(html.match(/<svg [^>]*aria-hidden="true"/g)?.length);
  });

  test("Breaker twice, out with the letter and back without; Delta is the newsstand's cat, an island", () => {
    const html = body(<LandingHero {...props} />);
    const out = html.indexOf('class="LandingHero-pass LandingHero-out"');
    const back = html.indexOf('class="LandingHero-pass LandingHero-back"');
    expect(out).toBeGreaterThan(-1);
    expect(back).toBeGreaterThan(out);
    expect(html.slice(out, back)).toContain('data-mascot="breaker" data-pose="letter"');
    expect(html.slice(back)).toContain('data-mascot="breaker" data-pose="flying"');
    expect(html.match(/data-mascot="breaker"/g)).toHaveLength(2);
    const perch = html.slice(html.indexOf('<div class="LandingHero-perch">'));
    expect(perch).toContain('class="NewsstandCat" data-state="asleep" aria-hidden="true"');
    expect(perch).toContain('<bd-island name="NewsstandCat"');
  });

  test("the sea layer comes before the copy and holds no link; the cat's box comes after it", () => {
    const html = body(<LandingHero {...props} />);
    const sea = html.indexOf('<div class="LandingHero-sea">');
    const copy = html.indexOf('<div class="LandingHero-column page">');
    const perch = html.indexOf('<div class="LandingHero-perch">');
    expect(sea).toBeGreaterThan(-1);
    expect(sea).toBeLessThan(copy);
    expect(copy).toBeLessThan(perch);
    expect(html.slice(sea, copy)).not.toContain("<a ");
  });

  test("the drawing has no text and no colour of its own: every shape is painted by class", () => {
    const html = body(<LandingHero {...props} />);
    const scene = html.slice(html.indexOf('<svg class="LandingHero-scene"'));
    const drawing = scene.slice(0, scene.indexOf("</svg>"));
    expect(drawing).not.toContain("<text");
    expect(drawing).not.toMatch(/(fill|stroke)="/);
    expect(drawing).not.toContain("#");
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
