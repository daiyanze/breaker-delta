/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import artStates from "./WaveArt.states.tsx";
import { seaPath, seeded, WaveArt, type WaveArtProps } from "./WaveArt.tsx";

const html = (p: WaveArtProps) => renderDocument(<WaveArt {...p} />).replace("<!doctype html>", "");

const amplitude = (out: string, layer: number): number => {
  const m = out.match(
    new RegExp(`data-layer="${layer}" d="M[-\\d.]+ ([-\\d.]+)Q[-\\d.]+ ([-\\d.]+)`),
  );
  if (m === null) throw new Error(`no layer ${layer}`);
  return (Number(m[1]) - Number(m[2])) / 2;
};

describe("a wave's own picture (ADR 0031, section 5)", () => {
  test("a 16:9 picture hidden from assistive technology, with the site's lighthouse and four seas", () => {
    const out = html({ seed: "open-weights", swell: 0.5 });
    expect(out).toStartWith(
      '<svg class="WaveArt" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">',
    );
    expect(out).toContain('<g class="WaveArt-tower"');
    expect(out).toContain('class="Footer-red"');
    expect(out.match(/class="WaveArt-sea"/g)).toHaveLength(4);
    // Both the sun and the moon are drawn; the theme shows one (`WaveArt.css`).
    expect(out).toContain('class="WaveArt-sun"');
    expect(out).toContain('class="WaveArt-moon"');
  });

  test("the same seed draws the same picture; another seed another", () => {
    expect(html({ seed: "a", swell: 0.4 })).toBe(html({ seed: "a", swell: 0.4 }));
    expect(html({ seed: "a", swell: 0.4 })).not.toBe(html({ seed: "b", swell: 0.4 }));
  });

  test("the swell follows the wave: a rougher sea has higher crests, and it is clamped", () => {
    for (const layer of [0, 1, 2, 3]) {
      expect(amplitude(html({ seed: "a", swell: 1 }), layer)).toBeGreaterThan(
        amplitude(html({ seed: "a", swell: 0 }), layer),
      );
    }
    expect(html({ seed: "a", swell: 7 })).toBe(html({ seed: "a", swell: 1 }));
    expect(html({ seed: "a", swell: -1 })).toBe(html({ seed: "a", swell: 0 }));
    expect(html({ seed: "a", swell: Number.NaN })).toBe(html({ seed: "a", swell: 0 }));
  });

  test("a sea covers the box's width and reaches below its foot", () => {
    const d = seaPath(100, 4, 80, 30);
    const xs = [...d.matchAll(/[MQT](-?[\d.]+) /g)].map((m) => Number(m[1]));
    expect(Math.min(...xs)).toBeLessThanOrEqual(0);
    expect(Math.max(...xs)).toBeGreaterThanOrEqual(320);
    expect(d).toEndWith("V200H-80Z");
  });

  test("the generator is steady and stays in [0, 1)", () => {
    const a = seeded("x");
    const b = seeded("x");
    for (let i = 0; i < 50; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  test("its states", () => {
    expect(Object.keys(artStates.states)).toEqual(["default", "calm", "rough", "other"]);
  });
});
