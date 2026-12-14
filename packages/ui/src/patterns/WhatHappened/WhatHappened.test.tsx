/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import whatHappenedStates from "./WhatHappened.states.tsx";
import { WhatHappened, type WhatHappenedProps } from "./WhatHappened.tsx";

// Its styles and their tests: `packages/ui/src/styles/what-happened.test.ts`.

const all = whatHappenedStates.states as Readonly<Record<string, WhatHappenedProps>>;
const render = (props: WhatHappenedProps) =>
  renderDocument(<WhatHappened {...props} />).replace("<!doctype html>", "");
function html(state: string): string {
  const props = all[state];
  if (props === undefined) throw new Error(state);
  return render(props);
}

describe("what happened", () => {
  test("a news image stands in the rail, over the links to the other languages (ADR 0031)", () => {
    const out = html("image");
    const rail = out.indexOf('<div class="WhatHappened-rail"><figure class="NewsImage">');
    expect(rail).toBeGreaterThan(-1);
    expect(out.indexOf('class="WhatHappened-also"')).toBeGreaterThan(rail);
    expect(html("default")).not.toContain("NewsImage");
  });

  test("the catalog states", () => {
    expect(Object.keys(all)).toEqual([
      "default",
      "image",
      "picture",
      "open",
      "unverified",
      "unread",
      "both",
      "short",
      "withdrawn",
      "none",
      "long",
      "long-word",
      "zh",
      "ja",
    ]);
  });

  test("every state with a summary has the model line after it; a notice has neither", () => {
    for (const [name, props] of Object.entries(all)) {
      const out = render(props);
      const body = out.indexOf("WhatHappened-body");
      const line = out.indexOf("WhatHappened-model");
      const published = props.summary.kind === "published";
      expect({ name, body: body >= 0, line: line > body }).toEqual({
        name,
        body: published,
        line: published,
      });
    }
  });

  test("labels, caution, corrections, summary, version, model line, earlier versions, in that order", () => {
    const out = html("long");
    const places = [
      'data-kind="unverified"',
      'data-kind="unread"',
      "WhatHappened-aside",
      'class="Notice"',
      "WhatHappened-body",
      "WhatHappened-small",
      "WhatHappened-model",
      "WhatHappened-earlier",
    ].map((c) => out.indexOf(c));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  test("a drop cap, unless the summary is unverified (board 51)", () => {
    for (const [name, drop] of [
      ["default", true],
      ["unread", true],
      ["unverified", false],
      ["both", false],
      ["withdrawn", false],
    ] as const) {
      expect({ name, drop: html(name).includes("WhatHappened-drop") }).toEqual({ name, drop });
    }
  });

  test("earlier versions are a closed <details>, so they open with no script; none, no details", () => {
    expect(html("default")).toContain(
      '<details class="WhatHappened-earlier"><summary class="WhatHappened-toggle">',
    );
    expect(html("open")).toContain('<details class="WhatHappened-earlier" open>');
    expect(html("unverified")).not.toContain("<details");
  });

  test("links to the other languages carry their language", () => {
    expect(html("default")).toContain(
      '<p class="WhatHappened-also">Also in <a class="WhatHappened-link" href="/zh/topic/chipmaker" hreflang="zh" lang="zh">中文</a> and <a class="WhatHappened-link" href="/ja/topic/chipmaker" hreflang="ja" lang="ja">日本語</a>.</p>',
    );
    expect(html("withdrawn")).not.toContain("WhatHappened-also");
  });

  test("a notice is its bold lead and its text in its own language", () => {
    expect(html("withdrawn")).toContain(
      '<div class="WhatHappened"><p class="WhatHappened-aside" data-kind="withdrawn"><strong>We withdrew this summary on Nov 14 at 10:20.</strong> <span lang="en">It named',
    );
  });

  test("sentences are a space apart, unless a full-width stop brings its own", () => {
    expect(html("default")).toContain("Nov 16 at 09:00. <span");
    expect(html("default")).toContain("</span> Corrected once.</li>");
    expect(html("default")).toContain('rank. <a class="WhatHappened-link"');
    const zh = html("zh");
    expect(zh).toContain('09:00。<span lang="zh">新增五条回波。</span>更正过 1 次。</li>');
    expect(zh).toContain("没有读原文。这段摘要由模型撰写。");
    expect(zh).not.toContain("。 ");
  });

  test("each language's state has a correction in that language", () => {
    for (const lang of ["zh", "ja"]) {
      expect(html(lang)).toMatch(
        new RegExp(
          `<article class="Notice" data-kind="correction"><h3 class="Notice-title">[^<]+</h3><p class="Notice-change"><span lang="${lang}">`,
        ),
      );
    }
    expect(html("ja")).toContain("訂正、11月18日 09:30</h3>");
  });

  test("text is text", () => {
    const props = all.default as WhatHappenedProps;
    if (props.summary.kind !== "published") throw new Error("default");
    const out = render({
      ...props,
      summary: { ...props.summary, body: { lang: "en", text: "<img src=x>" } },
    });
    expect(out).not.toContain("<img");
  });
});
