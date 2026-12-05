/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { Document, renderDocument } from "../../runtime/index.ts";
import deskSignInStates from "./DeskSignIn.states.tsx";
import { DeskSignIn, type DeskSignInProps } from "./DeskSignIn.tsx";

function body(props: DeskSignInProps): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      <DeskSignIn {...props} />
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const state = (name: string) => {
  const props = deskSignInStates.states[name];
  if (props === undefined) throw new Error(`no state ${name}`);
  return props;
};

describe("the desk's sign-in page (issue 152)", () => {
  test("the cat on the left, then the heading, the intro, the form and the note", () => {
    const html = body(state("default"));
    // Delta in a declarative shadow root that links the same stylesheet.
    expect(html).toStartWith(
      '<div class="DeskSignIn"><div class="DeskSignIn-art"><div class="DeskSignIn-cat" data-mascot="delta"><template shadowrootmode="open"><link rel="stylesheet" href="/client/ui.css"/><div class="DeskSignIn-drawing"><svg class="Mascot"',
    );
    expect(html).toContain('data-mascot="delta" data-pose="sitting" aria-hidden="true">');
    // Outside the shadow root the page holds no SVG.
    const light = html.replace(/<template[\s\S]*?<\/template>/g, "");
    expect(light).not.toContain("<svg");
    const order = [
      '<h1 class="DeskSignIn-title">Open the desk</h1>',
      '<p class="DeskSignIn-intro">The desk is where',
      '<form class="DeskSignIn-form" method="post" action="/admin/sign-in">',
      '<label class="DeskSignIn-label">Desk password<input class="DeskSignIn-field" type="password" name="password" autocomplete="current-password" required/></label>',
      '<button type="submit" class="Button" data-variant="solid">Open the desk</button></form>',
      '<p class="DeskSignIn-note">Forgot it?',
    ].map((part) => html.indexOf(part));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).not.toContain('role="alert"');
  });

  test("a wrong try: the field marked invalid, the failure under it, read out at once", () => {
    const html = body(state("wrong"));
    expect(html).toContain(
      'required aria-invalid="true" aria-describedby="desk-sign-in-alert"/></label><p class="DeskSignIn-alert" id="desk-sign-in-alert" role="alert"><span>',
    );
    expect(html).toContain(
      "<span>That password is not right. 4 attempts left before a 15 minute pause.</span></p><button",
    );
  });

  test("paused: no field, the failure, and the button shown disabled", () => {
    const html = body(state("paused"));
    expect(html).not.toContain("<input");
    expect(html).toContain(
      '<span>Too many attempts. Try again at 14:32.</span></p><button type="submit" class="Button" data-variant="solid" disabled>Open the desk</button>',
    );
  });

  test("without a password: the identity, the name strong, and a link to the desk", () => {
    const html = body(state("access"));
    expect(html).toContain(
      '<p class="DeskSignIn-message">Signed in through Cloudflare Access as <strong>editor@example.com</strong>.</p><a class="Button" href="/admin" data-variant="solid">Go to the desk</a>',
    );
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<input");
  });

  test("a refusal: one sentence, or the failure and whom to ask, and no way in", () => {
    const other = body(state("local-other"));
    expect(other).toContain(
      '<h1 class="DeskSignIn-title">Open the desk</h1><p class="DeskSignIn-message">The desk only opens on the computer it runs on.</p></div></div>',
    );
    const unlisted = body(state("unlisted"));
    expect(unlisted).toContain(
      '<span><strong>editor@example.com</strong> is not on the list of people who can open the desk.</span></p><p class="DeskSignIn-note">Ask whoever',
    );
    for (const html of [other, unlisted]) {
      for (const part of ["<form", "<input", 'class="Button"']) expect(html).not.toContain(part);
    }
  });

  test("text is text, and no script, island or style attribute", () => {
    const html = body({ title: "<b>", message: ["<i>", "<u>", "&"] });
    expect(html).toContain('<h1 class="DeskSignIn-title">&lt;b></h1>');
    expect(html).toContain("&lt;i><strong>&lt;u></strong>&amp;");
    for (const props of Object.values(deskSignInStates.states)) {
      const all = body(props);
      for (const tag of ["<script", "<bd-island", "style="]) expect(all).not.toContain(tag);
    }
  });

  test("its states: every state board 45 draws, long, zh, ja", () => {
    expect(Object.keys(deskSignInStates.states)).toEqual([
      "default",
      "wrong",
      "paused",
      "local",
      "local-other",
      "access",
      "proxy",
      "unlisted",
      "long",
      "zh",
      "ja",
    ]);
  });
});
