/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import newsstandStates from "./Newsstand.states.tsx";
import { Newsstand, type NewsstandProps } from "./Newsstand.tsx";

// How many papers show, and its styles: `packages/ui/src/styles/newsstand.test.ts`.

const { default: latest, older } = newsstandStates.states as Record<string, NewsstandProps> & {
  default: NewsstandProps;
  older: NewsstandProps;
};
const html = (p: NewsstandProps) => renderDocument(<Newsstand {...p} />);
/** The stand alone, without the Back issues drawer after it (`BackIssues.test.tsx`). */
const stand = (p: NewsstandProps) => {
  const out = html(p);
  return out.slice(0, out.indexOf('<div class="Newsstand-issues">'));
};

describe("the newsstand", () => {
  test("the sign, the awning, the papers newest first, the next edition, the counter, the drawer", () => {
    const out = stand(latest);
    expect(out).toContain(
      '<section class="Newsstand" aria-label="Newsstand"><div class="Newsstand-roof"><h2 class="Newsstand-sign">The 14:00 edition</h2><div class="Newsstand-cat"><bd-island name="NewsstandCat"',
    );
    const times = [...out.matchAll(/EditionPaper-time">([\d:]+)</g)].map((m) => m[1]);
    expect(times).toEqual(latest.papers.map((p) => p.time));
    expect(times[0]).toBe("14:00");
    expect(out.indexOf('name="NextEdition"')).toBeGreaterThan(out.indexOf("</ol>"));
    expect(out).toEndWith('<div class="Newsstand-counter" aria-hidden="true"></div>');
    expect(html(latest)).toContain(
      '<div class="Newsstand-counter" aria-hidden="true"></div><div class="Newsstand-issues"><details class="BackIssues">',
    );
    expect(html(latest)).toEndWith("</details></div></section>");
  });

  test("the awning is a drawing: 26 stripes on desktop and 8 on phones, every other red", () => {
    const [desktop = "", phone = ""] =
      html(latest).match(/<svg class="Newsstand-awning .*?<\/svg>/g) ?? [];
    const count = (svg: string) => [
      svg.match(/class="Newsstand-stripe/g)?.length,
      svg.match(/Newsstand-stripe-red/g)?.length,
    ];
    expect(count(desktop)).toEqual([26, 13]);
    expect(count(phone)).toEqual([8, 4]);
    for (const svg of [desktop, phone]) expect(svg).toContain('aria-hidden="true"');
  });

  test("the way back is on an older edition only, in the sign's own row", () => {
    expect(html(latest)).not.toContain("Newsstand-back");
    expect(html(older)).toContain(
      '<h2 class="Newsstand-sign">The 13:00 edition</h2><a class="Newsstand-back" href="/"><span class="Newsstand-long">Back to the latest edition</span><span class="Newsstand-short" aria-hidden="true">Latest</span></a><div class="Newsstand-cat">',
    );
  });

  test("the cat lies at the roof's right end, after the sign and the way back (issue 118)", () => {
    for (const p of Object.values(newsstandStates.states)) {
      const roof =
        /<div class="Newsstand-roof">([\s\S]*?)<\/div><svg class="Newsstand-awning/.exec(
          html(p),
        )?.[1] ?? "";
      expect(roof).toMatch(
        /<div class="Newsstand-cat"><bd-island name="NewsstandCat" props="\{\}">[\s\S]*<\/bd-island><\/div>$/,
      );
      expect(roof.match(/name="NewsstandCat"/g)).toHaveLength(1);
    }
  });

  test("one paper is selected, and only the papers and the way back are links", () => {
    for (const p of Object.values(newsstandStates.states)) {
      const out = stand(p);
      expect(out.match(/aria-current="true"/g)).toHaveLength(1);
      expect(out.match(/<a /g)).toHaveLength(p.papers.length + (p.back === undefined ? 0 : 1));
    }
  });
});
