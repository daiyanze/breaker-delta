/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { Document, renderDocument } from "../../runtime/index.ts";
import { type RelatedWave, RelatedWaves } from "./RelatedWaves.tsx";

// The styles and their tests: `packages/ui/src/styles/clippings.test.ts`.

const WAVE: RelatedWave = {
  href: "/topic/a",
  title: { lang: "en", text: "A wave" },
  height: 180.6,
  formedToday: true,
  fading: false,
  delta: "New today.",
};

function body(...waves: RelatedWave[]): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      <RelatedWaves
        id="related"
        name="Also up right now"
        link={{ href: "/", text: "Back to the front page" }}
        waves={waves}
      />
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

describe("the related waves' markup", () => {
  test("each wave: its height whole, its headline as a link sized by its height, its change", () => {
    const html = body(WAVE);
    expect(html).toContain(
      '<data class="RelatedWaves-number RelatedWaves-new" value="180.6">181</data>',
    );
    expect(html).toContain(
      '<h3 class="Headline-title RelatedWaves-title" data-height="181"><a class="Headline-link" href="/topic/a" lang="en">A wave</a></h3>',
    );
    expect(html).toContain('<p class="RelatedWaves-delta">New today.</p>');
    expect(html).toContain('<a class="Band-link" href="/">Back to the front page</a>');
  });

  test("not formed today, going out, its change not known", () => {
    const { delta: _delta, ...rest } = WAVE;
    const html = body({ ...rest, formedToday: false, fading: true });
    expect(html).toContain('<data class="RelatedWaves-number" ');
    expect(html).toContain('class="Headline-title RelatedWaves-title Headline-fading"');
    expect(html).not.toContain("RelatedWaves-delta");
  });

  test("a headline is text", () => {
    expect(body({ ...WAVE, title: { lang: "en", text: "<b>x" } })).toContain("&lt;b>x</a>");
  });
});

describe("on a source group's page (issue 136)", () => {
  test("a note under the name and no link back", () => {
    const html = renderDocument(
      <Document lang="en" title="T">
        <RelatedWaves id="waves" name="Waves it took part in" note="This week." waves={[WAVE]} />
      </Document>,
    );
    expect(html).toContain('<p class="Band-note">This week.</p>');
    expect(html).not.toContain("Band-link");
    expect(html).not.toContain("data-link");
  });
});
