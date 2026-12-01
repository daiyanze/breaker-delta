/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import { TOPIC } from "../../tokens/index.ts";
import topicHeaderStates from "./TopicHeader.states.tsx";
import { MAX_DOTS, TopicHeader, type TopicHeaderProps } from "./TopicHeader.tsx";

// Its styles and their tests: `packages/ui/src/styles/topic-header.test.ts`.

const base = topicHeaderStates.states.default as TopicHeaderProps;
/** The default state with `over` in it; a prop set to `undefined` is left out. */
const html = (over: { [K in keyof TopicHeaderProps]?: TopicHeaderProps[K] | undefined } = {}) =>
  renderDocument(<TopicHeader {...({ ...base, ...over } as TopicHeaderProps)} />).replace(
    "<!doctype html>",
    "",
  );
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

describe("the topic header", () => {
  test("a section named by its headline: the page's one h1, in its own language", () => {
    const out = html({ title: { lang: "ja", text: "見出し" } });
    expect(out).toStartWith('<section class="TopicHeader" aria-labelledby="topic-title">');
    expect(out).toContain('<h1 id="topic-title" class="TopicHeader-title" lang="ja">見出し</h1>');
    expect(count(out, /<h1/g)).toBe(1);
  });

  test("one line: the breadcrumb, then both buttons in one group", () => {
    const out = html();
    expect(out).toContain(
      '<div class="TopicHeader-top"><nav class="TopicHeader-crumbs" aria-label="Breadcrumb"><a class="TopicHeader-home" href="/">Front page</a><span aria-hidden="true">/</span><span class="TopicHeader-here" aria-current="page">Founder CEO ousted</span></nav><div class="TopicHeader-actions"><bd-island name="CopyLink"',
    );
    expect(out).toContain(
      '</bd-island><a class="Button" href="/api/v1/topics/chipmaker-board-founder-ceo" data-variant="secondary">Get the JSON</a></div></div>',
    );
  });

  test("without a short name the breadcrumb is the link alone", () => {
    expect(html({ here: undefined })).toContain(">Front page</a></nav>");
  });

  test("the kicker, the stack, the rounded height and the change; each left out when not given", () => {
    const out = html({ height: 195.6 });
    expect(out).toContain('<p class="TopicHeader-kicker">Tallest wave right now</p><h1');
    expect(out).toContain('<svg class="EchoStack"');
    expect(out).toContain(
      '<data class="TopicHeader-number" value="195.6">196</data><strong class="TopicHeader-delta">Up 63% in 24 hours.</strong>',
    );
    const bare = html({ kicker: undefined, delta: undefined });
    expect(bare).not.toContain("TopicHeader-kicker");
    expect(bare).not.toContain("TopicHeader-delta");
  });

  test("a wave going out is marked on its headline", () => {
    expect(html()).not.toContain("TopicHeader-fading");
    expect(html({ fading: true })).toContain('class="TopicHeader-title TopicHeader-fading"');
  });

  test("text is text", () => {
    const out = html({ title: { lang: "en", text: "<img src=x>" }, here: "<b>" });
    expect(out).not.toContain("<img");
    expect(out).not.toContain("<b>");
  });
});

describe("the strip", () => {
  test("four cells, two lines each", () => {
    for (const props of Object.values(topicHeaderStates.states)) {
      const out = renderDocument(<TopicHeader {...props} />);
      expect(count(out, /<li class="TopicHeader-cell"><strong class="TopicHeader-main">/g)).toBe(4);
      expect(count(out, /<\/strong><span class="TopicHeader-note">/g)).toBe(4);
    }
  });

  test("a note shows everywhere, unless a short one or dots take its place on phones", () => {
    const out = html();
    expect(out).toContain(
      '<span class="TopicHeader-note"><span class="TopicHeader-long">of 16 on the front page</span><span class="TopicHeader-short">of 16</span></span>',
    );
    expect(out).toContain('</span><span class="TopicHeader-long">independent</span></span>');
    expect(out).toContain('<span class="TopicHeader-note"><span>fetched so far</span></span>');
  });

  test("a dot per source: solid where the story started, then rings, read out as one", () => {
    const out = html();
    expect(out).toContain(
      '<span class="TopicHeader-dots" role="img" aria-label="2 where it started, 4 that picked it up">',
    );
    expect(count(out, /<span class="TopicHeader-dot">/g)).toBe(2);
    expect(count(out, /<span class="TopicHeader-dot TopicHeader-ring">/g)).toBe(4);
  });

  test("up to MAX_DOTS sources have dots; more have none, and the note shows on phones", () => {
    const [rank, sources, echoes, since] = base.cells;
    const cells = (pickup: number): TopicHeaderProps["cells"] => [
      rank,
      { ...sources, dots: { origin: 1, pickup, label: "x" } },
      echoes,
      since,
    ];
    expect(count(html({ cells: cells(MAX_DOTS - 1) }), /"TopicHeader-dot[ "]/g)).toBe(MAX_DOTS);
    const more = html({ cells: cells(MAX_DOTS) });
    expect(more).not.toContain("TopicHeader-dot");
    expect(more).toContain('<span class="TopicHeader-note"><span>independent</span></span>');
  });

  test("MAX_DOTS is the most that fit half of a 320px phone, less the cell's inner margin", () => {
    const dot = Number.parseFloat(TOPIC.dot);
    const width = (n: number) => n * dot + (n - 1) * 4;
    const room = (320 - 2 * 20) / 2 - 8;
    expect(width(MAX_DOTS)).toBeLessThanOrEqual(room);
    expect(width(MAX_DOTS + 1)).toBeGreaterThan(room);
  });

  test("the catalog states", () => {
    expect(Object.keys(topicHeaderStates.states)).toEqual([
      "default",
      "fading",
      "flat",
      "many",
      "save",
      "long",
      "zh",
      "ja",
    ]);
  });
});
