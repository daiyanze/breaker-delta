import { describe, expect, test } from "bun:test";
import { parseBody, renderWritten } from "../index.ts";

// #156: the four desk templates. The body takes bold, links and lists only;
// anything else the author types arrives as text and takes no effect.

const frame = {
  lang: "en",
  subject: "Subject of the test",
  preview: "Preview of the test",
  siteName: "Breaker Delta",
  footer: "Footer of the test",
  links: [{ label: "Unsubscribe", href: "https://example.org/unsubscribe?token=t" }],
};

describe("the desk's templates (issue 156)", () => {
  test("bold, links and list items are parsed; nothing else is", () => {
    expect(parseBody("a **b** [c](https://example.org/x)\n- one\n- two")).toEqual([
      {
        kind: "paragraph",
        lines: [
          [
            { kind: "text", text: "a " },
            { kind: "bold", text: "b" },
            { kind: "text", text: " " },
            { kind: "link", text: "c", href: "https://example.org/x" },
          ],
        ],
      },
      {
        kind: "list",
        items: [[{ kind: "text", text: "one" }], [{ kind: "text", text: "two" }]],
      },
    ]);
    expect(parseBody("[x](javascript:alert(1))")).toEqual([
      { kind: "paragraph", lines: [[{ kind: "text", text: "[x](javascript:alert(1))" }]] },
    ]);
  });

  test("markup in the message is escaped, not drawn", async () => {
    const { html } = await renderWritten({
      template: "notice",
      data: {
        ...frame,
        tag: "A notice from the desk",
        headline: "Headline",
        message: '<h2>x</h2>\n<script>1</script>\n<img src="https://example.org/i.png">\n# not',
        button: null,
      },
    });
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<h2");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;h2&gt;x&lt;/h2&gt;");
  });

  test("a correction strikes what we wrote and bolds what it should say", async () => {
    const { html } = await renderWritten({
      template: "correction",
      data: {
        ...frame,
        tag: "Correction",
        headline: "Headline",
        message: "",
        button: { label: "Read", href: "https://example.org/r" },
        wroteLabel: "We wrote",
        wrote: "Nine",
        shouldLabel: "It should say",
        should: "Six",
      },
    });
    expect(html).toMatch(/<s [^>]*>Nine<\/s>/);
    expect(html).toMatch(/<strong [^>]*>Six<\/strong>/);
  });

  test("a letter has no tag and no headline: greeting, message, sign-off", async () => {
    const { text } = await renderWritten({
      template: "letter",
      data: { ...frame, greeting: "Dear reader,", message: "Words.", signoff: "The desk" },
    });
    const at = (s: string) => text.indexOf(s);
    expect(at("Dear reader,")).toBeLessThan(at("Words."));
    expect(at("Words.")).toBeLessThan(at("The desk"));
  });
});
