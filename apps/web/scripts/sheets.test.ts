import { describe, expect, test } from "bun:test";
import { CATALOG } from "@bd/ui/catalog";
import { cjkFontsCss, uiCss } from "@bd/ui/styles";
import { CJK_LANGUAGES } from "@bd/ui/tokens";
import {
  fontsSwap,
  inputsOf,
  isInput,
  judge,
  LANGUAGE_DEPENDENT,
  LANGUAGE_FREE,
  languageFindings,
  markChanges,
  overThreshold,
  POSES,
  sheetKey,
  sheetsOf,
  THRESHOLD,
  touchedComponents,
} from "./sheets.ts";

describe("the pixel comparison and its threshold (#258)", () => {
  /** An RGBA buffer of `n` opaque pixels of one grey. */
  const grey = (n: number, v: number) =>
    new Uint8ClampedArray(n * 4).map((_, i) => (i % 4 === 3 ? 255 : v));

  test("a channel moved by 8 is noise; by 9 it is a change, and the pixel is marked red", () => {
    const out = new Uint8ClampedArray(8);
    const a = grey(2, 100);
    const b = grey(2, 100);
    b[0] = 108;
    expect(markChanges(a, b, THRESHOLD.channel, out)).toBe(0);
    b[0] = 109;
    expect(markChanges(a, b, THRESHOLD.channel, out)).toBe(1);
    expect([...out.slice(0, 4)]).toEqual([255, 0, 0, 255]);
    expect(out[4]).not.toBe(255);
  });

  test("a state changed above one pixel in ten thousand", () => {
    expect(overThreshold(1, 10_000)).toBe(false);
    expect(overThreshold(2, 10_000)).toBe(true);
    // A one-pixel line across a 1280x200 state.
    expect(overThreshold(1280, 1280 * 200)).toBe(true);
  });
});

describe("what a run takes (#258)", () => {
  const take = (every: boolean) =>
    sheetsOf(["EchoStack", "PageHero"], ["light", "dark"], ["en", "zh", "ja"], every).map(sheetKey);

  test("a component in each theme and width, once; in every language only when it depends on it", () => {
    const keys = take(false);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.filter((k) => k.startsWith("EchoStack."))).toHaveLength(2 * 2);
    expect(keys.filter((k) => k.startsWith("PageHero."))).toHaveLength(2 * 2 * 3);
    expect(take(true)).toHaveLength(2 * 2 * 2 * 3);
  });

  test("LANGUAGE_DEPENDENT names components of the catalog", () => {
    const names = new Set(CATALOG.map((e) => e.name));
    expect([...LANGUAGE_DEPENDENT].filter((name) => !names.has(name))).toEqual([]);
    expect([...LANGUAGE_FREE].filter((name) => !names.has(name))).toEqual([]);
  });

  test("every component is in exactly one of LANGUAGE_DEPENDENT and LANGUAGE_FREE (#521)", () => {
    const names = CATALOG.map((e) => e.name);
    expect(names.filter((n) => !LANGUAGE_DEPENDENT.has(n) && !LANGUAGE_FREE.has(n))).toEqual([]);
    expect(names.filter((n) => LANGUAGE_DEPENDENT.has(n) && LANGUAGE_FREE.has(n))).toEqual([]);
  });
});

describe("languageFindings (#526)", () => {
  const dep = [...LANGUAGE_DEPENDENT][0] as string;
  const free = [...LANGUAGE_FREE][0] as string;
  const sheets = sheetsOf([dep, free], ["light", "dark"], ["en", "zh", "ja"], true);
  const hashes = (differ: Record<string, string[]>) =>
    Object.fromEntries(
      sheets.flatMap((s) =>
        POSES.map((pose) => [
          `${sheetKey(s)}.${pose}`,
          differ[s.component]?.includes(`${s.lang}.${pose}`) ? "other" : `${s.component}.${pose}`,
        ]),
      ),
    );

  test("a listed component that never differs is reported; a free one that never differs is fine", () => {
    expect(languageFindings(sheets, hashes({}))).toEqual({ free: [], dependent: [dep] });
  });

  test("a listed component that differs in one language and pose is not reported", () => {
    expect(languageFindings(sheets, hashes({ [dep]: ["ja.hover"] }))).toEqual({
      free: [],
      dependent: [],
    });
  });

  test("a listed component that differs only in the dark theme is not reported", () => {
    const taken = hashes({});
    const key = Object.keys(taken).find((k) => k.startsWith(`${dep}.dark.zh.`));
    expect(languageFindings(sheets, { ...taken, [key as string]: "other" }).dependent).toEqual([]);
  });

  test("a missing picture is an error, not a match", () => {
    const taken = hashes({});
    const key = Object.keys(taken).find((k) => k.startsWith(`${dep}.light.ja.`)) as string;
    const { [key]: _gone, ...rest } = taken;
    expect(() => languageFindings(sheets, rest)).toThrow("no picture taken");
  });

  test("a free component that differs fails", () => {
    expect(languageFindings(sheets, hashes({ [dep]: ["zh.rest"], [free]: ["zh.focus"] }))).toEqual({
      free: [free],
      dependent: [],
    });
  });
});

describe("the verdict", () => {
  const touched = touchedComponents([
    "packages/ui/src/primitives/Button/Button.css",
    "packages/ui/src/patterns/Stamp/Stamp.tsx",
    "packages/ui/src/tokens/supplement.ts",
    "docs/Band/x.md",
  ]);

  test("the touched components are those whose folder a file is in", () => {
    expect([...touched].sort()).toEqual(["Button", "Stamp"]);
  });

  test("a touched component may change; a new picture of any is fine", () => {
    const { surprises, lines } = judge(
      [
        { component: "Button", kind: "changed" },
        { component: "Button", kind: "gone" },
        { component: "Band", kind: "new" },
      ],
      touched,
    );
    expect(surprises).toEqual([]);
    expect(lines).toEqual(["  Band: 1 new", "  Button: 1 changed, 1 gone"]);
  });

  test("a component nobody touched that changed, or lost a state, is a surprise: one line each", () => {
    const { surprises, lines } = judge(
      [
        ...Array.from({ length: 400 }, () => ({ component: "Ledger", kind: "changed" as const })),
        { component: "Band", kind: "gone" },
        { component: "Stamp", kind: "changed" },
      ],
      touched,
    );
    expect(surprises).toEqual(["Band", "Ledger"]);
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe("  Ledger: 400 changed  (its files are not in this change)");
  });
});

describe("what can change a picture", () => {
  test("prose, tests and code behind no catalog page cannot; anything else can", () => {
    for (const path of [
      "docs/lessons.md",
      "packages/ui/README.md",
      "packages/ui/src/patterns/Band/Band.test.tsx",
      "apps/pipeline/src/core/runner.ts",
      "packages/db/src/schema.ts",
      ".github/workflows/ci.yml",
    ]) {
      expect([path, isInput(path)]).toEqual([path, false]);
    }
    for (const path of [
      "bun.lock",
      "package.json",
      "packages/db/package.json",
      "packages/contracts/src/read.ts",
      "packages/ui/src/styles/base.css",
      "design/system/tokens.json",
      "apps/web/src/local/server.ts",
      "apps/web/scripts/screens.ts",
      "apps/web/public/fonts/fraunces-latin.woff2",
      ".github/workflows/screens.yml",
      ".github/actions/screens-setup/action.yml",
      "somewhere/new.ts",
    ]) {
      expect([path, isInput(path)]).toEqual([path, true]);
    }
  });

  test("a commit's inputs are its listed files, by content", () => {
    const css = "100644 blob aaa\tpackages/ui/src/styles/base.css";
    const doc = "100644 blob bbb\tdocs/x.md";
    expect(inputsOf(`${doc}\n${css}\n`)).toBe(css);
    expect(inputsOf(`${css.replace("aaa", "ccc")}\n`)).not.toBe(inputsOf(`${css}\n`));
  });
});

describe("every face swaps in when its file comes, in a picture (#354)", () => {
  const sheets = [uiCss(), ...CJK_LANGUAGES.map((lang) => cjkFontsCss(lang))];
  const faces = (css: string) => css.match(/@font-face\s*\{[^}]*\}/g) ?? [];

  test("the site's stylesheets declare faces, and each says how long it waits", () => {
    for (const css of sheets) {
      expect(faces(css).length).toBeGreaterThan(0);
      for (const face of faces(css)) expect(face).toMatch(/font-display\s*:/);
    }
  });

  test("the site itself keeps font-display: optional; only the screenshot run swaps", () => {
    for (const css of sheets) {
      for (const face of faces(css)) {
        expect(face.match(/font-display\s*:\s*([a-z-]+)/i)?.[1]).toBe("optional");
      }
    }
  });

  test("rewritten, every face of the site's stylesheets is swap, and nothing else changes", () => {
    for (const css of sheets) {
      const out = fontsSwap(css);
      for (const face of faces(out)) {
        expect(face.match(/font-display\s*:\s*([a-z-]+)/i)?.[1]).toBe("swap");
      }
      expect(out.replaceAll("font-display:swap", "")).toBe(
        css.replace(/font-display\s*:\s*[a-z-]+/gi, ""),
      );
    }
  });

  test("any value, with any spacing, becomes swap", () => {
    for (const value of ["optional", "swap", "fallback", "auto", "block"]) {
      expect(fontsSwap(`@font-face{font-display : ${value};src:url(a)}`)).toBe(
        "@font-face{font-display:swap;src:url(a)}",
      );
    }
  });
});
