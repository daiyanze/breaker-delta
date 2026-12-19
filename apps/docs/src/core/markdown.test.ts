import { describe, expect, test } from "bun:test";
import { PAGES } from "./content.gen.ts";
import type { DocPage } from "./content.ts";
import { createDocs } from "./docs.ts";
import { pathIn } from "./languages.ts";
import { markdownPath, pagePathOf } from "./markdown.ts";

// AgentReady (agentready.org): the docs as Markdown for agents, llms.txt,
// and code blocks that say their language.

const page: DocPage = {
  lang: "en",
  path: "/api",
  title: "The read API.",
  summary: "What it serves.",
  updated: "2026-12-19",
  group: "reference",
  order: 1,
  sections: [
    {
      id: "one",
      heading: "What it serves",
      body: [
        [
          "See ",
          { text: "running", href: "/running#models" },
          " and ",
          { text: "x", href: "https://example.com/" },
          ", ",
          { text: "GET", code: true },
          ".",
        ],
        { list: ["one", [{ text: "two", strong: true }]] },
        { code: "bun install\n", lang: "sh" },
        { table: { head: ["Path", "What"], rows: [[[{ text: "/a|b", code: true }], "A"]] } },
        { note: ["Careful."] },
      ],
    },
  ],
};
const docs = createDocs([
  page,
  { ...page, lang: "ja", title: "API。" },
  { ...page, path: "/", title: "Home.", order: 0, group: "start" },
  { ...page, path: "/running", order: 2 },
]);
const get = (path: string) => docs.fetch(new Request(`https://docs.test${path}`));

describe("the docs for agents (AgentReady)", () => {
  test("a page's Markdown address and back", () => {
    expect(markdownPath("/")).toBe("/index.md");
    expect(markdownPath("/api")).toBe("/api.md");
    expect(pagePathOf("/index.md")).toBe("/");
    expect(pagePathOf("/api.md")).toBe("/api");
    expect(pagePathOf("/api")).toBeNull();
  });

  test("a page is Markdown at its address with .md, links made absolute to their Markdown", async () => {
    const res = await get("/api.md");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toStartWith("text/markdown");
    const md = await res.text();
    expect(md).toStartWith("# The read API\n\n> What it serves.");
    expect(md).toContain("## What it serves");
    expect(md).toContain(
      "See [running](https://docs.test/running.md#models) and [x](https://example.com/), `GET`.",
    );
    expect(md).toContain("- one\n- **two**");
    expect(md).toContain("```sh\nbun install\n```");
    expect(md).toContain("| Path | What |\n| --- | --- |\n| `/a\\|b` | A |");
    expect(md).toContain("> Careful.");
  });

  test("a page in another language links in that language; a missing one is a 404", async () => {
    const md = await (await get("/ja/api.md")).text();
    expect(md).toStartWith("# API");
    expect(md).toContain("(https://docs.test/ja/running.md#models)");
    expect((await get("/index.md")).status).toBe(200);
    expect((await get("/nothing.md")).status).toBe(404);
  });

  test("llms.txt lists the pages by group with their Markdown and summaries", async () => {
    const res = await get("/llms.txt");
    expect(res.headers.get("content-type")).toStartWith("text/markdown");
    const body = await res.text();
    expect(body).toStartWith("# Breaker Delta docs\n");
    expect(body).toContain("- [The read API](https://docs.test/api.md): What it serves.");
    expect(body).toContain("https://docs.test/llms-full.txt");
    const full = await (await get("/llms-full.txt")).text();
    expect(full).toContain("# Home");
    expect(full).toContain("# The read API");
  });

  test("a page names its Markdown and llms.txt, in its head and a Link header", async () => {
    const res = await get("/ja/api");
    expect(res.headers.get("link")).toBe('</llms.txt>; rel="alternate"; type="text/markdown"');
    const html = await res.text();
    expect(html).toContain('<link rel="alternate" type="text/markdown" href="/ja/api.md"/>');
    expect(html).toContain(
      '<link rel="alternate" type="text/markdown" title="llms.txt" href="/llms.txt"/>',
    );
    expect((await get("/api.md")).headers.get("link")).toBeNull();
  });

  test("every real page's Markdown has its title, and every fenced code block its language", async () => {
    const real = createDocs();
    for (const p of PAGES) {
      const at = `https://docs.test${pathIn(markdownPath(p.path), p.lang)}`;
      const md = await (await real.fetch(new Request(at))).text();
      expect(md).toStartWith("# ");
    }
    const html = await (await real.fetch(new Request("https://docs.test/self-hosting"))).text();
    const codes = html.match(/<pre class="TextPage-pre"[^>]*><code[^>]*>/g) ?? [];
    expect(codes.length).toBeGreaterThan(0);
    for (const c of codes) expect(c).toContain('class="language-');
  });
});
