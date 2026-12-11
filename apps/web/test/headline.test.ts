import { describe, expect, test } from "bun:test";
import { HEADLINE_MAX, headlineText } from "../../../packages/queries/src/headline.ts";

describe("a source's title as a topic's name", () => {
  test("a title with no link is kept as it is", () => {
    expect(headlineText("Chipmaker names a new chief")).toBe("Chipmaker names a new chief");
  });

  test("links are taken out, with the separators they leave", () => {
    expect(
      headlineText("A lab opens a chip plant https://press.example/a/b?utm_source=feed&x=1"),
    ).toBe("A lab opens a chip plant");
    expect(headlineText("Read this: https://press.example/a — and www.press.example/b")).toBe(
      "Read this: — and",
    );
    expect(headlineText("A lab replies -\nhttp://labs.example/reply")).toBe("A lab replies");
  });

  test("a title that is only a link is kept, so a name is never empty", () => {
    expect(headlineText("https://press.example/a")).toBe("https://press.example/a");
  });

  test("a long title is cut at a word, with an ellipsis", () => {
    const long = `${"word ".repeat(40)}end`;
    const name = headlineText(long);
    expect([...name].length).toBeLessThanOrEqual(HEADLINE_MAX);
    expect(name.endsWith("word…")).toBe(true);
  });

  test("a title in a language without spaces is cut at the limit", () => {
    const name = headlineText("波".repeat(150));
    expect([...name].length).toBe(HEADLINE_MAX);
    expect(name.endsWith("…")).toBe(true);
  });

  test("a title at the limit is not cut", () => {
    const exact = "a".repeat(HEADLINE_MAX);
    expect(headlineText(exact)).toBe(exact);
  });
});
