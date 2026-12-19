/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import { FOOTER_SCENE } from "../../tokens/index.ts";
import { LAMP } from "../LandingHero/scene.tsx";
import footerStates from "./Footer.states.tsx";
import { Footer, type FooterProps } from "./Footer.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

function state(name: string): FooterProps {
  const s = footerStates.states[name];
  if (s === undefined) throw new Error(`no state ${name}`);
  return s;
}

const props = state("default");
// The footer's motion (the drift, the short beam's turn, the boat, reduced
// motion) is checked in `styles/styles.test.ts`.

describe("footer markup", () => {
  test("a footer landmark: the form, the named links, the drawing, the notes", () => {
    const html = body(<Footer {...props} />);
    expect(html).toStartWith('<footer class="Footer">');
    // The form is the SubscribeForm island (#145), with the footer's field id.
    expect(html).toContain('<div class="Footer-top"><bd-island name="SubscribeForm"');
    expect(html).toContain('<div class="Footer-sea"><div class="Footer-sky">');
    expect(html).toContain('<form class="SubscribeForm-form" method="post" action="/subscribe">');
    const id =
      /<label class="SubscribeForm-label" for="(footer-email-[^"]+)">One email a day, with the new waves.<\/label>/.exec(
        html,
      )?.[1];
    expect(id).toBeDefined();
    expect(html).toContain(`id="${id}" name="email" type="email" autocomplete="email"`);
    expect(html).toContain('<button class="SubscribeForm-submit" type="submit">Subscribe</button>');
    expect(html).toContain('<nav class="Footer-nav" aria-label="Footer">');
    expect(html).toContain(
      'role="img" aria-label="A lighthouse on a rock sweeps its beam over rolling waves and a small sailboat"',
    );
    expect(html).toContain('<span class="Footer-note">Breaker Delta is open source.</span>');
  });

  test("the links stand in titled columns, each a list read downwards (owner, 2026-12-19)", () => {
    const html = body(<Footer {...props} />);
    expect(html).toContain(
      '<div class="Footer-brand"><p class="Footer-brand-name">Breaker Delta</p>' +
        '<p class="Footer-brand-line">News that independent sources agree on.</p></div>',
    );
    const titles = [...html.matchAll(/<h2 class="Footer-group-title" id="([^"]+)">([^<]+)<\/h2>/g)];
    expect(titles.map((m) => m[2])).toEqual(["Read", "Subscribe", "Data and open source", "About"]);
    // Each list is named by its title.
    for (const m of titles) expect(html).toContain(`aria-labelledby="${m[1]}"`);
    expect(html).toContain(
      '<ul class="Footer-group-list"><li><a class="Footer-link" href="/">Front page</a></li>' +
        '<li><a class="Footer-link" href="/waves">Ranking</a></li>',
    );
    expect(html).toContain(
      '<a class="Footer-link" href="https://github.com/daiyanze/breakerdelta">GitHub</a>',
    );
  });

  test("a column with no link is left out, and with no brand the columns stand alone", () => {
    const html = body(<Footer {...state("bare")} />);
    expect(html).not.toContain("Footer-brand");
    expect(html).not.toContain(">Subscribe</h2>");
    expect(html.match(/class="Footer-group"/g)).toHaveLength(3);
  });

  test("a link's rel is written when it has one", () => {
    const html = body(
      <Footer
        {...state("no-form")}
        columns={[
          {
            title: "Follow",
            links: [{ href: "https://social.example/@bd", label: "Mastodon", rel: "me" }],
          },
        ]}
      />,
    );
    expect(html).toContain(
      '<a class="Footer-link" href="https://social.example/@bd" rel="me">Mastodon</a>',
    );
  });

  test("no subscribe prop, no form", () => {
    const html = body(<Footer {...state("no-form")} />);
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<input");
    expect(html).toContain('<nav class="Footer-nav"');
  });

  test("an anchor is the id of the block with the form; left out, the block has none", () => {
    expect(body(<Footer {...state("default")} anchor="subscribe" />)).toContain(
      '<div class="Footer-top" id="subscribe">',
    );
    expect(body(<Footer {...state("default")} />)).toContain('<div class="Footer-top">');
  });

  test("a link in the bar comes after the notes, a link with its label (issue 155)", () => {
    const html = body(<Footer {...state("bar-link")} />);
    expect(html).toContain(
      '<div class="Footer-notes"><span class="Footer-note">© 2026 Breaker Delta</span>' +
        '<span class="Footer-note">Breaker Delta is open source.</span>' +
        '<a class="Footer-bar-link Footer-note" href="#cookie-choice">Cookie choice</a></div>',
    );
    expect(body(<Footer {...props} />)).not.toContain("Footer-bar-link");
  });

  test("text is text", () => {
    const html = body(<Footer {...props} notes={["<b>&"]} art={'"x"'} />);
    expect(html).toContain('<span class="Footer-note">&lt;b>&amp;</span>');
    expect(html).toContain('aria-label="&quot;x&quot;"');
  });

  test("two footers on one page, as in the catalog, give their fields different ids", () => {
    const html = body(
      <>
        <Footer {...props} />
        <Footer {...state("zh")} />
      </>,
    );
    const ids = [...html.matchAll(/ id="(footer-email-[^"]+)" name="email"/g)].map((m) => m[1]);
    const fors = [...html.matchAll(/ for="(footer-email-[^"]+)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(fors).toEqual(ids);
  });

  test("every state renders a footer", () => {
    for (const state of Object.values(footerStates.states)) {
      expect(body(<Footer {...state} />)).toStartWith('<footer class="Footer">');
    }
  });
});

const css = await Bun.file(`${import.meta.dir}/Footer.css`).text();
const px = (v: string) => Number.parseFloat(v);

describe("the picture (owner, 2026-12-13)", () => {
  const html = body(<Footer {...props} />);

  test("no rule and no bar of its own: the sky with the form, the water, the deep with links and notes", () => {
    expect(css.split("  .Footer-sea {")[1]).not.toContain("border-top");
    expect(html).not.toContain("data-rule");
    const order = [
      "Footer-sky",
      "Footer-top",
      "Footer-water",
      "Footer-bar",
      "Footer-nav",
      "Footer-notes",
    ];
    const at = order.map((c) => html.indexOf(`class="${c}"`));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((x, y) => x - y)).toEqual(at);
  });

  test("the lamp in the drawing is where the supplement says the beams start", () => {
    // The shared lighthouse, moved and scaled into the footer's 420 × 280 units.
    const at = /<g transform="translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)">/.exec(html);
    expect(at).not.toBeNull();
    const [tx, ty, scale] = (at ?? []).slice(1).map(Number) as [number, number, number];
    const x = tx + LAMP.x * scale;
    const y = ty + LAMP.y * scale;
    const w = 0;
    const h = 0;
    expect(html).toContain('<svg class="Footer-light" viewBox="0 0 420 280" role="img"');
    expect(px(FOOTER_SCENE.lightWidth)).toBe(420);
    expect(px(FOOTER_SCENE.lightHeight)).toBe(280);
    expect(Math.round(420 - (x + w / 2))).toBe(px(FOOTER_SCENE.lampEnd));
    expect(Math.round(280 - (y + h / 2) - px(FOOTER_SCENE.lightSink))).toBe(
      px(FOOTER_SCENE.lampRise),
    );
  });

  test("three waves, each one period wider than the sea, drift one period of the edge wave", () => {
    expect(html.match(/class="Footer-wave Footer-wave-(back|mid|front)"/g)).toHaveLength(3);
    expect(css).toContain("inset-inline: calc(-1 * var(--wave-edge-period)) 0;");
    expect(css.split("@keyframes Footer-drift {")[1]?.split("}")[0]).toContain(
      "transform: translateX(var(--wave-edge-period));",
    );
  });

  test("Breaker carries the letter over the sea, and is not read out", () => {
    expect(html).toContain(
      '<div class="Footer-gull"><svg class="Mascot" viewBox="0 0 160 110" data-mascot="breaker" data-pose="letter" aria-hidden="true">',
    );
  });

  test("day and night are one drawing: the theme picks the cloud or the moon, the stars and the lights", () => {
    for (const c of ["Footer-cloud", "Footer-moon", "Footer-star"]) {
      expect(html).toContain(`class="${c}`);
    }
    for (const pair of [
      "--footer-day-ground: light-dark(var(--paper), transparent);",
      "--footer-night-ground: light-dark(transparent, var(--ink));",
      "--footer-night-light: light-dark(transparent, var(--sun));",
    ]) {
      expect(css).toContain(pair);
    }
  });

  test("the form lies on the beam, its words, quiet and error ones too, the landing title's: `on-sun` by day, light at night", () => {
    const top = css.split("  .Footer-top {")[1]?.split("\n  }\n")[0] ?? "";
    expect(top).toContain("color: var(--footer-on-beam);");
    expect(css).toContain("--footer-on-beam: light-dark(var(--on-sun), var(--ink));");
    expect(top).toContain("& .SubscribeForm-message[data-error] {\n      color: inherit;");
    // The box keeps the page's scheme, so its ground is the night beam at night.
    expect(top).toContain("background: var(--footer-beam);");
    expect(top).toContain("& > * {\n      color-scheme: light;");
    expect(top).toContain("& .SubscribeForm-message[data-error] {");
    expect(css.split("  .Footer-beam {")[1]?.split("\n  }\n")[0]).toContain(
      "background: var(--footer-beam);",
    );
  });
});

describe("Sister beats (issue 491)", () => {
  test("left out, nothing of it is drawn", () => {
    expect(body(<Footer {...state("default")} />)).not.toContain("Footer-beat");
  });

  test("a titled list before the form: each beat's name links to it, its line under it, then All beats", () => {
    const html = body(<Footer {...state("beats")} />);
    const list = html.indexOf('<section class="Footer-beats" aria-labelledby="footer-beats-');
    expect(list).toBeGreaterThan(-1);
    expect(list).toBeLessThan(html.indexOf('<div class="Footer-top">'));
    expect(html).toMatch(
      /<h2 class="Footer-beats-title" id="footer-beats-[^"]+">Sister beats<\/h2>/,
    );
    expect(html).toContain(
      '<li class="Footer-beat"><a class="Footer-beat-name" href="https://sea.example.org">The sea</a><p class="Footer-beat-line">Tides, ships and the ports between them.</p></li>',
    );
    expect(html.indexOf('href="https://breakerdelta.com">All beats</a>')).toBeGreaterThan(
      html.indexOf('href="https://climate.example.org"'),
    );
  });

  test("two footers on one page label their lists by ids of their own", () => {
    const html = body(
      <>
        <Footer {...state("beats")} />
        <Footer {...state("beatsZh")} />
      </>,
    );
    const ids = [...html.matchAll(/id="(footer-beats-[^"]+)"/g)].map((m) => m[1]);
    expect(ids.length).toBe(2);
    expect(new Set(ids).size).toBe(2);
  });
});
