/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
// What the island does in a browser (the check on submit, the button that
// cannot be pressed twice, the message read out) is driven in Chromium by
// `docs/verify-local/features/subscribe-form.md`; here are its rule and the
// markup of each state, which is what the island starts from.
import { Document, renderDocument } from "../../runtime/index.ts";
import { isEmailAddress, onSubmit } from "./form.ts";
import subscribeStates from "./SubscribeForm.states.tsx";
import { SubscribeForm, type SubscribeFormProps } from "./SubscribeForm.tsx";

function state(name: string): SubscribeFormProps {
  const s = subscribeStates.states[name];
  if (s === undefined) throw new Error(`no state ${name}`);
  return s;
}

function body(props: SubscribeFormProps): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      <SubscribeForm {...props} />
    </Document>,
  );
  const start = html.indexOf("<body>") + 6;
  const markup = html.slice(start, html.indexOf("</body>"));
  // The island's props, JSON in an attribute, repeat the texts; the checks read the markup.
  return markup.replace(/ props="[^"]*"/, "");
}

const ERROR_ICON = '<svg class="SubscribeForm-icon" viewBox="0 0 18 18" aria-hidden="true">';

describe("the address check", () => {
  test("a whole address passes", () => {
    for (const ok of [
      "reader@example.com",
      "a.b+c@mail.example.co.jp",
      "  reader@example.com  ",
      "読者@例え.jp",
    ]) {
      expect({ ok, passes: isEmailAddress(ok) }).toEqual({ ok, passes: true });
    }
  });

  test("one with no domain after the @, no @, two @, an empty label or a space does not", () => {
    for (const bad of [
      "",
      "reader",
      "reader@example",
      "reader@",
      "@example.com",
      "reader@@example.com",
      "reader@exa@mple.com",
      "reader@.com",
      "reader@example.",
      "reader@example..com",
      "read er@example.com",
    ]) {
      expect({ bad, passes: isEmailAddress(bad) }).toEqual({ bad, passes: false });
    }
  });

  test("a press of the button sends a whole address and stops at one that is not", () => {
    expect(onSubmit("reader@example.com")).toBe("sending");
    expect(onSubmit("reader@example")).toBe("invalid");
  });
});

describe("the six states", () => {
  test("resting: the field and the solid button, an empty message region, no error", () => {
    const html = body(state("resting"));
    expect(html).toContain(
      '<div class="SubscribeForm" data-state="resting"><form class="SubscribeForm-form" method="post" action="/subscribe">',
    );
    expect(html).toContain(
      '<label class="SubscribeForm-label" for="subscribe-resting">One email a day, with the new waves.</label>',
    );
    expect(html).toContain(
      'id="subscribe-resting" name="email" type="email" autocomplete="email" required placeholder="you@example.com"',
    );
    expect(html).toContain('<button class="SubscribeForm-submit" type="submit">Subscribe</button>');
    // The region is there before any message, so a message put in it is read out.
    expect(html).toContain(
      '<p class="SubscribeForm-message" id="subscribe-resting-message" role="status"></p>',
    );
    expect(html).not.toContain("aria-invalid");
    expect(html).not.toContain("aria-describedby");
    expect(html).not.toContain("disabled");
  });

  test("sending: the address kept read-only, the button disabled and saying so", () => {
    const html = body(state("sending"));
    expect(html).toContain('data-state="sending"');
    expect(html).toContain('value="reader@example.com" readonly/>');
    expect(html).toContain(
      '<button class="SubscribeForm-submit" type="submit" disabled>Sending…</button>',
    );
  });

  test("not an email address: the typed text kept, the field marked, the message with an icon under it", () => {
    const html = body(state("invalid"));
    expect(html).toContain(
      'value="reader@example" aria-invalid="true" aria-describedby="subscribe-invalid-message" autofocus/>',
    );
    expect(html).toContain(
      `<p class="SubscribeForm-message" id="subscribe-invalid-message" role="status" data-error>${ERROR_ICON}`,
    );
    expect(html).toContain(
      "<span>That is not a complete email address. Check the part after the @.</span></p>",
    );
    expect(html).toContain('<button class="SubscribeForm-submit" type="submit">Subscribe</button>');
  });

  test("already subscribed: a plain message, no icon, and the second form that posts the address", () => {
    const html = body(state("already"));
    expect(html).toContain(
      'value="reader@example.com" aria-describedby="subscribe-already-message" autofocus/>',
    );
    expect(html).toContain(
      '<p class="SubscribeForm-message" id="subscribe-already-message" role="status"><span>reader@example.com already gets the morning edition. Nothing more to do.</span></p>',
    );
    expect(html).not.toContain("SubscribeForm-icon");
    expect(html).not.toContain("aria-invalid");
    expect(html).toContain(
      '<form class="SubscribeForm-resend" method="post" action="/subscribe/resend"><input type="hidden" name="email" value="reader@example.com"/><button type="submit" class="Button" data-variant="secondary">Not arriving? Send the last edition again</button></form>',
    );
    // A page that offers no resend leaves it out.
    const plain = body({ ...state("already"), answer: { kind: "already", text: "x" } });
    expect(plain).not.toContain("SubscribeForm-resend");
  });

  test("could not save: the address kept, the error with its icon, the button says Try again", () => {
    const html = body(state("failed"));
    expect(html).toContain(
      'value="reader@example.com" aria-describedby="subscribe-failed-message" autofocus/>',
    );
    expect(html).toContain(`role="status" data-error>${ERROR_ICON}`);
    expect(html).toContain(
      "<span>We could not save your address. It is still in the box. Try again in a minute.</span>",
    );
    expect(html).toContain('<button class="SubscribeForm-submit" type="submit">Try again</button>');
    expect(html).not.toContain("aria-invalid");
  });

  test("sent: the form gives way to the gull and the message, and a link back to a form", () => {
    const html = body(state("sent"));
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<input");
    expect(html).not.toContain("bd-island");
    expect(html).toStartWith(
      '<div class="SubscribeForm" data-state="sent"><p class="SubscribeForm-label">One email a day, with the new waves.</p><div class="SubscribeForm-sent"><svg class="Mascot" viewBox=',
    );
    expect(html).toContain('data-mascot="breaker" data-pose="flying" aria-hidden="true">');
    expect(html).toContain(
      '<p class="SubscribeForm-sent-text" role="status" tabindex="-1" autofocus><strong>Check your inbox.</strong> We sent a link to reader@example.com.',
    );
    expect(html).toContain(
      '<a class="Button" href="/" data-variant="secondary">Use a different address</a>',
    );
  });

  test("a server's answer takes focus on its new page, so its message is read out; no other state does", () => {
    // A live region reads out changes, not text already there when the page loads.
    for (const [name, props] of Object.entries(subscribeStates.states)) {
      const html = body(props);
      const focused = (html.match(/ autofocus[ />]/g) ?? []).length;
      const answered = props.answer !== undefined && props.start !== "sending";
      expect({ name, focused }).toEqual({ name, focused: answered ? 1 : 0 });
      if (answered && props.answer?.kind !== "sent") {
        // The field takes it, and its description is the message.
        expect(html).toMatch(/aria-describedby="[^"]+-message" autofocus\/>/);
      }
    }
    // The server's own invalid answer, for a browser without scripts.
    const invalid = body({ ...state("resting"), value: "reader", answer: { kind: "invalid" } });
    expect(invalid).toContain(
      'aria-invalid="true" aria-describedby="subscribe-resting-message" autofocus/>',
    );
  });

  test("the resend form posts the address the server answered for", () => {
    // The island starts its field from `value` too; that a later edit of the
    // field does not change what resend posts is driven in Chromium by
    // `docs/verify-local/features/subscribe-form.md`.
    const html = body({ ...state("already"), value: "a@example.com" });
    expect(html).toContain('<input type="hidden" name="email" value="a@example.com"/>');
  });

  test("the bot check's fields and the privacy link are inside the form (issue 81)", () => {
    const html = body(state("page"));
    const form = html.slice(html.indexOf("<form"), html.indexOf("</form>"));
    expect(form).toContain('<input type="hidden" name="since" value="1795000000000"/>');
    expect(form).toContain(
      '<div class="SubscribeForm-trap" aria-hidden="true"><label for="subscribe-page-website">Leave this field empty</label><input id="subscribe-page-website" name="website" type="text" tabindex="-1" autocomplete="off" value/></div>',
    );
    expect(form).toContain(
      '<a class="SubscribeForm-privacy" href="/privacy">How we use your address</a>',
    );
    // Left out, none of them.
    const resting = body(state("resting"));
    for (const part of ['name="since"', 'name="website"', "SubscribeForm-privacy"]) {
      expect(resting).not.toContain(part);
    }
  });

  test("with a choice, a labelled select of what to subscribe to before the field, the chosen option selected (ADR 0026)", () => {
    const html = body(state("choice-zh"));
    const select = html.indexOf(
      '<select class="SubscribeForm-choice" id="subscribe-choice-zh-choice" name="beat">',
    );
    expect(select).toBeGreaterThan(-1);
    expect(html).toContain(
      '<label class="SubscribeForm-choice-label" for="subscribe-choice-zh-choice">版面</label>',
    );
    expect(select).toBeLessThan(html.indexOf('class="SubscribeForm-field"'));
    expect(html).toContain('<option value="climate" selected>');
    expect(html).not.toContain("disabled");
  });

  test("with art, Breaker carrying a letter at the end of the heading line; the sent state keeps one gull", () => {
    const html = body(state("landing"));
    expect(html).toContain('<div class="SubscribeForm-heading"><label class="SubscribeForm-label"');
    expect(html).toContain(
      'data-pose="letter" role="img" aria-label="Breaker the gull, carrying a letter"',
    );
    const sent = body({
      ...state("landing"),
      answer: { kind: "sent", title: "T", text: "x", again: { href: "/", text: "a" } },
    });
    expect(sent).not.toContain('data-pose="letter"');
    expect(sent.match(/class="Mascot"/g)?.length).toBe(1);
    expect(body(state("page"))).not.toContain("Mascot");
  });

  test("without a choice, no select", () => {
    expect(body(state("page"))).not.toContain("<select");
  });

  test("every state but sent is the island; text is text", () => {
    for (const [name, props] of Object.entries(subscribeStates.states)) {
      const island = renderDocument(<SubscribeForm {...props} />).includes(
        '<bd-island name="SubscribeForm"',
      );
      expect({ name, island }).toEqual({ name, island: name !== "sent" });
    }
    const html = body({ ...state("failed"), value: '"><b>', label: "<i>&" });
    expect(html).toContain('value="&quot;>&lt;b>"');
    expect(html).toContain(">&lt;i>&amp;</label>");
  });
});
