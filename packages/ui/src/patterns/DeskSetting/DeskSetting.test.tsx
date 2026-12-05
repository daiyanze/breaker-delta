/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import DeskSetting from "./DeskSetting.island.tsx";
import deskSettingStates from "./DeskSetting.states.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const state = (name: string) => {
  const props = deskSettingStates.states[name];
  if (props === undefined) throw new Error(`no state ${name}`);
  return props;
};

/** The help line's text. */
const help = (html: string) => /<p class="DeskSetting-help"[^>]*>([^<]*)<\/p>/.exec(html)?.[1];

describe("a desk settings row (issue 139)", () => {
  test("the name labels the select; the note and the picked option's help describe it", () => {
    const html = body(<DeskSetting {...state("default")} />);
    expect(html).toContain('<bd-island name="DeskSetting"');
    expect(html).toContain(
      '<label class="DeskSetting-name" for="sign-in">Who can open the desk</label>',
    );
    expect(html).toContain(
      '<select class="DeskSetting-select" id="sign-in" aria-describedby="sign-in-help">',
    );
    expect(html).toContain('<p class="DeskSetting-help" id="sign-in-help" aria-live="polite">');
    expect(help(html)).toStartWith("Nobody signs in");
    expect(html).toContain("Nothing here is fixed");
  });

  test("every option, the picked one selected, and its help shown", () => {
    const html = body(<DeskSetting {...state("proxy")} />);
    const options = [...html.matchAll(/<option value="(\w+)"( selected)?>([^<]*)<\/option>/g)];
    expect(options.map((o) => o[1])).toEqual(["local", "password", "access", "proxy"]);
    expect(options.filter((o) => o[2] !== undefined).map((o) => o[1])).toEqual(["proxy"]);
    expect(help(html)).toStartWith("Your sign-in proxy");
  });

  test("a value no option has picks the first", () => {
    const html = body(<DeskSetting {...state("default")} value="closed" />);
    expect(html).toContain('<option value="local" selected>');
    expect(help(html)).toStartWith("Nobody signs in");
  });

  test("no form of its own; a field name only when the page gives one", () => {
    expect(body(<DeskSetting {...state("default")} />)).not.toMatch(/<form|<select[^>]* name="/);
    expect(body(<DeskSetting {...state("default")} name="signIn" />)).toContain('name="signIn"');
  });

  test("each option's help differs, in every state", () => {
    expect(Object.keys(deskSettingStates.states)).toEqual([
      "default",
      "proxy",
      "no-note",
      "zh",
      "ja",
    ]);
    for (const props of Object.values(deskSettingStates.states)) {
      expect(new Set(props.options.map((o) => o.help)).size).toBe(props.options.length);
      expect(body(<DeskSetting {...props} />)).not.toContain("style=");
    }
  });
});
