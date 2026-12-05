/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { Document, renderDocument } from "../../runtime/index.ts";
import prefsStates from "./SubscriptionPrefs.states.tsx";
import { SubscriptionPrefs, type SubscriptionPrefsProps } from "./SubscriptionPrefs.tsx";

function body(props: SubscriptionPrefsProps): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      <SubscriptionPrefs {...props} />
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const WEEKLY = prefsStates.states.default as SubscriptionPrefsProps;

describe("the subscription preferences page's content", () => {
  test("the title, then a band named by its heading with Breaker standing in the rail", () => {
    const html = body(WEEKLY);
    expect(html).toStartWith(
      '<div class="SubscriptionPrefs"><h1 class="SubscriptionPrefs-title">Your editions.</h1><section class="SubscriptionPrefs-band" aria-labelledby="subscription-prefs-weekly"><div class="SubscriptionPrefs-art"><svg class="Mascot"',
    );
    // The heading names Breaker, so the drawing is not read out twice.
    expect(html).toContain('data-mascot="breaker" data-pose="standing" aria-hidden="true">');
    expect(html).toContain(
      '<h2 class="SubscriptionPrefs-heading" id="subscription-prefs-weekly">How often Breaker the gull visits</h2>',
    );
  });

  test("the notice comes first in the column: what changed, and an undo form with the token", () => {
    const html = body(WEEKLY);
    expect(html).toContain(
      '<div class="SubscriptionPrefs-body"><div class="SubscriptionPrefs-notice" role="status"><p class="SubscriptionPrefs-change">You now get the weekly edition. The next one arrives on Monday at 08:00.</p><form class="SubscriptionPrefs-undo" method="post" action="/subscription/undo"><input type="hidden" name="token" value="sample-token"/><button type="submit" class="SubscriptionPrefs-undo-button">Undo</button></form></div><h2',
    );
  });

  test("one form: three native radios named edition, one chosen, the language list, a solid save button", () => {
    const html = body(WEEKLY);
    const form = html.slice(
      html.indexOf('<form class="SubscriptionPrefs-form"'),
      html.lastIndexOf("</form>"),
    );
    expect(form).toStartWith(
      '<form class="SubscriptionPrefs-form" method="post" action="/subscription"><input type="hidden" name="token" value="sample-token"/><fieldset class="SubscriptionPrefs-editions"><legend class="SubscriptionPrefs-legend">Edition</legend>',
    );
    expect(
      form.match(/<input class="SubscriptionPrefs-radio" type="radio" name="edition"/g),
    ).toHaveLength(3);
    expect(form).toContain('type="radio" name="edition" value="daily"/>');
    expect(form).toContain('type="radio" name="edition" value="weekly" checked/>');
    expect(form).toContain('type="radio" name="edition" value="none"/>');
    expect(form).toContain(
      '<label class="SubscriptionPrefs-label" for="subscription-prefs-weekly-language">Language of the emails</label><select class="SubscriptionPrefs-language" id="subscription-prefs-weekly-language" name="language"><option value="en" lang="en" selected>English</option><option value="zh" lang="zh">中文</option><option value="ja" lang="ja">日本語</option></select>',
    );
    expect(form).toContain(
      '<button type="submit" class="Button" data-variant="solid">Save my choice</button>',
    );
    expect(html).not.toContain("<bd-island");
    expect(html).not.toContain("<script");
  });

  test("the daily state chooses every morning and says so", () => {
    const html = body(prefsStates.states.daily as SubscriptionPrefsProps);
    expect(html).toContain('value="daily" checked/>');
    expect(html).not.toContain('value="weekly" checked');
    expect(html).toContain("You now get the morning edition, every day.");
  });

  test("text is text", () => {
    const html = body({
      ...WEEKLY,
      note: "<b>&",
      form: { action: "/a", fields: { token: '"><i>' } },
    });
    expect(html).toContain('<p class="SubscriptionPrefs-note">&lt;b>&amp;</p>');
    expect(html).toContain('value="&quot;>&lt;i>"');
  });

  test("every state renders, with exactly one edition chosen", () => {
    for (const props of Object.values(prefsStates.states)) {
      const html = body(props);
      expect(html).toStartWith('<div class="SubscriptionPrefs">');
      expect(html.match(/ checked\/>/g)).toHaveLength(1);
    }
  });
});
