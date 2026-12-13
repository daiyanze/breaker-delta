import { describe, expect, test } from "bun:test";
import { plainTitle, plainTitleText } from "./echo-title.ts";

describe("an echo's title on a page", () => {
  test("a post with its link pasted after the text shows the text only", () => {
    expect(
      plainTitleText(
        "A lab's new model reads audio and video together. https://news.example/ai/1054987/a-model",
      ),
    ).toBe("A lab's new model reads audio and video together.");
    expect(plainTitleText("Two posts: https://press.example/a and www.press.example/b")).toBe(
      "Two posts: and",
    );
    expect(plainTitleText("A lab replies -\nhttp://labs.example/reply")).toBe("A lab replies");
  });

  test("a title with no link is left as it is, however long", () => {
    const long = "word ".repeat(60).trim();
    expect(plainTitleText(long)).toBe(long);
    expect(plainTitleText("芯片厂任命新的首席执行官")).toBe("芯片厂任命新的首席执行官");
  });

  test("a title that is only a link keeps it, since a title is never empty", () => {
    expect(plainTitleText("https://press.example/a")).toBe("https://press.example/a");
  });

  test("the language is kept", () => {
    expect(plainTitle({ lang: "en", text: "Hi https://x.example" })).toEqual({
      lang: "en",
      text: "Hi",
    });
  });
});
