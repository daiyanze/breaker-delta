/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import mosaicStates from "./Mosaic.states.tsx";
import { MOSAIC_TILES, Mosaic, type MosaicProps } from "./Mosaic.tsx";

const html = (p: MosaicProps) => renderDocument(<Mosaic {...p} />).replace("<!doctype html>", "");

function state(name: string): MosaicProps {
  const props = mosaicStates.states[name];
  if (props === undefined) throw new Error(`no state ${name}`);
  return props;
}

const count = (text: string, part: string) => text.split(part).length - 1;

describe("the front page's mosaic (owner, 2026-12-19)", () => {
  test("a named section; the lead is its first heading, with the flag, the kicker and the height on the sun", () => {
    const out = html(state("default"));
    expect(out).toStartWith(
      '<section class="Mosaic" aria-label="Front page"><div class="Mosaic-grid" data-subscribe="true">' +
        '<article class="Mosaic-lead" data-tone="up"><p class="Mosaic-kicker">' +
        '<strong class="Mosaic-flag">Lead</strong><span>Tallest wave of the 14:00 edition</span></p>' +
        '<h2 class="Mosaic-lead-title"><a class="Mosaic-link" href="/topic/chipmaker-ceo" lang="en">',
    );
    expect(out).toContain(
      '<p class="Mosaic-sun"><span class="Mosaic-sun-number">196</span>' +
        '<span class="Mosaic-sun-note">Wave height, up 63% in 24 hours</span></p>',
    );
    expect(count(out, "<h2")).toBe(1);
  });

  test("ten tiles at most, in the order given: five wide with their line of sources, then single ones", () => {
    const base = state("default");
    const extra = { ...base, stories: [...base.stories, ...base.stories] };
    const out = html(extra);
    expect(count(out, '<a class="Mosaic-link"')).toBe(MOSAIC_TILES);
    expect(count(out, 'data-size="wide"')).toBe(5);
    expect(count(out, 'data-size="single"')).toBe(4);
    expect(count(out, '<p class="Mosaic-meta">')).toBe(5);
    const hrefs = [...out.matchAll(/<a class="Mosaic-link" href="([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs.slice(1)).toEqual(base.stories.map((s) => s.href));
  });

  test("a tile's ground is its tone; a wave formed today has a red number", () => {
    const out = html(state("default"));
    expect(out).toContain(
      '<article class="Mosaic-tile" data-size="wide" data-tone="new" data-top="true">' +
        '<p class="Mosaic-figures"><span class="Mosaic-number" data-new="true">181</span>' +
        '<span class="Mosaic-delta">New</span></p>',
    );
    expect(out).toContain(
      'data-tone="fading"><p class="Mosaic-figures"><span class="Mosaic-number">124</span>' +
        '<span class="Mosaic-delta">Down 22%</span></p>',
    );
    expect(html(state("newLead"))).toContain('<article class="Mosaic-lead" data-tone="new">');
  });

  test("two tiles that are not waves: the form with Breaker, and the editions with Delta on a pile of papers", () => {
    const out = html(state("default"));
    expect(out).toContain('<div class="Mosaic-subscribe"><bd-island name="SubscribeForm"');
    expect(out).toContain('aria-label="Breaker the gull, carrying a letter"');
    expect(out).toContain(
      '<div class="Mosaic-editions"><h3 class="Mosaic-editions-title">Earlier editions</h3>' +
        '<ul class="Mosaic-papers"><li><a class="Mosaic-paper" href="/edition/20261119T0400" ' +
        'aria-label="Open the 13:00 edition, 15 up">13:00</a></li>',
    );
    expect(out).toContain('<bd-island name="NextEdition"');
    expect(out).toContain(
      '<div class="Mosaic-cat" aria-hidden="true"><svg class="Mascot" viewBox="',
    );
    expect(count(out, 'data-mascot="delta"')).toBe(1);
  });

  test("a site that sends no email has no form; a first run has no editions tile and no list", () => {
    const noMail = html(state("noMail"));
    expect(noMail).not.toContain("Mosaic-subscribe");
    expect(noMail).toContain('<div class="Mosaic-grid"><article');
    const first = html(state("first"));
    expect(first).not.toContain("Mosaic-editions");
    expect(first).not.toContain("Mosaic-more");
    expect(first).not.toContain("Mosaic-tile");
  });

  test("the waves after the tiles: a list whose rows are links, with the link to the whole ranking", () => {
    const out = html(state("default"));
    expect(out).toContain(
      '<div class="Mosaic-more"><div class="Mosaic-more-head"><h3 class="Mosaic-more-title">8 more waves</h3>' +
        '<p class="Mosaic-more-note">By height, from rank 11.</p>' +
        '<a class="Mosaic-all" href="/waves">The whole ranking</a></div>',
    );
    expect(count(out, '<a class="Mosaic-row"')).toBe(8);
    expect(out).toContain(
      '<a class="Mosaic-row" href="/topic/robotaxi-two-cities"><span class="Mosaic-row-number" data-new="true">63</span>',
    );
  });

  test("text is text: markup in a headline is escaped", () => {
    const base = state("default");
    const out = html({
      ...base,
      lead: { ...base.lead, title: { text: "<img src=x onerror=alert(1)>", lang: "en" } },
    });
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;img src=x onerror=alert(1)>");
  });
});
