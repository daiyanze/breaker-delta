/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import rankingStates from "./Ranking.states.tsx";
import { Ranking, type RankingProps } from "./Ranking.tsx";

const html = (p: RankingProps) => renderDocument(<Ranking {...p} />).replace("<!doctype html>", "");

function state(name: string): RankingProps {
  const props = rankingStates.states[name];
  if (props === undefined) throw new Error(`no state ${name}`);
  return props;
}

const count = (text: string, part: string) => text.split(part).length - 1;

describe("the front page's ranking block (owner, 2026-12-19)", () => {
  test("a named section with its heading, its note and the link to the whole ranking", () => {
    const out = html(state("default"));
    expect(out).toStartWith(
      '<section class="Ranking" aria-label="Wave ranking"><div class="Ranking-head">' +
        '<h2 class="Ranking-title">Wave ranking</h2>' +
        '<p class="Ranking-note">By wave height, the ten tallest of 27 waves.</p>' +
        '<a class="Ranking-all" href="/waves">See the whole ranking</a></div><ol class="Ranking-list">',
    );
  });

  test("one row per wave, in the order given: the whole row is the link, the list gives the rank", () => {
    const out = html(state("default"));
    expect(count(out, '<a class="Ranking-row"')).toBe(10);
    expect(out).toContain(
      '<li><a class="Ranking-row" href="/topic/chipmaker-ceo"><span class="Ranking-rank" aria-hidden="true">1</span>',
    );
    expect(out.indexOf("/topic/ag-sues-agents")).toBeLessThan(
      out.indexOf("/topic/six-banks-offline"),
    );
  });

  test("the bar's length is the row's share, as a picture's attribute and never a style", () => {
    const out = html(state("default"));
    expect(out).toContain('<rect width="100" height="1">');
    expect(out).toContain('<rect width="41" height="1">');
    expect(out).not.toContain("style=");
    const over = html({
      ...state("one"),
      rows: state("one").rows.map((r) => ({ ...r, share: 180.4 })),
    });
    expect(over).toContain('<rect width="100" height="1">');
    const under = html({
      ...state("one"),
      rows: state("one").rows.map((r) => ({ ...r, share: -3 })),
    });
    expect(under).toContain('<rect width="0" height="1">');
  });

  test("a wave formed today has a marked number; the title carries its own language", () => {
    const out = html(state("zh"));
    expect(out).toContain('<span class="Ranking-number">196</span>');
    expect(out).toContain('<span class="Ranking-number" data-new="true">181</span>');
    expect(out).toContain('<span class="Ranking-name" lang="zh-Hans">');
  });

  test("a report's links come in order at the heading's end; with none and no whole ranking, no link", () => {
    const out = html(state("report"));
    expect(out).toContain(
      '</p><a class="Ranking-all" href="/reports/weekly/2026-11-09">Earlier: Nov 9 to 15</a>' +
        '<a class="Ranking-all" href="/reports/weekly/2026-11-23">Later: Nov 23 to 29</a></div>',
    );
    const { links: _links, ...bare } = state("report");
    expect(html(bare)).not.toContain("Ranking-all");
  });

  test("text is rendered as text", () => {
    const out = html({
      ...state("one"),
      rows: [
        {
          ...(state("one").rows[0] as RankingProps["rows"][0]),
          title: { text: "<b>x</b>", lang: "en" },
        },
      ],
    });
    expect(out).toContain("&lt;b>x&lt;/b>");
  });
});
