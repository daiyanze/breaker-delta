/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import callStates from "./LandingCall.states.tsx";
import { LandingCall } from "./LandingCall.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const link = { href: "https://x.example.org/record?a=1&b=2", label: "Open the track record" };

describe("the landing page's section with one action (issue 486)", () => {
  test("statement, sentence, then the button", () => {
    const html = body(
      <LandingCall statement="Every call is checked." text="Hit or miss." link={link} />,
    );
    expect(html.indexOf("Every call is checked.")).toBeLessThan(html.indexOf("Hit or miss."));
    expect(html.indexOf("Hit or miss.")).toBeLessThan(html.indexOf("Open the track record"));
    expect(html).toContain('href="https://x.example.org/record?a=1&amp;b=2"');
    expect(html).not.toContain("LandingCall-command");
  });

  test("a command is code, escaped, in a box that takes focus and has a name", () => {
    const html = body(
      <LandingCall
        text="Run it."
        command="bun install && bun run local"
        commandLabel="Command to run"
        link={link}
      />,
    );
    expect(html).toContain(
      '<section class="LandingCall-command" tabindex="0" aria-label="Command to run"><pre class="LandingCall-code"><code>bun install &amp;&amp; bun run local</code></pre></section>',
    );
    expect(html).not.toContain("LandingCall-statement");
  });

  test("its states", () => {
    expect(Object.keys(callStates.states)).toEqual([
      "record",
      "run",
      "long",
      "recordZh",
      "recordJa",
      "runZh",
    ]);
  });
});
