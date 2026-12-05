import { describe, expect, test } from "bun:test";
import {
  type ConfirmData,
  type MorningData,
  type Rendered,
  renderConfirm,
  renderMorning,
  renderWeekly,
  type WeeklyData,
} from "./index.ts";

// #273, #143: a template holds no text of its own and nothing Gmail strips.

/** A distinct marker per call, shaped like a URL so a link can take it. */
let n = 0;
const m = () => `https://m${n++}x.test/k`;
const MARK = /https:\/\/m\d+x\.test\/k/gi;
const link = () => ({ label: m(), href: m() });
const wave = () => ({ height: m(), title: m(), meta: m(), href: m() });
const frame = (lang = m()) => ({
  lang,
  subject: m(),
  preview: m(),
  siteName: m(),
  dateline: m(),
  tag: m(),
  footer: m(),
  links: [link(), link(), link()],
});

const confirm = (): ConfirmData => ({
  lang: m(),
  subject: m(),
  preview: m(),
  siteName: m(),
  footer: m(),
  siteHref: m(),
  siteLabel: m(),
  unsubscribe: m(),
  unsubscribeHref: m(),
  title: m(),
  text: m(),
  button: m(),
  href: m(),
  note: m(),
});
const morning = (): MorningData => ({
  ...frame(),
  lead: { kicker: m(), title: m(), height: m(), summary: m(), meta: m(), link: link() },
  also: { title: m(), waves: [wave(), wave(), wave(), wave()] },
  verdicts: { title: m(), lines: [m()], link: link() },
  ebb: m(),
  front: link(),
});
const weekly = (): WeeklyData => ({
  ...frame(),
  sea: {
    title: m(),
    text: m(),
    days: Array.from({ length: 7 }, (_, i) => ({ name: m(), count: i, label: m() })),
  },
  tallest: { title: m(), waves: Array.from({ length: 7 }, wave) },
  verdicts: {
    title: m(),
    text: m(),
    items: [{ title: m(), text: m(), outcome: m() }],
    next: m(),
    link: link(),
  },
  now: link(),
});

const EMAILS: [string, () => Promise<Rendered>][] = [
  ["confirm", () => renderConfirm(confirm())],
  ["morning", () => renderMorning(morning())],
  ["weekly", () => renderWeekly(weekly())],
];

/** The text a reader of the HTML sees: body text and title. */
function visible(html: string): string {
  const title = html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "";
  const body = html.replace(/<head[\s\S]*?<\/head>/, " ").replace(/<[^>]+>/g, " ");
  return `${title} ${body}`.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
}

describe("the emails' templates (issues 273 and 143)", () => {
  for (const [name, render] of EMAILS) {
    test(`${name}: every letter and digit it shows comes from its data`, async () => {
      const { html, text } = await render();
      for (const out of [visible(html), text]) {
        expect(out.replace(MARK, " ").match(/[\p{L}\p{N}]+/gu)).toBeNull();
      }
    });

    test(`${name}: no CSS variable, no web font, no image, no motion`, async () => {
      const { html } = await render();
      expect(html).not.toContain("var(");
      expect(html).not.toMatch(
        /@font-face|@import|<link|<img|<svg|<script|animation\s*:|transition\s*:/i,
      );
      const decoded = html.replace(/&quot;/g, "'").replace(/&#x27;/g, "'");
      const stacks = [...decoded.matchAll(/font-family:([^;"]+)/g)].map((x) =>
        (x[1] as string).trim(),
      );
      expect(stacks.length).toBeGreaterThan(0);
      for (const stack of stacks) expect(stack).toMatch(/(serif|sans-serif|system-ui)$/);
    });

    test(`${name}: 600px wide, light only, in the data's language`, async () => {
      const { html } = await (name === "confirm"
        ? renderConfirm({ ...confirm(), lang: "ja" })
        : name === "morning"
          ? renderMorning({ ...morning(), lang: "ja" })
          : renderWeekly({ ...weekly(), lang: "ja" }));
      expect(html).toContain('<html lang="ja"');
      expect(html).toContain('width="600"');
      expect(html).toContain('content="light"');
      expect(html).not.toContain("prefers-color-scheme");
    });
  }

  test("the preview line is in the HTML but not in the text version", async () => {
    const data = confirm();
    const { html, text } = await renderConfirm(data);
    expect(html).toContain(data.preview);
    expect(text).not.toContain(data.preview);
    expect(text).toContain(data.title);
    expect(text).toContain(data.href);
  });

  test("the footer's links, the unsubscribe link among them, are in both versions", async () => {
    const data = morning();
    const { html, text } = await renderMorning(data);
    for (const l of data.links) {
      expect(html).toContain(`href="${l.href}"`);
      expect(text).toContain(l.href);
    }
  });
});
