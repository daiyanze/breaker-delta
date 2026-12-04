import { describe, expect, test } from "bun:test";
import { SEARCH, tokensCss, typeStyle } from "./index.ts";

// The search page's values (#142): each still drawn so on boards 26 to 28,
// and each a variable for the components' CSS.
const boards = `${import.meta.dir}/../../../../design/boards`;
const read = (name: string) => Bun.file(`${boards}/${name}.dc.html`).text();

describe("the search page's values", () => {
  test("are the ones boards 26, 27 and 28 draw", async () => {
    const s = SEARCH;
    const desk = await read("Search2");
    const phone = await read("Search2Mobile");
    const none = await read("SearchNone2");
    for (const [board, html] of [
      ["Search2", desk],
      ["Search2Mobile", phone],
      ["SearchNone2", none],
    ] as const) {
      const found = (text: string) => ({ board, text, found: html.includes(text) });
      const want = (text: string) => ({ board, text, found: true });
      for (const text of [
        `.q{flex:1 1 ${s.queryBasis};`,
        `font-weight:${s.queryWeight};letter-spacing:${s.queryTracking};padding:0 0 ${s.queryPadding};`,
        `mark{background:var(--sun);color:var(--onsun);padding:0 ${s.mark}}`,
        `text-decoration-thickness:${s.underline};text-underline-offset:${s.underlineOffset}}`,
      ]) {
        expect(found(text)).toEqual(want(text));
      }
      const size = board === "Search2Mobile" ? s.queryPhone : s.query;
      const box = `style="font-size: ${size}; line-height: ${s.queryLine}"`;
      expect(found(box)).toEqual(want(box));
    }
    for (const [html, wave, echo, summary] of [
      [desk, typeStyle("headline-3").size, typeStyle("clip-headline").size, "22px"],
      [phone, s.wavePhone, s.echoPhone, s.summaryPhone],
    ] as const) {
      expect(html).toContain(`font-size: ${wave}; line-height: 1.15; font-weight: 800`);
      expect(html).toContain(`font-size: ${echo}; line-height: 1.2; font-weight: 600`);
      expect(html).toContain(
        `font-size: ${summary}; line-height: 1.5; color: var(--ink2); max-width: ${s.measure}`,
      );
      expect(html).toContain(
        `font-size: ${s.number}; line-height: ${s.numberLine}; font-weight: 900`,
      );
      expect(html).toContain(`flex: 1 1 ${s.textBasis}; min-width: 0`);
    }
    expect(typeStyle("lead-body").size).toBe("22px");
    expect(desk).toContain(`flex: 0 0 ${s.source}; display: flex`);
    expect(none).toContain(`style="width: ${s.art}; max-width: 100%`);
    expect(none).toContain(`stroke-width: ${Number.parseFloat(s.rim)}"`);
  });

  test("are variables for the components' CSS", () => {
    const root = tokensCss().split("\n")[0] ?? "";
    for (const [name, v] of Object.entries(SEARCH)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--search-${kebab}:${v};`);
    }
  });
});
