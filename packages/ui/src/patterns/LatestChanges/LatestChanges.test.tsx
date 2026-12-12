/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import latestStates from "./LatestChanges.states.tsx";
import { LatestChanges, type LatestChangesProps } from "./LatestChanges.tsx";

const html = (p: LatestChangesProps) =>
  renderDocument(<LatestChanges {...p} />).replace("<!doctype html>", "");

function state(name: string): LatestChangesProps {
  const props = latestStates.states[name];
  if (props === undefined) throw new Error(`no state ${name}`);
  return props;
}

describe("just changed (front page redesign, 2026-12)", () => {
  test("a section named by its heading, one change row per change in order, then the link", () => {
    const out = html(state("default"));
    expect(out).toStartWith(
      '<section class="LatestChanges" aria-labelledby="latest-default-name">' +
        '<h2 id="latest-default-name" class="LatestChanges-name">Just changed</h2>' +
        '<ol class="LatestChanges-list"><li class="LatestChanges-item"><div class="ChangeRow" data-kind="wave_formed">',
    );
    const kinds = [...out.matchAll(/<div class="ChangeRow" data-kind="(\w+)">/g)].map((m) => m[1]);
    expect(kinds).toEqual([
      "wave_formed",
      "wave_rising",
      "summary_updated",
      "verdict",
      "went_flat",
    ]);
    expect(out).toEndWith(
      '</ol><a class="LatestChanges-all" href="/changes">See every change</a></section>',
    );
  });

  test("each row's title links to its topic and keeps its own language", () => {
    const out = html(state("zh"));
    expect(out).toContain('<a class="ChangeRow-title" href="/topic/open-weights" lang="zh">');
  });

  test("its states", () => {
    expect(Object.keys(latestStates.states)).toEqual(["default", "one", "long", "zh", "ja"]);
    for (const props of Object.values(latestStates.states)) {
      expect(html(props).match(/<li class="LatestChanges-item">/g)).toHaveLength(props.rows.length);
    }
  });
});
