/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import boxStates from "./NewsBox.states.tsx";
import { NewsBox, type NewsBoxProps } from "./NewsBox.tsx";

const html = (p: NewsBoxProps) => renderDocument(<NewsBox {...p} />).replace("<!doctype html>", "");

function state(name: string): NewsBoxProps {
  const props = boxStates.states[name];
  if (props === undefined) throw new Error(`no state ${name}`);
  return props;
}

describe("the newspaper box (front page redesign, 2026-12)", () => {
  test("a named section: the napping cat as decoration, the sign, then the window with the edition", () => {
    const out = html(state("default"));
    expect(out).toStartWith(
      '<section class="NewsBox" aria-label="Newspaper box"><div class="NewsBox-cat">' +
        '<svg class="Mascot" viewBox="',
    );
    expect(out).toContain('data-mascot="delta" data-pose="napping" aria-hidden="true">');
    expect(out).toContain(
      '<div class="NewsBox-box"><p class="NewsBox-sign">Self-service papers</p>' +
        '<div class="NewsBox-window"><h2 class="NewsBox-title">The 14:00 edition</h2>' +
        '<p class="NewsBox-headline" lang="en">Chipmaker’s board rules out founder’s return as CEO</p>' +
        '<p class="NewsBox-facts">Sea state: choppy. 16 waves up, 5 new today.</p></div>',
    );
  });

  test("the slot is the subscribe form, with Breaker carrying a letter", () => {
    const out = html(state("default"));
    expect(out).toContain('<div class="NewsBox-slot"><bd-island name="SubscribeForm"');
    expect(out).toContain('action="/subscribe"');
    expect(out).toContain('aria-label="Breaker the gull, carrying a letter"');
  });

  test("a site that sends no email has no slot and no form", () => {
    const out = html(state("noMail"));
    expect(out).not.toContain("NewsBox-slot");
    expect(out).not.toContain("<form");
  });

  test("the rack: the papers newest first, the next edition, then the link to the newsstand", () => {
    const out = html(state("default"));
    const papers = [
      ...out.matchAll(/<li class="NewsBox-paper"><a class="EditionPaper" href="([^"]+)"/g),
    ];
    expect(papers.map((m) => m[1])).toEqual([
      "/edition/20261119T0400",
      "/edition/20261119T0300",
      "/edition/20261119T0200",
    ]);
    expect(out).toContain('<ol class="NewsBox-papers" aria-label="The latest editions">');
    expect(out.indexOf('<bd-island name="NextEdition"')).toBeGreaterThan(
      out.indexOf("NewsBox-papers"),
    );
    expect(out).toEndWith(
      '<a class="NewsBox-earlier" href="#newsstand">Earlier editions</a></div></div></section>',
    );
  });

  test("an older edition: the way back in the window, and its paper marked", () => {
    const out = html(state("older"));
    expect(out).toContain('<a class="NewsBox-back" href="/">Back to the latest edition</a></div>');
    expect(out.match(/aria-current="true"/g)).toHaveLength(1);
    expect(html(state("default"))).not.toContain("NewsBox-back");
  });

  test("no wave up: no headline; no earlier run: an empty rack keeps the next edition", () => {
    const out = html(state("first"));
    expect(out).not.toContain("NewsBox-headline");
    expect(out).not.toContain('NewsBox-paper"');
    expect(out).toContain('<bd-island name="NextEdition"');
  });

  test("its states", () => {
    expect(Object.keys(boxStates.states)).toEqual([
      "default",
      "sent",
      "older",
      "noMail",
      "first",
      "long",
      "zh",
      "ja",
    ]);
    for (const props of Object.values(boxStates.states)) {
      expect(html(props)).toStartWith('<section class="NewsBox"');
    }
  });
});
