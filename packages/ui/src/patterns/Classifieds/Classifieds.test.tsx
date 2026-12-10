/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import classifiedsStates from "./Classifieds.states.tsx";
import { Classifieds, type ClassifiedsProps } from "./Classifieds.tsx";

/** What the section renders to, through the one renderer the site uses. */
function html(node: VNode): string {
  const page = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return page.slice(page.indexOf("<body>") + 6, page.indexOf("</body>"));
}

function state(name: string): ClassifiedsProps {
  const props = classifiedsStates.states[name];
  if (props === undefined) throw new Error(`the ${name} state`);
  return props;
}

const variants = (out: string) =>
  [...out.matchAll(/class="ClassifiedAd" data-variant="(\w+)"/g)].map((m) => m[1]);

describe("the classifieds", () => {
  test("a band: the note, the bottle, a list of boxes, then the link", () => {
    const out = html(<Classifieds {...state("default")} />);
    expect(out).toStartWith(
      '<section class="Band" aria-labelledby="band-classifieds" data-link><div class="Band-rail" data-art><div class="Band-heading"><h2 id="band-classifieds" class="Band-name">Classifieds</h2><p class="Band-note">Echoes with one source so far, each seeking a second.</p></div><svg class="Classifieds-bottle" viewBox="0 0 260 160" role="img" aria-label="A message in a bottle floating on the sea">',
    );
    expect(out).toContain(
      '<div class="Band-body"><div class="Classifieds"><ul class="Classifieds-list"><li class="Classifieds-item"><a class="ClassifiedAd"',
    );
    expect(out).toEndWith(
      '</ul></div></div><a class="Band-link" href="/echoes">Read all 214 echoes</a></section>',
    );
    expect(out.match(/<svg class="Classifieds-bottle"/g)).toHaveLength(1);
    expect(out).not.toContain("style=");
  });

  test("the second box is the sun one, the fourth the inverse one, the last the site's own", () => {
    expect(variants(html(<Classifieds {...state("default")} />))).toEqual([
      "plain",
      "sun",
      "plain",
      "inverse",
      "plain",
      "plain",
      "own",
    ]);
    expect(variants(html(<Classifieds {...state("one")} />))).toEqual(["plain", "own"]);
  });

  test("the boxes keep the order and the titles they are given; each form has its line", () => {
    const props = state("default");
    const out = html(<Classifieds {...props} echoes={[...props.echoes].reverse()} />);
    const titles = [...out.matchAll(/<span class="ClassifiedAd-title" lang="en">([^<]*)</g)].map(
      (m) => m[1] as string,
    );
    expect(titles).toEqual([
      ...props.echoes.map((e) => e.title.text).reverse(),
      props.own.title.text,
    ]);
    const lines = [...out.matchAll(/<span class="ClassifiedAd-text">([^<]*)</g)].map((m) => m[1]);
    const { plain, sun, inverse } = props.seeks;
    expect(lines).toEqual([plain, sun, plain, inverse, plain, plain, props.own.text]);
  });

  test("with no echo waiting: the name, one sentence and the link; no box, note or bottle", () => {
    expect(html(<Classifieds {...state("none")} />)).toBe(
      '<section class="Band" aria-labelledby="band-classifieds" data-link><div class="Band-rail"><h2 id="band-classifieds" class="Band-name">Classifieds</h2></div><div class="Band-body"><div class="Classifieds"><p class="Classifieds-none">No echo is waiting for a second source.</p></div></div><a class="Band-link" href="/echoes">Read all 214 echoes</a></section>',
    );
  });

  test("children come after the boxes, and after the sentence", () => {
    for (const name of ["default", "none"]) {
      const out = html(
        <Classifieds {...state(name)}>
          <em>after</em>
        </Classifieds>,
      );
      expect(out).toMatch(/<\/(?:ul|p)><em>after<\/em><\/div><\/div><a class="Band-link"/);
    }
  });
});

describe("on the Echoes page, issue 135", () => {
  test("no link: the band has no data-link and ends with its body", () => {
    const out = html(<Classifieds {...state("echoes")} />);
    expect(out).toStartWith('<section class="Band" aria-labelledby="band-classifieds"><div');
    expect(out).not.toContain("Band-link");
    expect(out).toEndWith("</div></div></section>");
    const none = html(<Classifieds {...state("echoes")} echoes={[]} />);
    expect(none).not.toContain("Band-link");
    expect(none).toContain(
      '<p class="Classifieds-none">No echo is waiting for another source.</p>',
    );
  });

  test("the first screen: eleven boxes and the site's own ad, then the link to the next batch (issue 517)", () => {
    const props = state("echoes");
    expect(props.echoes).toHaveLength(11);
    const out = html(<Classifieds {...props} />);
    expect(variants(out)).toEqual([
      "plain",
      "sun",
      "plain",
      "inverse",
      ...Array(7).fill("plain"),
      "own",
    ]);
    expect(out).not.toContain("<details");
    expect(out).not.toContain("Classifieds-rest");
    expect(out).toContain(
      '</ul><p class="Classifieds-more"><a class="Button" href="/echoes?boxes=35#classifieds">Show 24 more</a></p>',
    );
  });

  test("past the first screen, the rest in columns of their own, then the link (issue 517)", () => {
    const props = state("loaded");
    expect(props.echoes).toHaveLength(14);
    const out = html(<Classifieds {...props} />);
    const [first = "", rest = ""] = out.split('<div class="Classifieds-rest">');
    expect(variants(first)).toEqual([
      "plain",
      "sun",
      "plain",
      "inverse",
      ...Array(7).fill("plain"),
      "own",
    ]);
    expect(variants(rest)).toEqual(["plain", "plain", "plain"]);
    expect(rest).toContain(
      '</ul></div><p class="Classifieds-more"><a class="Button" href="/echoes?boxes=59#classifieds">Show 24 more</a></p>',
    );
    const ids = [...out.matchAll(/href="https:\/\/source\.example\/item\/(e\d+)"/g)].map(
      (m) => m[1],
    );
    expect(ids).toEqual(props.echoes.slice(6).map((e) => e.id));
  });

  test("without paged (the front page), every box in one list, the site's ad last (issue 517)", () => {
    const props = state("many");
    expect(props.echoes).toHaveLength(14);
    const out = html(<Classifieds {...props} />);
    expect(out).not.toContain("Classifieds-rest");
    expect(variants(out)).toEqual([
      "plain",
      "sun",
      "plain",
      "inverse",
      ...Array(10).fill("plain"),
      "own",
    ]);
  });

  test("no more, no link", () => {
    const { more: _, ...all } = state("loaded");
    const out = html(<Classifieds {...all} />);
    expect(out).not.toContain("Classifieds-more");
    expect(out).toContain('<div class="Classifieds-rest">');
  });
});
