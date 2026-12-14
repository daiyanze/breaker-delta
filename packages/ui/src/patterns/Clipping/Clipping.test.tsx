/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import { Clippings, type ClippingsProps } from "../Clippings/Clippings.tsx";
import { Clipping, type ClippingProps } from "./Clipping.tsx";

// The styles and their tests: `packages/ui/src/styles/clippings.test.ts`.

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const CLIP: ClippingProps = {
  href: "https://a.example/1",
  source: { name: "Hacker News", fill: "solid", kind: "forum", label: "Started here" },
  count: "9 echoes",
  title: { lang: "de", text: "Vorstand tagt" },
  seen: { at: "2026-11-12T16:40:00+09:00", text: "First seen Nov 12, 16:40" },
};

describe("a clipping's markup", () => {
  test("the whole clipping is the link: tile, name, count, headline and time, in that order", () => {
    const html = body(<Clipping {...CLIP} />);
    expect(html).toStartWith('<a class="Clipping" href="https://a.example/1">');
    expect(html).toEndWith("</a>");
    const at = [
      'class="SourceTile-tile" data-fill="solid" role="img" aria-label="Started here"',
      '<span class="SourceTile-name">Hacker News</span>',
      '<span class="Clipping-count">9 echoes</span>',
      '<span class="Clipping-title" lang="de">Vorstand tagt</span>',
      '<time class="Clipping-seen" datetime="2026-11-12T16:40:00+09:00">First seen Nov 12, 16:40</time>',
    ].map((s) => html.indexOf(s));
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  test("with no address it is no link; with no count it names none", () => {
    const { href: _href, count: _count, ...rest } = CLIP;
    const html = body(<Clipping {...rest} />);
    expect(html).toStartWith('<div class="Clipping">');
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("Clipping-count");
  });

  test("the headline and the source's name are text", () => {
    const html = body(
      <Clipping
        {...CLIP}
        title={{ lang: "en", text: "<script>x</script>" }}
        source={{ ...CLIP.source, name: "<b>A</b>" }}
      />,
    );
    expect(html).toContain("&lt;script>x&lt;/script>");
    expect(html).not.toContain("<b>");
  });
});

describe("the clippings' markup", () => {
  const props: ClippingsProps = {
    id: "c",
    name: "The clippings",
    note: "3 echoes",
    legend: { solid: "started", outline: "later" },
    items: [{ id: "1", ...CLIP }],
    rest: { items: [{ id: "2", ...CLIP }], all: "Read all 3 echoes", fewer: "Show fewer" },
  };

  test("the rest is a details with the button as its summary, closed, and no island", () => {
    const html = body(<Clippings {...props} />);
    expect(html).toContain(
      '<details class="Clippings-rest"><summary class="Button Clippings-all"><span class="Clippings-more">Read all 3 echoes</span>',
    );
    expect(html.indexOf("</ol>")).toBeLessThan(html.indexOf("<details"));
    expect(html).not.toContain("bd-island");
    expect(body(<Clippings {...props} open />)).toContain('<details class="Clippings-rest" open');
  });

  test("nothing left: no button", () => {
    const { rest: _rest, ...few } = props;
    expect(body(<Clippings {...few} />)).not.toContain("<details");
  });

  test("the legend has one entry per kind it is given", () => {
    const html = body(<Clippings {...props} legend={{ solid: "started" }} />);
    expect(html.match(/class="Clippings-tile"/g)).toHaveLength(1);
    expect(html).toContain('data-fill="solid" aria-hidden="true"></span>started</li>');
  });

  test("a thumbnail comes first, hotlinked with no referrer and lazily (ADR 0031)", () => {
    const out = renderDocument(
      <Clipping
        href="https://news.example/a"
        source={{ name: "Lab", fill: "solid", kind: "press" }}
        title={{ text: "T", lang: "en" }}
        seen={{ text: "First seen", at: "2026-11-19T00:00:00Z" }}
        thumb={{ src: "https://img.example.com/a.jpg", width: 400, height: 225 }}
      />,
    );
    expect(out).toContain(
      '<a class="Clipping" href="https://news.example/a"><img class="Clipping-thumb" src="https://img.example.com/a.jpg" alt width="400" height="225" loading="lazy" decoding="async" referrerpolicy="no-referrer"/><span class="Clipping-source">',
    );
  });
});
