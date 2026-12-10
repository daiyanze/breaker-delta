/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import { MASCOT_COLORS, MASCOT_WIDTH } from "../../tokens/index.ts";
import css from "./Mascot.css" with { type: "text" };
import mascotStates from "./Mascot.states.tsx";
import { BREAKER_POSES, DELTA_POSES, Mascot, type MascotProps } from "./Mascot.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

const all = Object.values(mascotStates.states);
const delta = all.filter((p) => p.mascot === "delta");
const breaker = all.filter((p) => p.mascot === "breaker");
const svgs = (props: readonly MascotProps[]) => props.map((p) => body(<Mascot {...p} />));
const classesOf = (html: string) =>
  [...html.matchAll(/class="([^"]+)"/g)].flatMap((m) => (m[1] ?? "").split(" "));
const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

describe("the poses", () => {
  test("nine of each, as the README lists them", () => {
    expect(DELTA_POSES).toHaveLength(9);
    expect(BREAKER_POSES).toHaveLength(9);
    expect(all).toHaveLength(18);
  });

  test("each pose is its own drawing", () => {
    const shapes = svgs(all).map((h) => h.slice(h.indexOf(">") + 1));
    expect(new Set(shapes).size).toBe(18);
  });

  test("each pose has the width of its own name, and the stylesheet reads it", () => {
    const names = [
      ...DELTA_POSES.map((p) => `delta-${p}`),
      ...BREAKER_POSES.map((p) => `breaker-${p}`),
    ];
    expect(Object.keys(MASCOT_WIDTH).map(kebab)).toEqual(names);
    for (const name of names) expect(css).toContain(`inline-size: var(--mascot-${name});`);
  });

  test("a pose draws board 33: shapes, paints and strokes, apart from what breaker.tsx and delta.tsx name", async () => {
    const board = await Bun.file(
      `${import.meta.dir}/../../../../../design/boards/Mascots2.dc.html`,
    ).text();
    const drawn = [...board.matchAll(/<svg viewBox="([^"]*)"[\s\S]*?<\/svg>/g)];
    expect(drawn).toHaveLength(18);
    const attr = (tag: string, name: string) =>
      new RegExp(`(?<![\\w-])${name}="([^"]*)"`).exec(tag)?.[1] ?? "";
    /** A paint by its class name: `var(--cat, var(--solid))` is `cat`. */
    const paint = (value: string) => {
      const name = /^var\(--([\w-]+)/.exec(value)?.[1];
      if (name === undefined) {
        return value === MASCOT_COLORS.white ? "white" : value === MASCOT_COLORS.pink ? "pink" : "";
      }
      return { ink2: "ink-2", "gull-line": "line", "gull-wing": "wing" }[name] ?? name;
    };
    /** Every element in order: where it is, how it is painted and stroked. */
    const elements = (svg: string, board: boolean) =>
      [...svg.matchAll(/<(path|circle|ellipse|rect|g) ([^>]*?)\/?>/g)].map(([, tag, rest = ""]) => {
        const style = new Map(
          attr(rest, "style")
            .split(";")
            .map((d) => d.split(":").map((p) => p.trim()) as [string, string]),
        );
        const classes = attr(rest, "class").split(" ");
        const painted = (kind: "fill" | "stroke") =>
          board
            ? paint(style.get(kind) ?? "")
            : (classes.find((c) => c.startsWith(`Mascot-${kind}-`)) ?? "").slice(
                `Mascot-${kind}-`.length,
              );
        const lined = (name: string) => {
          const v = board ? (style.get(name) ?? "") : attr(rest, name);
          // `butt` is the default, so the component leaves it out.
          return v === "butt" ? "" : v;
        };
        return {
          tag,
          at: ["transform", "x", "y", "width", "height", "cx", "cy", "r", "rx", "ry", "d"].map(
            (n) => attr(rest, n),
          ),
          fill: painted("fill"),
          stroke: painted("stroke"),
          line: ["stroke-width", "stroke-linecap", "stroke-linejoin"].map(lined),
        };
      });
    // The paints that differ on purpose (SPEC.md, "Design").
    const expected = (e: ReturnType<typeof elements>[number], p: MascotProps) => {
      if (e.fill === "white" && (p.mascot === "delta" || e.tag === "rect"))
        return { ...e, fill: "pale" };
      const onThePage = p.pose === "far" || (e.at.at(-1) ?? "").startsWith("M4,34 ");
      return e.stroke === "line" && onThePage ? { ...e, stroke: "ink" } : e;
    };
    svgs(all).forEach((svg, i) => {
      // The one redrawn shape: the peeking head ends at the edge, no `paper` mask over it.
      const onBoard = (drawn[i]?.[0] ?? "").replace(
        /<ellipse cx="50" cy="40" rx="27" ry="24"([^>]*)><\/ellipse>([\s\S]*)<rect x="0" y="50"[^>]*><\/rect>/,
        '<path d="M25.45,50 A27,24 0 1 1 74.55,50 Z"$1></path>$2',
      );
      expect(svg).toContain(`viewBox="${drawn[i]?.[1]}"`);
      const props = all[i] as MascotProps;
      expect(elements(svg, false)).toEqual(elements(onBoard, true).map((e) => expected(e, props)));
    });
  });
});

describe("the colours", () => {
  test("pure white is on the gull alone", () => {
    for (const html of svgs(delta)) expect(html).not.toContain("Mascot-fill-white");
    expect(css.match(/var\(--mascot-white\)/g)).toHaveLength(1);
    // The letter is not the gull.
    const letter = body(<Mascot mascot="breaker" pose="letter" />);
    expect(letter).toMatch(/<rect class="Mascot-fill-pale /);
  });

  test("the cat's colour is on the cat alone, the gull's on the gull alone", () => {
    for (const html of svgs(breaker)) expect(html).not.toMatch(/Mascot-(?:fill|stroke)-cat/);
    for (const html of svgs(delta))
      expect(html).not.toMatch(/Mascot-(?:fill|stroke)-(?:line|wing)/);
  });

  test("no line drawn on the page itself is gull-line, which does not show on the dark paper", () => {
    expect(classesOf(body(<Mascot mascot="breaker" pose="far" />))).toEqual([
      "Mascot",
      "Mascot-stroke-ink",
    ]);
    expect(body(<Mascot mascot="breaker" pose="calling" />)).toMatch(
      /class="Mascot-stroke-ink"[^>]* d="M4,34/,
    );
  });

  test("each paint class reads its own variable", () => {
    const variable: Record<string, string> = {
      pink: "mascot-pink",
      white: "mascot-white",
      pale: "paper",
      line: "gull-line",
      wing: "gull-wing",
    };
    const used = new Set(
      svgs(all)
        .flatMap(classesOf)
        .filter((c) => c !== "Mascot"),
    );
    for (const c of used) {
      const [, property = "", name = ""] = /^Mascot-(fill|stroke)-(.+)$/.exec(c) ?? [];
      const rule = new RegExp(`\\.${c} \\{([^}]*)\\}`).exec(css)?.[1]?.replace(/\s+/g, " ").trim();
      const own = `${property}: var(--${variable[name] ?? name});`;
      // `pale` is the light paper in both themes.
      expect(rule).toBe(name === "pale" ? `color-scheme: light; ${own}` : own);
    }
  });

  test("every class has a rule, and nothing is translucent", () => {
    for (const html of svgs(all)) {
      for (const c of classesOf(html)) expect(css).toMatch(new RegExp(`\\.${c}[ :]`));
      expect(html).not.toContain("opacity");
    }
    expect(css).not.toContain("opacity");
  });
});

describe("the markup", () => {
  test("one svg per mascot", () => {
    for (const html of svgs(all)) expect(html.match(/<svg/g)).toHaveLength(1);
  });

  test("nothing moves, whatever the reader's motion setting", () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(rules).not.toMatch(/animation|transition|@keyframes/);
    for (const html of svgs(all)) expect(html).not.toMatch(/<animate|<set\b/);
  });

  test("a label is read out; without one the drawing is hidden", () => {
    const named = body(<Mascot mascot="delta" pose="sitting" label={'Delta the "cat"'} />);
    expect(named).toContain('role="img" aria-label="Delta the &quot;cat&quot;"');
    expect(named).not.toContain("aria-hidden");
    const hidden = body(<Mascot mascot="delta" pose="sitting" />);
    expect(hidden).toContain('aria-hidden="true"');
    expect(hidden).not.toContain("role=");
  });

  test("a pose is one of its own mascot's (compile time)", () => {
    // @ts-expect-error Breaker does not nap.
    const wrong: MascotProps = { mascot: "breaker", pose: "napping" };
    expect(wrong.mascot).toBe("breaker");
  });
});
