/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { Document, renderDocument } from "../../runtime/index.ts";
import mailAnswerStates from "./MailAnswer.states.tsx";
import { MailAnswer, type MailAnswerProps } from "./MailAnswer.tsx";

function body(props: MailAnswerProps): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      <MailAnswer {...props} />
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const EN = mailAnswerStates.states.default as MailAnswerProps;

describe("the unsubscribed page's content", () => {
  test("the title, then a band named by its heading with the gull in the rail", () => {
    const html = body(EN);
    expect(html).toStartWith(
      '<div class="MailAnswer"><h1 class="MailAnswer-title">You are unsubscribed.</h1><section class="MailAnswer-band" aria-labelledby="mail-answer-unsubscribed"><div class="MailAnswer-art"><svg class="Mascot"',
    );
    // The heading says who Breaker is, so the drawing is not read out twice.
    expect(html).toContain('data-mascot="breaker" data-pose="flying" aria-hidden="true">');
    expect(html).toContain(
      '<h2 class="MailAnswer-heading" id="mail-answer-unsubscribed">Breaker the gull has stopped delivering.</h2>',
    );
    expect(html).toContain(
      '<p class="MailAnswer-lead">reader@example.com will get no more editions, starting now. You do not need to confirm anything.</p>',
    );
    expect(html).toContain('<p class="MailAnswer-note">If one email a day');
    expect(html).toContain('<a class="MailAnswer-home" href="/">Go to the front page</a>');
  });

  test("each button is a form that posts to its action with its hidden fields, and nothing else", () => {
    const html = body(EN);
    expect(html).toContain(
      '<div class="MailAnswer-actions"><form class="MailAnswer-action" method="post" action="/subscription/weekly"><input type="hidden" name="token" value="sample-token"/><button type="submit" class="Button">Get the weekly edition instead</button></form><form class="MailAnswer-action" method="post" action="/subscription/undo"><input type="hidden" name="token" value="sample-token"/><button type="submit" class="Button">Undo, keep the daily edition</button></form></div>',
    );
    expect(html).not.toContain("<bd-island");
    expect(html).not.toContain("<script");
  });

  test("a solid action, none at all, no note, a labelled mascot", () => {
    const solid = body({
      ...EN,
      actions: [{ action: "/a", text: "Send a new link", solid: true }],
    });
    expect(solid).toContain(
      '<button type="submit" class="Button" data-variant="solid">Send a new link</button>',
    );
    const { note: _, actions: __, ...bare } = EN;
    const html = body({ ...bare, mascot: { mascot: "breaker", pose: "flying", label: "A gull" } });
    expect(html).not.toContain("MailAnswer-actions");
    expect(html).not.toContain("MailAnswer-note");
    expect(html).toContain('role="img" aria-label="A gull"');
  });

  test("text is text", () => {
    const html = body({
      ...EN,
      lead: "<b>&",
      actions: [{ action: "/a", text: "x", fields: { t: '"><i>' } }],
    });
    expect(html).toContain('<p class="MailAnswer-lead">&lt;b>&amp;</p>');
    expect(html).toContain('value="&quot;>&lt;i>"');
  });

  test("the confirm pages (issue 148): Breaker from the front, on his post, with a letter", () => {
    const pose = (state: string) => {
      const html = body(mailAnswerStates.states[state] as MailAnswerProps);
      return /data-mascot="breaker" data-pose="([a-z-]+)" role="img" aria-label="[^"]+"/.exec(
        html,
      )?.[1];
    };
    for (const lang of ["", "-zh", "-ja"]) {
      expect(pose(`confirmed${lang}`)).toBe("front");
      expect(pose(`expired${lang}`)).toBe("post");
      expect(pose(`sent${lang}`)).toBe("letter");
    }
    const expired = body(mailAnswerStates.states.expired as MailAnswerProps);
    expect(expired).toContain(
      '<form class="MailAnswer-action" method="post" action="/confirm/again"><input type="hidden" name="token" value="sample-token"/><button type="submit" class="Button" data-variant="solid">Send a new link</button></form>',
    );
    const sent = body(mailAnswerStates.states.sent as MailAnswerProps);
    expect(sent).toContain('<h1 class="MailAnswer-title">Sent.</h1>');
    expect(sent).not.toContain("<form");
  });

  test("every state renders", () => {
    for (const props of Object.values(mailAnswerStates.states)) {
      expect(body(props)).toStartWith('<div class="MailAnswer">');
    }
  });
});
