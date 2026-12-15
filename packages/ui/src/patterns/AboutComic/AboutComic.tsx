/** @jsxImportSource preact */
/**
 * The about page's two-panel comic (#132, boards 09 and 10): an echo and a
 * wave (the third panel, the verdict, went with predictions, ADR 0033). Each panel is a framed drawing, a numbered heading and a
 * sentence; side by side from the two-column breakpoint, one under another
 * on phones. The drawings are the boards' shapes in flat token colours with
 * `ink` lines, set by class so they follow the theme; nothing moves. The
 * page passes every word, the drawings' names included. Styles: `AboutComic.css`.
 */
import type { VNode } from "preact";

export interface AboutPanel {
  /** The panel's heading: "1. An echo". */
  title: string;
  /** The sentence under it. */
  text: string;
  /** The drawing's accessible name. */
  art: string;
}

export interface AboutComicProps {
  echo: AboutPanel;
  wave: AboutPanel;
}

/** The sea along the bottom of the drawings: a filled swell and a line of foam. */
function Sea(): VNode {
  const swell = " t30,0".repeat(9);
  return (
    <>
      <path class="AboutComic-sea" d={`M0,152 q15,-9 30,0${swell} V200 H0 Z`} />
      <path class="AboutComic-foam" stroke-width="2" d={`M0,176 q15,-7 30,0${swell}`} />
    </>
  );
}

/** One source: a single ripple on the sea. */
function EchoArt(props: { label: string }): VNode {
  return (
    <svg class="AboutComic-art" viewBox="0 0 300 200" role="img" aria-label={props.label}>
      <circle class="AboutComic-faint" stroke-width="2" cx="150" cy="104" r="40" />
      <circle class="AboutComic-ring" stroke-width="2" cx="150" cy="104" r="24" />
      <circle class="AboutComic-ink" cx="150" cy="104" r="9" />
      <path class="AboutComic-line" stroke-width="2.5" d="M232,46 q8,-9 16,0 q8,-9 16,0" />
      <Sea />
    </svg>
  );
}

/** The stacked echoes of the wave drawing, widest first: blue and sky, the top one red. */
const SLABS = [
  { x: 108, y: 140, w: 84, fill: "blue" },
  { x: 114.5, y: 126, w: 74, fill: "sky" },
  { x: 121, y: 112, w: 64, fill: "blue" },
  { x: 127.5, y: 98, w: 54, fill: "sky" },
  { x: 134, y: 84, w: 44, fill: "blue" },
  { x: 140.5, y: 70, w: 34, fill: "red" },
] as const;

/** Two independent sources whose ripples meet, and the echoes stacking into a wave. */
function WaveArt(props: { label: string }): VNode {
  return (
    <svg class="AboutComic-art" viewBox="0 0 300 200" role="img" aria-label={props.label}>
      <circle class="AboutComic-ring" stroke-width="2" cx="70" cy="70" r="30" />
      <circle class="AboutComic-ink" cx="70" cy="70" r="9" />
      <circle class="AboutComic-ring" stroke-width="2" cx="232" cy="70" r="30" />
      <circle class="AboutComic-hollow" stroke-width="2.5" cx="232" cy="70" r="8" />
      <path
        class="AboutComic-path"
        stroke-width="2"
        d="M104,84 C122,96 128,104 134,118 M198,84 C180,96 174,104 168,118"
      />
      {SLABS.map((s) => (
        <rect
          key={s.y}
          class={`AboutComic-${s.fill}`}
          x={s.x}
          y={s.y}
          width={s.w}
          height="11"
          rx="5.5"
        />
      ))}
      <Sea />
    </svg>
  );
}

function Panel(props: { panel: AboutPanel; art: VNode }): VNode {
  return (
    <li class="AboutComic-panel">
      {props.art}
      <h2 class="AboutComic-title">{props.panel.title}</h2>
      <p class="AboutComic-text">{props.panel.text}</p>
    </li>
  );
}

export function AboutComic(props: AboutComicProps): VNode {
  const { echo, wave } = props;
  return (
    <ol class="AboutComic">
      <Panel panel={echo} art={<EchoArt label={echo.art} />} />
      <Panel panel={wave} art={<WaveArt label={wave.art} />} />
    </ol>
  );
}
