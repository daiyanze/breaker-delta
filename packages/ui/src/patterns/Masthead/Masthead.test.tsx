/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { SettingsSchema } from "@bd/contracts";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import mastheadStates from "./Masthead.states.tsx";
import { Masthead, type MastheadProps } from "./Masthead.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

function state(name: string): MastheadProps {
  const props = mastheadStates.states[name];
  if (props === undefined) throw new Error(`the ${name} state`);
  return props;
}

describe("masthead", () => {
  test("one link home holds the mark and the wordmark; the mark is decorative", () => {
    const html = body(<Masthead {...state("default")} />);
    expect(html).toStartWith(
      '<div class="Masthead"><div class="Masthead-row"><div class="Masthead-title"><a class="Masthead-home" href="/"><svg class="Masthead-mark" viewBox="0 0 512 512" aria-hidden="true">',
    );
    expect(html).toContain('</svg><span class="Masthead-name">Breaker Delta</span></a>');
    expect(html.match(/class="Masthead-home"/g)?.length).toBe(1);
    expect(html).not.toContain("<h1");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("style=");
  });

  test("the Chinese and Japanese names sit beside the wordmark in the same link, the Japanese with its reading (issue 147)", () => {
    const zh = body(<Masthead {...state("zh")} />);
    expect(zh).toContain(
      '<span class="Masthead-name">Breaker Delta</span><span class="Masthead-local">浪尖</span></a>',
    );
    const ja = body(<Masthead {...state("ja")} />);
    expect(ja).toContain(
      '<span class="Masthead-name">Breaker Delta</span><span class="Masthead-local"><ruby>波頭<rt>なみがしら</rt></ruby></span></a>',
    );
    // English has none: the wordmark is the name, and it is never translated.
    expect(body(<Masthead {...state("default")} />)).not.toContain("Masthead-local");
    expect(state("zh").name).toBe("Breaker Delta");
    expect(state("ja").name).toBe("Breaker Delta");
  });

  test("on the front page the wordmark is the page's heading", () => {
    const html = body(<Masthead {...state("default")} heading />);
    expect(html).toContain('<h1 class="Masthead-title"><a class="Masthead-home" href="/">');
    expect(html).toContain("Breaker Delta</span></a></h1>");
  });

  test("the navigation and the phone list hold the same links, the current page marked in each", () => {
    const html = body(<Masthead {...state("current")} />);
    expect(html).toContain('<nav class="Masthead-nav" aria-label="Main">');
    expect(html).toContain(
      '<a class="Masthead-link" href="/record" aria-current="page">Track record</a>',
    );
    expect(html).toContain(
      '<a class="Masthead-item" href="/record" aria-current="page">Track record</a>',
    );
    expect(html).toContain('<a class="Masthead-link" href="/">Front page</a>');
    expect(html.match(/aria-current/g)?.length).toBe(2);
    expect(html.match(/class="Masthead-link"/g)?.length).toBe(6);
    expect(html.match(/class="Masthead-item"/g)?.length).toBe(6);
  });

  test("on phones the links are in a disclosure, closed unless told to start open", () => {
    expect(body(<Masthead {...state("default")} />)).toContain(
      '<details class="Masthead-sections" data-menu><summary class="Masthead-button">Sections<svg',
    );
    expect(body(<Masthead {...state("open")} />)).toContain(
      '<details class="Masthead-sections" data-menu open>',
    );
  });

  test("the tools row is there only when the page gives tools", () => {
    expect(body(<Masthead {...state("default")} />)).not.toContain("Masthead-tools");
    const html = body(<Masthead {...state("tools")} />);
    expect(html).toStartWith(
      '<div class="Masthead"><div class="Masthead-tools"><div class="LanguageMenu">',
    );
    expect(html).toContain('<bd-island name="ThemeSwitch"');
  });

  test("the wave and the boat are hidden from assistive technology", () => {
    const html = body(<Masthead {...state("default")} />);
    expect(html).toContain(
      '<div class="Masthead-wave" aria-hidden="true"><svg class="Masthead-sea"',
    );
    expect(html).toContain('<path class="Masthead-swell" d="M-240,34 q15,-8 30,0 t30,0');
  });

  test("the wave reaches past the widest page plus its drift, so it never shows an end", () => {
    const d = /class="Masthead-swell" d="([^"]+)"/.exec(
      body(<Masthead {...state("default")} />),
    )?.[1];
    const periods = (d?.match(/ q15,-8 30,0 t30,0/g) ?? []).length;
    // From x = -240, 60 a period: past the 1280 view box after drifting 240.
    expect(-240 + periods * 60).toBeGreaterThanOrEqual(1280 + 240);
  });

  test("the name state is as long as the settings let a site name be", () => {
    const { name } = state("name");
    expect(SettingsSchema.parse({ siteName: name }).siteName).toBe(name);
    expect(SettingsSchema.safeParse({ siteName: `${name}!` }).success).toBe(false);
  });

  test("text is text", () => {
    const html = body(
      <Masthead
        home="/?a=1&b=2"
        name="<b>"
        navLabel={'"x'}
        sectionsLabel="<i>"
        links={[{ href: "/", label: "<u>", current: true }]}
      />,
    );
    expect(html).toContain('href="/?a=1&amp;b=2"');
    expect(html).toContain('<span class="Masthead-name">&lt;b></span>');
    expect(html).toContain('aria-label="&quot;x"');
    expect(html).toContain(">&lt;i><svg");
    expect(html).toContain(">&lt;u></a>");
  });

  test("a one-row masthead with no sections draws no navigation and no divider (docs)", () => {
    const html = body(<Masthead {...state("barNoLinks")} />);
    expect(html).not.toContain("Masthead-nav");
    expect(html).not.toContain("Masthead-divider");
    expect(html).toContain('<div class="Masthead-end"><div class="Masthead-tools">');
  });

  test("its states: default, current, tagline, open, tools, long, name, zh, ja, the compact ones, the one-row ones, and the beat menu's", () => {
    expect(Object.keys(mastheadStates.states)).toEqual([
      "default",
      "current",
      "tagline",
      "open",
      "tools",
      "long",
      "name",
      "zh",
      "ja",
      "compact",
      "compactOpen",
      "compactZh",
      "compactJa",
      "bar",
      "barNoLinks",
      "barTagline",
      "barEdition",
      "barEditionNone",
      "barEditionZh",
      "barLong",
      "barZh",
      "barJa",
      "barBeats",
      "beats",
      "beatsOpen",
      "beatsLong",
      "beatsNoneHere",
      "beatsZh",
      "beatsJa",
    ]);
    for (const name of Object.keys(mastheadStates.states)) {
      const props = state(name);
      // The landing page's sections are anchors on one page: none is current.
      // The docs' masthead lists no sections at all.
      const current = props.compact === true || props.links.length === 0 ? 0 : 1;
      expect(props.links.filter((l) => l.current === true)).toHaveLength(current);
    }
  });
});
// Its stylesheet's rules: `src/styles/masthead.test.ts`.

describe("the one-row masthead of the site's pages (front page redesign, 2026-12)", () => {
  test("one box after the wordmark holds the navigation and the action; no disclosure, no wave band", () => {
    const html = body(<Masthead {...state("bar")} />);
    expect(html).toStartWith(
      '<div class="Masthead" data-compact data-bar><div class="Masthead-row">',
    );
    expect(html).toContain(
      '<div class="Masthead-end"><nav class="Masthead-nav" aria-label="Main"><a class="Masthead-link" href="/" aria-current="page">Front page</a>',
    );
    expect(html).toContain(
      '</nav><a class="Masthead-action" href="#subscribe">Subscribe</a></div></div></div>',
    );
    expect(html.match(/<nav /g)?.length).toBe(1);
    expect(html).not.toContain("Masthead-sections");
    expect(html).not.toContain("Masthead-wave");
    expect(html).not.toContain("<details");
  });

  test("the front page's: the wordmark is the heading and its line stays under the row", () => {
    const html = body(<Masthead {...state("barTagline")} />);
    expect(html).toContain('<h1 class="Masthead-title">');
    expect(html).toEndWith(
      '<p class="Masthead-tagline">News that independent sources agree on, checked again later in public.</p></div>',
    );
  });

  test("with tools, they come between the navigation and the action", () => {
    const html = body(<Masthead {...state("bar")} tools={<span>T</span>} />);
    expect(html).toContain(
      '</nav><span class="Masthead-divider" aria-hidden="true"></span><div class="Masthead-tools"><span>T</span></div><a class="Masthead-action"',
    );
  });

  test("without an action, none is drawn; the compact masthead takes one too", () => {
    const { action: _, ...rest } = state("bar");
    expect(body(<Masthead {...rest} />)).not.toContain("Masthead-action");
    const compact = body(<Masthead {...state("compact")} action={{ href: "/x", label: "Go" }} />);
    expect(compact).toContain('<a class="Masthead-action" href="/x">Go</a></div>');
    expect(compact).toContain("Masthead-sections");
    expect(compact).not.toContain("Masthead-wave");
    expect(compact).not.toContain("Masthead-boat");
  });

  test("the beat menu sits between the wordmark and the box", () => {
    const html = body(<Masthead {...state("barBeats")} />);
    expect(html.indexOf('<details class="Masthead-beats"')).toBeLessThan(
      html.indexOf('<div class="Masthead-end">'),
    );
  });
});

describe("the beat menu (issue 491)", () => {
  test("left out, nothing of it is drawn", () => {
    expect(body(<Masthead {...state("default")} />)).not.toContain("Masthead-beat");
  });

  test("a drop-down after the wordmark: the button names this site's beat, which is marked", () => {
    const html = body(<Masthead {...state("beatsOpen")} />);
    const title = html.indexOf("</a></div>");
    const menu = html.indexOf('<details class="Masthead-beats" data-menu open>');
    expect(menu).toBeGreaterThan(title);
    expect(html).toContain(
      '<summary class="Masthead-beat-button" aria-label="Beat: AI and tech">AI and tech<svg',
    );
    expect(html).toContain(
      '<a class="Masthead-beat" href="https://ai-tech.example.org" aria-current="true"><span class="Masthead-beat-name">AI and tech</span><span class="Masthead-beat-line">You are here</span></a>',
    );
    expect(html).toContain(
      '<a class="Masthead-beat" href="https://sea.example.org"><span class="Masthead-beat-name">The sea</span>',
    );
    expect(html).toContain(
      '<a class="Masthead-beat-all" href="https://breakerdelta.com">All beats at breakerdelta.com</a>',
    );
  });

  test("with no beat marked, the button says the heading", () => {
    const html = body(<Masthead {...state("beatsNoneHere")} />);
    expect(html).toContain('aria-label="Beats">Beats<svg');
    expect(html).not.toContain('aria-current="true"><span class="Masthead-beat-name">');
  });
});
