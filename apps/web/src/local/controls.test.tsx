/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { CATALOG } from "@bd/ui/catalog";
import { Document, renderDocument } from "@bd/ui/runtime";
import { controlHeights, uiCss } from "@bd/ui/styles";

// "No control is shorter than 44px" (issue 112): the controls are read from what
// every catalog state renders, so a component added later is held to it too.
// Here, since only an app may join the catalog and the stylesheet.

/** A link, a button, a menu button or a field, and its first class. */
const CONTROL = /<(a|button|summary|input|select|textarea)\b[^>]*?\sclass="([\w-]+)/g;

function controlClasses(): string[] {
  const found = new Set<string>();
  for (const entry of CATALOG) {
    for (const state of entry.states) {
      const html = renderDocument(
        <Document lang="en" title="T">
          {entry.render(state)}
        </Document>,
      );
      const body = html.slice(html.indexOf("<body>"));
      for (const m of body.matchAll(CONTROL)) found.add(m[2] as string);
    }
  }
  return [...found].sort();
}

/**
 * Links that are a run of text, not a control: a headline's or a topic's
 * title is the link itself, as tall as its type. The Button README's height
 * is a control's; WCAG 2.5.8 exempts targets inside text. Each one named
 * here, so a new link is a control until it is listed with its reason.
 */
const TEXT_LINKS: Readonly<Record<string, string>> = {
  "ConsentBar-privacy":
    "the privacy link at the end of the cookie choice bar's sentence (issue 155)",
  "ChangeRow-title": "the topic's title in a change row (ChangeRow, issue 134)",
  "Headline-link": "a headline's title (Headline, issue 119; RelatedWaves, issue 128)",
  "Ledger-topic": "the topic's title in a ledger row (Ledger, issue 131)",
  "Notice-link": "the topic's title in an ebb notice (Notice, issue 122)",
  "SubscribeForm-privacy": "the privacy link under the subscribe form's field (issue 81)",
  "TicketStub-topic": "the topic's title in a ticket stub (TicketStub, issue 115)",
  "WhatHappened-link": "a link inside a sentence under the summary or its name (issue 127)",
};

describe("no control is shorter than 44px (issue 112)", () => {
  test("every control the catalog shows has a control height", () => {
    const found = controlClasses();
    expect(found.filter((c) => c in TEXT_LINKS)).toEqual(Object.keys(TEXT_LINKS).sort());
    const classes = found.filter((c) => !(c in TEXT_LINKS));
    expect(classes).toEqual([
      "BackIssues-pile",
      "Band-link",
      "BeatCard-front",
      "BeatTile-link",
      "Button",
      "ClassifiedAd",
      "Clipping",
      "DataLinks-item",
      "DeskBar-button",
      "DeskBar-link",
      "DeskBar-pick",
      "DeskField-control",
      "DeskMail-cancel",
      "DeskMail-control",
      "DeskMail-lang",
      "DeskMail-tool",
      "DeskPreview-back",
      "DeskRow-number",
      "DeskRow-select",
      "DeskRow-text",
      "DeskSetting-select",
      "DeskSignIn-field",
      "DeskTabs-tab",
      "DocsPage-card",
      "DocsPage-entry",
      "DocsPage-link",
      "DocsPage-result",
      "DocsPage-searchField",
      "DocsPage-step",
      "DocsPage-stepLink",
      "DocsPage-summary",
      "EditionPaper",
      "FadingNotices-flat",
      "Filters-item",
      "Footer-bar-link",
      "Footer-beat-name",
      "Footer-link",
      "Index-all",
      "Index-more",
      "IndexRow",
      "LanguageMenu-button",
      "LanguageMenu-link",
      "LatestChanges-all",
      "MailAnswer-home",
      "Masthead-action",
      "Masthead-beat",
      "Masthead-beat-all",
      "Masthead-beat-button",
      "Masthead-button",
      "Masthead-home",
      "Masthead-item",
      "Masthead-link",
      "NewsBox-back",
      "NewsBox-earlier",
      "NewsImage-source",
      "Newsstand-back",
      "NotFound-link",
      "RunYourOwn-link",
      "SearchBox-field",
      "SearchNone-link",
      "SearchResults-row",
      "SourceEchoes-row",
      "SourceHeader-home",
      "SourceRow-link",
      "SubscribeForm-choice",
      "SubscribeForm-field",
      "SubscribeForm-submit",
      "SubscriptionPrefs-language",
      "SubscriptionPrefs-undo-button",
      "ThemeSwitch",
      "TideTable-link",
      "TopicHeader-home",
      "WaveEchoes-row",
      "WhatHappened-toggle",
    ]);
    expect(controlHeights(uiCss(), classes)).toEqual([]);
  });

  test("a control without one, or with a smaller one, is reported", () => {
    const css = [
      "@layer primitives {",
      ".A { min-height: var(--control-height); }",
      ".A:hover { min-height: var(--space-6); }",
      ".B { padding: var(--space-2); }",
      "}",
    ].join("\n");
    expect(controlHeights(css, ["A", "B"])).toEqual([
      ".B is given no control height",
      ".A:hover sets min-height: var(--space-6), not a control height",
    ]);
  });
});
