import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { OUT, parsePage, readGuide, render, sectionId, target } from "./generate-content.ts";

const page = (
  body: string,
  meta = "title: T.\nsummary: S.\nupdated: 2026-12-11\ngroup: reading\norder: 1",
) => `---\n${meta}\n---\n\n${body}`;

test("content.gen.ts is up to date with docs/guide (run bun apps/docs/scripts/generate-content.ts)", () => {
  expect(readFileSync(OUT, "utf8")).toBe(render(readGuide()));
});

describe("a page", () => {
  test("front matter, sections, paragraphs, lists, bold and links", () => {
    const p = parsePage(
      "en",
      "intro",
      page(
        "## First part\n\nSome *plain* text with `code`\nover two lines.\n\n- **Bold** lead, [a page](other.md#x).\n- [Out](https://example.com)\n\n## 第二",
        "title: T.\nsummary: S.\nupdated: 2026-12-11\ngroup: start\norder: 5\nnav: Intro",
      ),
    );
    expect(p).toEqual({
      lang: "en",
      path: "/intro",
      title: "T.",
      summary: "S.",
      updated: "2026-12-11",
      nav: "Intro",
      group: "start",
      order: 5,
      sections: [
        {
          id: "first-part",
          heading: "First part",
          body: [
            ["Some plain text with ", { text: "code", code: true }, " over two lines."],
            {
              list: [
                [
                  { text: "Bold", strong: true },
                  " lead, ",
                  { text: "a page", href: "/other#x" },
                  ".",
                ],
                [{ text: "Out", href: "https://example.com" }],
              ],
            },
          ],
        },
        { id: "s2", heading: "第二", body: [] },
      ],
    });
  });

  test("code blocks and numbered lists (issue 563)", () => {
    const p = parsePage(
      "en",
      "a",
      page("## A\n\n```sh\nbun install\nbun run local\n```\n\n1. One.\n2. Two."),
    );
    expect(p.sections[0]?.body).toEqual([
      {
        code: "bun install\nbun run local",
        lang: "sh",
        parts: [
          { text: "bun", kind: "keyword" },
          " install\n",
          { text: "bun", kind: "keyword" },
          " run local",
        ],
      },
      { ordered: true, list: ["One.", "Two."] },
    ]);
  });

  test("a JSON block is laid out two spaces deep; JSON that does not parse fails", () => {
    const body = parsePage("en", "a", page('## A\n\n```json\n[{ "a": 1, "b": null }]\n```'))
      .sections[0]?.body[0];
    expect(body !== undefined && typeof body === "object" && "code" in body ? body.code : "").toBe(
      '[\n  {\n    "a": 1,\n    "b": null\n  }\n]',
    );
    expect(() => parsePage("en", "a", page('## A\n\n```json\n{ "a": 1, }\n```'))).toThrow(
      "not JSON",
    );
  });

  test("a code block with no language is plain; one in a language it cannot colour fails", () => {
    expect(parsePage("en", "a", page("## A\n\n```\nhost {\n}\n```")).sections[0]?.body).toEqual([
      { code: "host {\n}" },
    ]);
    expect(() => parsePage("en", "a", page("## A\n\n```python\nprint(1)\n```"))).toThrow(
      "code in python",
    );
  });

  test("a table: the heading row, then rows of cells with links", () => {
    const p = parsePage(
      "en",
      "a",
      page("## A\n\n| | One | Two |\n| --- | --- | --- |\n| Cost | Free | [See](b.md) |"),
    );
    expect(p.sections[0]?.body).toEqual([
      {
        table: {
          head: ["", "One", "Two"],
          rows: [["Cost", "Free", [{ text: "See", href: "/b" }]]],
        },
      },
    ]);
  });

  test("a note: GitHub's alert syntax, a warning keeps its tone", () => {
    const p = parsePage(
      "en",
      "a",
      page(
        "## A\n\n> [!NOTE]\n> One, [see](b.md).\n>\n> Two.\n\n> [!WARNING] **Paid** plan.\n\n> [!TIP]\n> Three.",
      ),
    );
    expect(p.sections[0]?.body).toEqual([
      { note: [["One, ", { text: "see", href: "/b" }, "."], "Two."] },
      { note: [[{ text: "Paid", strong: true }, " plan."]], tone: "warning" },
      { note: ["Three."] },
    ]);
    expect(() => parsePage("en", "a", page("## A\n\n> [!NOTE]\n> - a list"))).toThrow(
      "a note holds paragraphs only",
    );
    expect(() => parsePage("en", "a", page("## A\n\n> [!NOTE]\n> [x](nowhere)"))).toThrow(
      "neither absolute nor another page",
    );
  });

  test("cards name pages, as paths", () => {
    const p = parsePage(
      "en",
      "index",
      page(
        "## A",
        "title: T.\nsummary: S.\nupdated: 2026-12-11\ngroup: start\norder: 0\ncards: reading desk",
      ),
    );
    expect(p.cards).toEqual(["/reading", "/desk"]);
  });

  test("index.md is the first page, at /", () => {
    expect(parsePage("en", "index", page("## A\n\nx")).path).toBe("/");
    expect(target("index.md", "f:1")).toBe("/");
  });

  test("what the page component cannot show fails, by file and line", () => {
    expect(() => parsePage("en", "a", page("## A\n\n> quoted"))).toThrow(
      "docs/guide/en/a.md:11: blockquote",
    );
    expect(() => parsePage("en", "a", page("## A\n\n### Sub"))).toThrow("heading 3");
    expect(() => parsePage("en", "a", page("## A\n\n<b>x</b>"))).toThrow("html");
    expect(() => parsePage("en", "a", page("## A\n\n![i](x.png)"))).toThrow("image");
    expect(() => parsePage("en", "a", page("Before.\n\n## A"))).toThrow(
      "before the first ## heading",
    );
    expect(() => parsePage("en", "a", page("## A\n\n- one\n\n  two"))).toThrow("one paragraph");
  });

  test("front matter and links are checked", () => {
    expect(() => parsePage("en", "a", "## A")).toThrow("no front matter");
    expect(() => parsePage("en", "a", page("## A", "title: T.\nsummary: S.\norder: 1"))).toThrow(
      "needs updated",
    );
    expect(() =>
      parsePage(
        "en",
        "a",
        page("## A", "title: T.\nsummary: S.\nupdated: 11 Dec\ngroup: start\norder: 1"),
      ),
    ).toThrow("YYYY-MM-DD");
    expect(() =>
      parsePage("en", "a", page("## A", "title: T.\nsummary: S.\nupdated: 2026-12-11\norder: 1")),
    ).toThrow("needs group");
    expect(() =>
      parsePage(
        "en",
        "a",
        page("## A", "title: T.\nsummary: S.\nupdated: 2026-12-11\ngroup: misc\norder: 1"),
      ),
    ).toThrow('group "misc" is not one of');
    expect(() => parsePage("en", "a", page("## A\n\n[x](../README.md)"))).toThrow(
      "neither absolute nor another page",
    );
    expect(() => parsePage("en", "a", page("## A\n\nx\n\n## A"))).toThrow(
      "two sections have the id a",
    );
  });

  test("a section id is ASCII words, or its place", () => {
    expect(sectionId("Run it on Cloudflare!", 0)).toBe("run-it-on-cloudflare");
    expect(sectionId("模型", 2)).toBe("s3");
  });
});

describe("Traditional Chinese (ADR 0032)", () => {
  const pages = readGuide();
  const of = (lang: string) => pages.filter((p) => p.lang === lang);

  test("every Simplified page has its Traditional page, converted, at the same path", () => {
    expect(of("zh-Hant").map((p) => p.path)).toEqual(of("zh").map((p) => p.path));
    const api = of("zh-Hant").find((p) => p.path === "/api");
    expect(api?.title).toBe("讀取 API。");
    // An address on the Simplified site is the Traditional site's.
    expect(JSON.stringify(of("zh-Hant"))).not.toContain("/zh-hans/");
    expect(JSON.stringify(of("zh-Hant"))).toContain("/zh-hant/feed.xml");
  });
});
