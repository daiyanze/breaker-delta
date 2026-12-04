/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import stubsStates from "../TicketStubs/TicketStubs.states.tsx";
import { TicketStubs } from "../TicketStubs/TicketStubs.tsx";
import stubStates from "./TicketStub.states.tsx";
import { TicketStub } from "./TicketStub.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const state = (name: string) => {
  const s = stubStates.states[name];
  if (s === undefined) throw new Error(`no state ${name}`);
  return s;
};

describe("ticket stub", () => {
  test("small: the stamp, the test in its language, the wave and the day", () => {
    const html = body(<TicketStub {...state("default")} />);
    expect(html).toStartWith(
      '<article class="TicketStub" data-size="small"><span class="Stamp" data-kind="due" data-loud>Due Nov 26</span>',
    );
    expect(html).toContain('<p class="TicketStub-criterion" lang="en">Mainstream outlets');
    expect(html).toContain(
      '<a class="TicketStub-topic" href="/topic/chipmaker" lang="en">Chipmaker board ousts its founder CEO</a>',
    );
    expect(html).toContain('<p class="TicketStub-small">Day 7 of 14</p>');
    expect(html).not.toContain("<svg");
  });

  test("large: a tick per day (hidden: the day in bold says it), the days gone filled, the note after", () => {
    const html = body(<TicketStub {...state("large")} />);
    expect(html).toContain('data-size="large"');
    expect(html).toContain(
      '<svg class="TicketStub-ticks" viewBox="0 0 312 30" aria-hidden="true">',
    );
    expect(html.match(/<rect /g)?.length).toBe(14);
    expect(html.match(/TicketStub-tick--gone/g)?.length).toBe(7);
    expect(html).toContain(
      '<p class="TicketStub-day"><strong>Day 7 of 14.</strong> Code locked this test',
    );
    expect(html).toContain('<p class="TicketStub-small">Test hash 3f9a…c21e');
    // A screen reader hears the day once.
    expect(html.match(/Day 7 of 14/g)?.length).toBe(1);
  });

  test("a stamped stub has no day, only its note", () => {
    const html = body(<TicketStub {...state("stamped")} />);
    expect(html).toContain('data-kind="hit"');
    expect(html).toContain('<p class="TicketStub-small">Confirmed Nov 26</p>');
    expect(html).not.toContain("Day ");
  });

  test("text is text", () => {
    const html = body(
      <TicketStub
        stamp={{ kind: "miss", label: "<i>" }}
        criterion={{ text: "<script>", lang: "en" }}
        topic={{ text: "&", lang: "en", href: "/t?a=1&b=2" }}
      />,
    );
    expect(html).toContain(">&lt;script></p>");
    expect(html).toContain('href="/t?a=1&amp;b=2"');
    expect(html).not.toContain("<script>");
  });

  test("issue 151: the verdict's reason after the test, in its own language, then who ruled when", () => {
    const html = body(
      <TicketStub {...state("verdict")} reason={{ text: "<b>Sí.</b>", lang: "es" }} />,
    );
    expect(html).toContain(
      '</p><p class="TicketStub-reason" lang="es">&lt;b>Sí.&lt;/b></p><p class="TicketStub-small">Ruled by the desk on Nov 20.</p>',
    );
    expect(body(<TicketStub {...state("large")} />)).not.toContain("TicketStub-reason");
  });

  test("issue 151: a revised verdict keeps each earlier ruling, struck through, after its label", () => {
    const html = body(<TicketStub {...state("revised")} />);
    expect(html).toContain(
      '<p class="TicketStub-small">Ruled Nov 16, changed Nov 18: <s>Undecided. <span lang="en">No second browser maker had said anything either way.</span></s></p><p class="TicketStub-small">Revised by the desk on Nov 18.</p>',
    );
    const bare = body(
      <TicketStub
        {...state("revised")}
        earlier={[{ id: "a", label: "Ruled:", outcome: "Miss." }]}
      />,
    );
    expect(bare).toContain('<p class="TicketStub-small">Ruled: <s>Miss.</s></p>');
    // A full-width colon or stop brings its own space.
    const zh = body(
      <TicketStub
        {...state("revised")}
        earlier={[
          { id: "a", label: "判定：", outcome: "无法判定。", reason: { text: "理由", lang: "zh" } },
        ]}
      />,
    );
    expect(zh).toContain(
      '<p class="TicketStub-small">判定：<s>无法判定。<span lang="zh">理由</span></s></p>',
    );
    // A full-width digit or letter, or half-width katakana, is not punctuation: the space stays.
    for (const label of ["判定 １２", "Ｒｕｌｅｄ", "ﾃﾞｽｸ"]) {
      const html = body(
        <TicketStub
          {...state("revised")}
          earlier={[{ id: "a", label, outcome: "Miss." }]}
        />,
      );
      expect(html).toContain(`<p class="TicketStub-small">${label} <s>Miss.</s></p>`);
    }
    // Full-width brackets and the half-width stop are punctuation: no space.
    for (const label of ["判定（１２）", "判定｡"]) {
      const html = body(
        <TicketStub
          {...state("revised")}
          earlier={[{ id: "a", label, outcome: "Miss." }]}
        />,
      );
      expect(html).toContain(`<p class="TicketStub-small">${label}<s>Miss.</s></p>`);
    }
  });

  test("its states", () => {
    expect(Object.keys(stubStates.states)).toEqual([
      "default",
      "stamped",
      "large",
      "verdict",
      "revised",
      "long",
      "zh",
      "ja",
    ]);
  });
});

describe("ticket stubs", () => {
  test("a list of small stubs, one item each", () => {
    const row = stubsStates.states.default;
    if (row === undefined) throw new Error("the default state");
    const html = body(<TicketStubs {...row} />);
    expect(html).toStartWith('<ul class="TicketStubs"><li class="TicketStubs-item">');
    expect(html.match(/<li /g)?.length).toBe(3);
    expect(html.match(/data-size="small"/g)?.length).toBe(3);
  });
});
