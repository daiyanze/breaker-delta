/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import reportsStates from "./Reports.states.tsx";
import { REPORT_LINES, Reports, type ReportsProps } from "./Reports.tsx";

const html = (p: ReportsProps) => renderDocument(<Reports {...p} />).replace("<!doctype html>", "");

function state(name: string): ReportsProps {
  const props = reportsStates.states[name];
  if (props === undefined) throw new Error(`no state ${name}`);
  return props;
}

const count = (text: string, part: string) => text.split(part).length - 1;

describe("the front page's reports block (owner, 2026-12-19)", () => {
  test("a named section with its heading and its note", () => {
    expect(html(state("default"))).toStartWith(
      '<section class="Reports" aria-label="Daily, weekly, monthly"><div class="Reports-head">' +
        '<h2 class="Reports-title">Daily, weekly, monthly</h2>' +
        '<p class="Reports-note">No time to look every hour? Read these three.</p></div>' +
        '<ul class="Reports-grid">',
    );
  });

  test("one tile per report, in the order given: its name, its period, its tallest wave, one link", () => {
    const out = html(state("default"));
    expect(count(out, '<li class="Reports-tile"')).toBe(3);
    expect(out).toContain(
      '<li class="Reports-tile" data-kind="daily"><p class="Reports-kind">' +
        '<strong class="Reports-name">Daily</strong>' +
        '<span class="Reports-period">Thursday, Nov 19</span></p><h3 class="Reports-lead">' +
        '<span class="Reports-lead-title" lang="en">',
    );
    expect(out).toContain(
      '<p class="Reports-figures">16 waves so far, 9 new today</p>' +
        '<a class="Reports-link" href="/reports/daily/2026-11-19">Read today\'s report</a></li>',
    );
    expect(count(out, "<a ")).toBe(3);
    expect(out.indexOf('data-kind="daily"')).toBeLessThan(out.indexOf('data-kind="weekly"'));
  });

  test("at most three waves under the headline; a wave formed in the period has a marked number", () => {
    const base = state("default");
    const many = {
      ...base,
      tiles: base.tiles.map((t) => ({ ...t, waves: [...t.waves, ...t.waves] })),
    };
    expect(count(html(many), '<li class="Reports-line"')).toBe(3 * REPORT_LINES);
    const out = html(base);
    expect(out).toContain('<span class="Reports-number">196</span>');
    expect(out).toContain('<span class="Reports-line-number" data-new="true">181</span>');
    expect(count(html(state("few")), '<ol class="Reports-lines">')).toBe(0);
  });

  test("text is rendered as text, with no style attribute", () => {
    const out = html({ ...state("one"), note: "<b>x</b>" });
    expect(out).toContain("&lt;b>x&lt;/b>");
    expect(out).not.toContain("style=");
  });
});
