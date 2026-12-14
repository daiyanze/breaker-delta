/** @jsxImportSource preact */
/**
 * A wave's own picture (ADR 0031, section 5;
 * `design/system/components/WaveArt`): drawn by code where a news image
 * would stand and the wave has none, and under every news image so one
 * that fails to load leaves it showing. A sky, the sun by day or the moon
 * and stars by night, the site's lighthouse on its rock at the horizon, and
 * four layers of sea whose swell follows the wave's height. The topic's
 * slug shapes it, so a topic always gets the same picture. 16:9; the
 * colours are tokens, so the light theme draws a day sea and the dark
 * theme a night one (`WaveArt.css`). Decoration only: hidden from
 * assistive technology, the frame's line says what it is.
 */
import type { VNode } from "preact";
import { LighthouseShape } from "../Footer/Footer.tsx";

export interface WaveArtProps {
  /** What shapes the picture: the topic's slug. The same seed draws the same picture. */
  seed: string;
  /**
   * How rough the sea is, from 0 (calm) to 1 (the roughest on the page):
   * the page gives the wave's height against the tallest it shows. Values
   * outside are clamped.
   */
  swell: number;
}

/** The picture's box: 16:9. */
const W = 320;
const H = 180;
/** Where the sea meets the sky. */
const HORIZON = 100;
/** The lighthouse's size against its own units (`LighthouseShape`: about 350 tall). */
const TOWER_SCALE = 0.13;
/** Each layer's baseline, from the farthest. */
const LAYERS = [HORIZON, 118, 138, 158] as const;

/** A small, steady generator (mulberry32) seeded by a string's FNV-1a hash. */
export function seeded(seed: string): () => number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (n: number): number => Math.round(n * 10) / 10;

/**
 * One layer of sea: a swell of crests `amp` above and troughs `amp` below
 * `base`, `length` from crest to crest, moved along by `shift`, filled down
 * past the picture's foot and drawn past both sides.
 */
export function seaPath(base: number, amp: number, length: number, shift: number): string {
  const half = length / 2;
  let x = -length + (shift % length);
  const parts = [`M${round(x)} ${round(base)}`];
  parts.push(`Q${round(x + half / 2)} ${round(base - 2 * amp)} ${round(x + half)} ${round(base)}`);
  x += half;
  while (x < W + length) {
    x += half;
    parts.push(`T${round(x)} ${round(base)}`);
  }
  parts.push(`V${H + 20}H${round(-length)}Z`);
  return parts.join("");
}

export function WaveArt(props: WaveArtProps): VNode {
  const next = seeded(props.seed);
  const swell = Math.min(1, Math.max(0, Number.isFinite(props.swell) ? props.swell : 0));
  // The lighthouse on one side, the sun or moon on the other.
  const towerLeft = next() < 0.5;
  const towerX = towerLeft ? 40 + next() * 60 : W - 40 - next() * 60;
  const lightX = towerLeft ? 190 + next() * 90 : 40 + next() * 90;
  const lightY = 26 + next() * 30;
  // Six stars, none on the moon nor the tower's lamp.
  const stars = Array.from({ length: 6 }, () => ({
    x: round(12 + next() * (W - 24)),
    y: round(8 + next() * (HORIZON - 40)),
    r: round(0.8 + next() * 0.9),
  })).filter((s) => Math.hypot(s.x - lightX, s.y - lightY) > 26 && Math.abs(s.x - towerX) > 14);
  const layers = LAYERS.map((base, i) => {
    const amp = (1.5 + swell * 9) * (0.45 + i * 0.25);
    const length = (W / (4 - i * 0.6)) * (0.8 + next() * 0.4) * (1 - swell * 0.3);
    return seaPath(base, amp, length, next() * length);
  });
  return (
    <svg
      class="WaveArt"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <rect class="WaveArt-sky" x="0" y="0" width={W} height={H} />
      <circle class="WaveArt-sun" cx={round(lightX)} cy={round(lightY)} r="15" />
      <path
        class="WaveArt-moon"
        d={`M${round(lightX)} ${round(lightY - 13)}a13 13 0 1 0 11 20a10 10 0 1 1 -11 -20Z`}
      />
      {stars.map((s) => (
        <circle key={`${s.x}-${s.y}`} class="WaveArt-star" cx={s.x} cy={s.y} r={s.r} />
      ))}
      <path
        class="WaveArt-rock"
        d={`M${round(towerX - 26)} ${HORIZON + 4}q6 -9 18 -10h16q12 1 18 10Z`}
      />
      <g
        class="WaveArt-tower"
        transform={`translate(${round(towerX - 120 * TOWER_SCALE)} ${HORIZON - 4}) scale(${TOWER_SCALE})`}
      >
        <LighthouseShape />
      </g>
      {layers.map((d, i) => (
        <path key={LAYERS[i]} class="WaveArt-sea" data-layer={i} d={d} />
      ))}
    </svg>
  );
}
