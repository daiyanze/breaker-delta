/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import adStates from "./ClassifiedAd.states.tsx";
import { AD_VARIANTS, ClassifiedAd, type ClassifiedAdProps } from "./ClassifiedAd.tsx";

/** What the box renders to, through the one renderer the site uses. */
function html(node: VNode): string {
  const page = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return page.slice(page.indexOf("<body>") + 6, page.indexOf("</body>"));
}

function state(name: string): ClassifiedAdProps {
  const props = adStates.states[name];
  if (props === undefined) throw new Error(`the ${name} state`);
  return props;
}

describe("a classified", () => {
  test("one link: the small outlined tile with the source's name and time, the title, one line", () => {
    const out = html(<ClassifiedAd {...state("default")} />);
    expect(out).toStartWith(
      '<a class="ClassifiedAd" data-variant="plain" href="https://hackernews.example/item/41001"><span class="SourceTile" data-size="small"><span class="SourceTile-tile" data-fill="outline" aria-hidden="true">',
    );
    expect(out).toEndWith(
      '<span class="SourceTile-name">Hacker News, 13:42</span></span><span class="ClassifiedAd-title" lang="en">Show HN: a terminal that explains its own error messages</span><span class="ClassifiedAd-text">Seeks a second source.</span></a>',
    );
    expect(out.match(/<a /g)).toHaveLength(1);
    expect(out).not.toContain("<bd-island");
    expect(out).not.toContain("style=");
  });

  test("the title is the text it is given, escaped, in its own language", () => {
    const text = "<b>Bold</b> & “quoted”  twice";
    const out = html(<ClassifiedAd {...state("default")} title={{ text, lang: "de" }} />);
    expect(out).toContain(
      '<span class="ClassifiedAd-title" lang="de">&lt;b>Bold&lt;/b> &amp; “quoted”  twice</span>',
    );
  });

  test("the site's own ad has no source", () => {
    const out = html(<ClassifiedAd {...state("own")} />);
    expect(out).toBe(
      '<a class="ClassifiedAd" data-variant="own" href="/about#own"><span class="ClassifiedAd-title" lang="en">Your source here. Add a feed to your own radar.</span><span class="ClassifiedAd-text">Run it locally or on Cloudflare.</span></a>',
    );
  });

  test("every variant has a state", () => {
    const shown = new Set(Object.values(adStates.states).map((p) => p.variant ?? "plain"));
    expect([...shown].sort()).toEqual([...AD_VARIANTS].sort());
  });
});
