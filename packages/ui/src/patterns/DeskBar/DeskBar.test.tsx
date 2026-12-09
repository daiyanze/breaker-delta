/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import deskBarStates from "./DeskBar.states.tsx";
import { DeskBar } from "./DeskBar.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const state = (name: string) => {
  const props = deskBarStates.states[name];
  if (props === undefined) throw new Error(`no state ${name}`);
  return props;
};

describe("the desk's top bar (issue 139)", () => {
  test("one header: name, the desk, account, language, theme, sign-out, back, in that order", () => {
    const html = body(<DeskBar {...state("default")} />);
    expect(html.match(/<header\b/g)?.length).toBe(1);
    const order = [
      '<span class="DeskBar-name">Breaker Delta</span>',
      '<span class="DeskBar-sub">the desk</span>',
      '<span class="DeskBar-signed">Signed in as editor@example.org</span>',
      '<summary class="DeskBar-button" aria-label="Desk language">',
      '<span class="DeskBar-theme"><bd-island name="ThemeSwitch"',
      '<form class="DeskBar-out" method="post" action="/admin/sign-out">',
      '<a class="DeskBar-link" href="/">Back to the site</a>',
    ].map((part) => html.indexOf(part));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  test("the language switch posts the language picked, the current one pressed", () => {
    const html = body(<DeskBar {...state("zh")} />);
    expect(html).toContain('<details class="DeskBar-language" data-menu>');
    expect(html).toContain(
      '<form class="DeskBar-languages" method="post" action="/admin/language">',
    );
    expect(html).toContain(
      '<button class="DeskBar-pick" type="submit" name="lang" value="en" lang="en" aria-pressed="false">English</button>',
    );
    expect(html).toContain(
      '<button class="DeskBar-pick" type="submit" name="lang" value="zh" lang="zh" aria-pressed="true">中文</button>',
    );
    expect(html.match(/aria-pressed="true"/g)?.length).toBe(1);
    // The summary names the language now.
    expect(html).toContain("</svg><span>中文</span></summary>");
  });

  test("without a sign-out there is no sign-out form", () => {
    const html = body(<DeskBar {...state("no-sign-out")} />);
    expect(html).not.toContain("/admin/sign-out");
    expect(html.match(/<form\b/g)?.length).toBe(1);
  });

  test("the sign-in page's bar: the whole name, the language and theme switches only (issues 152, 454)", () => {
    const html = body(<DeskBar {...state("sign-in")} />);
    expect(html).toContain('<span class="DeskBar-name">Breaker Delta, the desk</span><details');
    expect(html).toContain('aria-label="Language"><span>English</span></summary>');
    expect(html).not.toContain('class="DeskBar-icon"');
    expect(html).toContain('</details><span class="DeskBar-theme"><bd-island name="ThemeSwitch"');
    for (const part of ["DeskBar-sub", "DeskBar-signed", "DeskBar-out", "DeskBar-link"]) {
      expect(html).not.toContain(part);
    }
  });

  test("text is text; no script or style attribute, and the one island is the theme switch", () => {
    const html = body(<DeskBar {...state("default")} signedIn="Signed in as <b>x</b>" />);
    expect(html).toContain("Signed in as &lt;b>x&lt;/b>");
    for (const props of Object.values(deskBarStates.states)) {
      const all = body(<DeskBar {...props} />);
      for (const tag of ["<script", "style="]) expect(all).not.toContain(tag);
      expect(all.match(/<bd-island name="[^"]+"/g)).toEqual(['<bd-island name="ThemeSwitch"']);
    }
  });

  test("without a theme switch there is no island and no slot for one", () => {
    const { theme: _theme, ...none } = state("default");
    const html = body(<DeskBar {...none} />);
    expect(html).not.toContain("<bd-island");
    expect(html).not.toContain("DeskBar-theme");
  });

  test("the switch's name in each language (issue 454)", () => {
    expect(body(<DeskBar {...state("zh")} />)).toContain(
      '<span class="ThemeSwitch-name ThemeSwitch-to-dark">切换到深色模式</span><span class="ThemeSwitch-name ThemeSwitch-to-light">切换到浅色模式</span>',
    );
    expect(body(<DeskBar {...state("ja")} />)).toContain(
      '<span class="ThemeSwitch-name ThemeSwitch-to-dark">ダークモードに切り替える</span><span class="ThemeSwitch-name ThemeSwitch-to-light">ライトモードに切り替える</span>',
    );
  });

  test("its states", () => {
    expect(Object.keys(deskBarStates.states)).toEqual([
      "default",
      "no-sign-out",
      "open",
      "sign-in",
      "long",
      "zh",
      "ja",
    ]);
    expect(body(<DeskBar {...state("open")} />)).toContain(
      '<details class="DeskBar-language" data-menu open>',
    );
  });
});
