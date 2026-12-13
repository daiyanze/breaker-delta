/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import docsPageStates from "./DocsPage.states.tsx";
import { DocsPage, type DocsPageProps } from "./DocsPage.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const page = (over: Partial<DocsPageProps> = {}) =>
  body(<DocsPage {...(docsPageStates.states.default as DocsPageProps)} {...over} />);

/** The default state without one of its props. */
function without(key: keyof DocsPageProps): string {
  const props = { ...(docsPageStates.states.default as DocsPageProps) };
  delete props[key];
  return body(<DocsPage {...props} />);
}

describe("the docs page (ADR 0028, amendment of 2026-12-13)", () => {
  test("the list of pages, the page in main, then its contents, in that order", () => {
    const html = page();
    const nav = html.indexOf('<div class="DocsPage-nav"><search');
    const main = html.indexOf('<main class="DocsPage-main" id="main" tabindex="-1">');
    const toc = html.indexOf('<nav class="DocsPage-toc" aria-label="On this page">');
    expect(nav).toBeGreaterThan(-1);
    expect(main).toBeGreaterThan(nav);
    expect(toc).toBeGreaterThan(main);
    expect(html.match(/<main/g)?.length).toBe(1);
    expect(html.match(/<h1/g)?.length).toBe(1);
  });

  test("the current page is marked, and only it", () => {
    const html = page();
    // Drawn twice, the column and the phone disclosure.
    expect(html.match(/aria-current="page"/g)?.length).toBe(2);
    expect(html).toContain(
      '<a class="DocsPage-link" href="/cloudflare" aria-current="page">Deploying to Cloudflare</a>',
    );
  });

  test("each section's heading has the id its contents entry links to", () => {
    const html = page();
    expect(html).toContain(
      '<section class="DocsPage-section" aria-labelledby="before-you-start">' +
        '<h2 id="before-you-start" class="DocsPage-heading">Before you start</h2>',
    );
    expect(html).toContain(
      '<a class="DocsPage-entry" href="#before-you-start">Before you start</a>',
    );
  });

  test("the group, the title, the summary and the date head the article", () => {
    expect(page()).toContain(
      '<header class="DocsPage-head"><p class="DocsPage-kicker">Self-hosting</p>' +
        '<h1 class="DocsPage-title">Deploying to Cloudflare.</h1>' +
        '<p class="DocsPage-lead">Run your own Breaker Delta on your own Cloudflare account, as two Workers.</p>' +
        '<p class="DocsPage-updated">Last updated <time datetime="2026-12-11">December 11, 2026</time></p></header>',
    );
  });

  test("previous and next link with rel, and a missing one is left out", () => {
    const html = page();
    expect(html).toContain('href="/running" rel="prev">');
    expect(html).toContain('href="/models" rel="next">');
    const first = body(<DocsPage {...(docsPageStates.states.first as DocsPageProps)} />);
    expect(first).not.toContain('rel="prev"');
    expect(first).toContain('rel="next"');
    expect(page({ pager: { label: "P" } })).not.toContain("DocsPage-pager");
  });

  test("an untranslated page: the notice, and the text marked with its language", () => {
    const html = body(<DocsPage {...(docsPageStates.states.untranslated as DocsPageProps)} />);
    expect(html).toContain('<p class="DocsPage-notice">This page is not translated yet.');
    expect(html).toContain('<article class="DocsPage-article" lang="en">');
  });

  test("a page with no sections has no contents", () => {
    const html = page({ sections: [] });
    expect(html).not.toContain("DocsPage-toc");
    expect(html).not.toContain("DocsPage-tocFold");
  });

  test("numbered sections make a row of step links under the header", () => {
    const html = page();
    const steps = html.indexOf('<nav class="DocsPage-steps" aria-label="Steps">');
    expect(steps).toBeGreaterThan(html.indexOf("</header>"));
    expect(html).toContain(
      '<a class="DocsPage-stepLink" href="#1-get-the-code-and-sign-in"><span class="DocsPage-stepNumber" aria-hidden="true">1</span>Get the code and sign in</a>',
    );
    expect(html.match(/class="DocsPage-stepLink"/g)?.length).toBe(2);
    expect(without("steps")).not.toContain("DocsPage-steps");
  });

  test("with copy words, each code block has a copy button holding its text", () => {
    const html = page();
    expect(html.match(/class="TextPage-codeBlock"/g)?.length).toBe(2);
    expect(html).toContain("&quot;text&quot;:&quot;git clone");
    expect(without("copy")).not.toContain("TextPage-codeBlock");
  });

  test("the search box over the list, and above the list's disclosure on phones", () => {
    const html = page();
    expect(html.match(/<search class="DocsPage-search/g)?.length).toBe(2);
    expect(html).toContain('<search class="DocsPage-search DocsPage-searchFold">');
    expect(html).toContain('name="q" value aria-label="Search the docs"');
    expect(without("search")).not.toContain("<search");
  });

  test("a search page: its results, matched words marked, or a line saying none", () => {
    const states = docsPageStates.states;
    const html = body(<DocsPage {...(states.search as DocsPageProps)} />);
    expect(html).toContain('value="wrangler d1"');
    expect(html).toContain(
      '<span class="DocsPage-resultName">Deploying to Cloudflare<span class="DocsPage-resultSection">3. Create the tables</span></span>',
    );
    expect(html).toContain("<mark>wrangler</mark>");
    expect(html).not.toContain("DocsPage-updated");
    expect(html).not.toContain("DocsPage-toc");
    const none = body(<DocsPage {...(states.searchNone as DocsPageProps)} />);
    expect(none).toContain('<p class="TextPage-text">Nothing matches. Try fewer words.</p>');
  });

  test("the contents column carries the island that marks the section being read", () => {
    expect(page()).toContain('<bd-island name="DocsToc"');
  });

  test("text is escaped by the renderer", () => {
    expect(page({ title: "<script>" })).toContain(">&lt;script></h1>");
  });
});
