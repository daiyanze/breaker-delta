import { describe, expect, test } from "bun:test";
import { type ConfirmData, renderConfirm } from "./index.ts";

// #273: the confirm email holds no text of its own and nothing Gmail strips.

const FIELDS: (keyof ConfirmData)[] = [
  "lang",
  "subject",
  "preview",
  "title",
  "text",
  "button",
  "note",
  "footer",
  "siteName",
  "href",
  "siteHref",
  "siteLabel",
  "unsubscribe",
  "unsubscribeHref",
];

/** Every field a distinct marker, shaped like a URL so the links take it. */
const marked = () =>
  Object.fromEntries(FIELDS.map((f, i) => [f, `https://m${i}x.test/k`])) as unknown as ConfirmData;

/** The text a reader of the HTML sees: body text, title and alt-like attributes. */
function visible(html: string): string {
  const title = html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "";
  const body = html.replace(/<head[\s\S]*?<\/head>/, " ").replace(/<[^>]+>/g, " ");
  return `${title} ${body}`.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
}

describe("the confirm email (issue 273)", () => {
  test("every letter and digit it shows comes from its data", async () => {
    const { html, text } = await renderConfirm(marked());
    for (const out of [visible(html), text]) {
      const rest = out.replace(/https:\/\/m\d+x\.test\/k/gi, " ");
      expect(rest.match(/[\p{L}\p{N}]+/gu)).toBeNull();
    }
  });

  test("the preview line is in the HTML but not in the text version", async () => {
    const data = marked();
    const { html, text } = await renderConfirm(data);
    expect(html).toContain(data.preview);
    expect(text).not.toContain(data.preview);
    expect(text).toContain(data.title);
    expect(text).toContain(data.href);
  });

  test("no CSS variable, no web font: every font stack ends in a generic family", async () => {
    const { html } = await renderConfirm(marked());
    expect(html).not.toContain("var(");
    expect(html).not.toMatch(/@font-face|@import|<link/i);
    const decoded = html.replace(/&quot;/g, "'").replace(/&#x27;/g, "'");
    const stacks = [...decoded.matchAll(/font-family:([^;"]+)/g)].map((m) =>
      (m[1] as string).trim(),
    );
    expect(stacks.length).toBeGreaterThan(0);
    for (const stack of stacks) expect(stack).toMatch(/(serif|sans-serif|system-ui)$/);
  });

  test("600px wide, light only, in the data's language", async () => {
    const { html } = await renderConfirm({ ...marked(), lang: "ja" });
    expect(html).toContain('<html lang="ja"');
    expect(html).toContain('width="600"');
    expect(html).toContain('content="light"');
    expect(html).not.toContain("prefers-color-scheme");
  });
});
