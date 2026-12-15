/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import newsStates from "./NewsImage.states.tsx";
import { NewsImage, type NewsImageProps } from "./NewsImage.tsx";

const html = (p: NewsImageProps) =>
  renderDocument(<NewsImage {...p} />).replace("<!doctype html>", "");

function state(name: string): NewsImageProps {
  const props = newsStates.states[name];
  if (props === undefined) throw new Error(`no state ${name}`);
  return props;
}

describe("news image (ADR 0031)", () => {
  test("the picture first, the image over it, then the credit linking to the echo", () => {
    const out = html({
      image: { src: "https://img.example.com/a.jpg", width: 1200, height: 675 },
      art: { seed: "a", swell: 0.5 },
      credit: { text: "Image: example.com", href: "https://example.com/a" },
    });
    expect(out).toStartWith(
      '<figure class="NewsImage"><div class="NewsImage-frame"><svg class="WaveArt"',
    );
    expect(out).toContain(
      '</svg><img class="NewsImage-image" src="https://img.example.com/a.jpg" alt width="1200" height="675" loading="lazy" decoding="async" referrerpolicy="no-referrer"/></div>',
    );
    expect(out).toEndWith(
      '<figcaption class="NewsImage-credit"><a class="NewsImage-source" href="https://example.com/a">Image: example.com</a></figcaption></figure>',
    );
  });

  // An empty alt (the image is the story's, its subject unknown) is written as a bare `alt`.
  test("on the first screen it loads at once; a size it does not know is left out", () => {
    const out = html({
      image: { src: "https://img.example.com/a.jpg", width: null, height: null },
      art: { seed: "a", swell: 0 },
      credit: { text: "Image: example.com", href: "https://example.com/a" },
      eager: true,
    });
    expect(out).toContain(
      '<img class="NewsImage-image" src="https://img.example.com/a.jpg" alt loading="eager"',
    );
  });

  test("with no image, the picture alone and a credit with no link", () => {
    const out = html(state("art"));
    expect(out).not.toContain("<img");
    expect(out).not.toContain("<a ");
    expect(out).toContain(
      '<figcaption class="NewsImage-credit">Picture: Breaker Delta</figcaption>',
    );
  });

  test("an address is written escaped, never as markup", () => {
    const out = html({
      image: { src: 'https://img.example.com/"><script>x</script>', width: null, height: null },
      art: { seed: "a", swell: 0 },
      credit: { text: "<b>x</b>", href: "https://example.com/a" },
    });
    expect(out).not.toContain("<script>");
    expect(out).not.toContain("<b>");
  });

  test("its states", () => {
    expect(Object.keys(newsStates.states)).toEqual([
      "default",
      "art",
      "calm",
      "rough",
      "broken",
      "tall",
      "long",
      "zh",
      "ja",
    ]);
    for (const props of Object.values(newsStates.states)) {
      const out = html(props);
      expect(out.match(/<svg class="WaveArt"/g)).toHaveLength(1);
      expect(out.match(/<img /g)?.length ?? 0).toBe(props.image === undefined ? 0 : 1);
    }
  });
});
