/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import textPageStates from "./TextPage.states.tsx";
import { TextPage } from "./TextPage.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const UPDATED = { label: "Last updated", date: "2026-12-05", text: "December 5, 2026" };

describe("the text page (issue 150)", () => {
  test("the header, the date line, then a band per section with its text", () => {
    expect(
      body(
        <TextPage
          title="Privacy <now>."
          summary="Almost nothing."
          updated={UPDATED}
          sections={[
            {
              id: "keep",
              heading: "What we keep",
              body: [
                "Very little.",
                { list: ["One.", [{ text: "Two", strong: true }, ", in bold."]] },
              ],
            },
            {
              id: "ask",
              heading: "Ask",
              body: [["Write to ", { text: "a@b.example", href: "mailto:a@b.example" }, "."]],
            },
          ]}
        />,
      ),
    ).toBe(
      '<div class="TextPage"><div class="PageHero"><div class="PageHero-head">' +
        '<h1 class="PageHero-title">Privacy &lt;now>.</h1>' +
        '<p class="PageHero-text">Almost nothing.</p></div></div>' +
        '<p class="TextPage-updated">Last updated <time datetime="2026-12-05">December 5, 2026</time></p>' +
        '<div class="TextPage-sections">' +
        '<section class="Band" aria-labelledby="band-keep"><div class="Band-rail">' +
        '<h2 id="band-keep" class="Band-name">What we keep</h2></div>' +
        '<div class="Band-body"><div class="TextPage-body">' +
        '<p class="TextPage-text">Very little.</p>' +
        '<ul class="TextPage-list"><li>One.</li><li><strong>Two</strong>, in bold.</li></ul>' +
        "</div></div></section>" +
        '<section class="Band" aria-labelledby="band-ask"><div class="Band-rail">' +
        '<h2 id="band-ask" class="Band-name">Ask</h2></div>' +
        '<div class="Band-body"><div class="TextPage-body">' +
        '<p class="TextPage-text">Write to <a href="mailto:a@b.example">a@b.example</a>.</p>' +
        "</div></div></section></div></div>",
    );
  });

  test("in every state: one h1, a heading per section, a date, no island, form or script", () => {
    expect(Object.keys(textPageStates.states)).toEqual([
      "default",
      "terms",
      "long",
      "docs",
      "zh",
      "ja",
    ]);
    for (const [state, props] of Object.entries(textPageStates.states)) {
      const html = body(<TextPage {...props} />);
      expect({ state, h1: html.match(/<h1\b/g)?.length }).toEqual({ state, h1: 1 });
      expect({ state, h2: html.match(/<h2\b/g)?.length }).toEqual({
        state,
        h2: props.sections.length,
      });
      expect(html).toContain(`<time datetime="${props.updated.date}">`);
      for (const tag of ["<bd-island", "<script", "<button", "<form", "<input"]) {
        expect({ state, tag, found: html.includes(tag) }).toEqual({ state, tag, found: false });
      }
    }
  });

  test("a note is an aside, a warning marked by its tone", () => {
    const html = body(
      <TextPage
        title="Running."
        summary="Run it."
        updated={UPDATED}
        sections={[
          {
            id: "run",
            heading: "Run",
            body: [{ note: ["One.", "Two."] }, { note: ["Paid."], tone: "warning" }],
          },
        ]}
      />,
    );
    expect(html).toContain(
      '<aside class="TextPage-note"><p class="TextPage-text">One.</p><p class="TextPage-text">Two.</p></aside>',
    );
    expect(html).toContain(
      '<aside class="TextPage-note" data-tone="warning"><p class="TextPage-text">Paid.</p></aside>',
    );
  });

  test("code inline and in a block, and a numbered list (issue 563)", () => {
    const html = body(
      <TextPage
        title="Running."
        summary="Run it."
        updated={UPDATED}
        sections={[
          {
            id: "run",
            heading: "Run",
            body: [
              ["Set ", { text: "BD_PORT", code: true }, "."],
              { code: "bun install\nbun run local <&>" },
              { ordered: true, list: ["One.", "Two."] },
            ],
          },
        ]}
      />,
    );
    expect(html).toContain(
      '<p class="TextPage-text">Set <code class="TextPage-code">BD_PORT</code>.</p>',
    );
    expect(html).toContain(
      '<pre class="TextPage-pre" tabindex="0"><code>bun install\nbun run local &lt;&amp;></code></pre>',
    );
    expect(html).toContain('<ol class="TextPage-list"><li>One.</li><li>Two.</li></ol>');
  });

  test("a code block's parts are coloured by kind, and its text is the same", () => {
    const html = body(
      <TextPage
        title="T."
        summary="S."
        updated={UPDATED}
        sections={[
          {
            id: "a",
            heading: "A",
            body: [
              {
                code: "bun run <x> # go",
                parts: [
                  { text: "bun", kind: "keyword" },
                  " run <x> ",
                  { text: "# go", kind: "comment" },
                ],
              },
            ],
          },
        ]}
      />,
    );
    expect(html).toContain(
      '<pre class="TextPage-pre" tabindex="0"><code><span class="TextPage-keyword">bun</span> run &lt;x> <span class="TextPage-comment"># go</span></code></pre>',
    );
  });

  test("text is at most the measure wide, and the first section sits under the heavy rule", async () => {
    const css = await Bun.file(`${import.meta.dir}/TextPage.css`).text();
    expect(css).toMatch(
      /\.TextPage-text,\s*\.TextPage-list \{[^}]*max-width: var\(--text-page-measure\);/,
    );
    expect(css).toMatch(
      /\.TextPage-sections > \.Band:first-child \{\s*border-top-width: var\(--rule-heavy\);/,
    );
  });
});

test("a table: column headings, then rows named by their first cell (the docs' first page)", () => {
  const html = body(
    <TextPage
      title="T."
      summary="S."
      updated={UPDATED}
      sections={[
        {
          id: "t",
          heading: "T",
          body: [
            {
              table: {
                head: ["", "One"],
                rows: [["Cost", [{ text: "Free", href: "/free" }]]],
              },
            },
          ],
        },
      ]}
    />,
  );
  expect(html).toContain(
    '<div class="TextPage-tableFrame" tabindex="0"><table class="TextPage-table">' +
      '<thead><tr><th scope="col"></th><th scope="col">One</th></tr></thead>' +
      '<tbody><tr><th scope="row">Cost</th><td><a href="/free">Free</a></td></tr></tbody></table></div>',
  );
});
