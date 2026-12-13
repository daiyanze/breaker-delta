/** @jsxImportSource preact */
/**
 * The landing page's island, seen from above at about 45 degrees (owner,
 * 2026-12-12): the lighthouse of the product's icon on a knoll, the
 * newspaper box with its rack of earlier editions (the front page's
 * newsstand, where Delta lies), a path, a pier, and around it the shallows,
 * a sailing boat, a buoy and two rocks. The beam lies on the water, under
 * everything else. Shapes in the view box's units; a class names each
 * paint and `LandingHero.css` gives it its colour, so the theme is there.
 *
 * `SCENE` is the view box; the lamp and the box's top are where the
 * stylesheet turns the beam and sets the cat (`LandingHero.css` writes them
 * as shares of the view box).
 */
import type { VNode } from "preact";

/** The view box: x from -430, y from -360, 840 by 590. */
export const SCENE = { x: -430, y: -360, width: 840, height: 590 } as const;

/** The lamp, where the two beams start and turn. */
export const LAMP = { x: 120, y: -256 } as const;

/** The island's coast, drawn again (moved, scaled) for the cliff, the shallows and the surf. */
const COAST =
  "M-318 44C-330 4-290-18-262-40C-236-62-196-60-170-80C-130-108-50-112 10-104C50-99 70-116 120-112C200-106 290-76 312-22C326 14 300 40 262 52C236 60 240 84 200 96C150 110 90 96 40 104C-10 112-40 126-110 118C-160 112-180 92-222 92C-270 92-306 78-318 44Z";

const KNOLL = "M20 6C16-26 60-44 120-44C184-44 232-26 228 6C224 34 180 46 122 46C66 46 24 34 20 6Z";

const PATH = "M-236 62C-200 40-170 30-140 30C-90 30-40 44 20 40C40 39 52 38 66 44";

/** The tower: 46 wide at its foot (y -12), 28 at the gallery (y -232), round. */
const AXIS = 120;
const TOWER = `M${AXIS - 46} -12L${AXIS - 28} -232A28 11 0 0 1 ${AXIS + 28} -232L${AXIS + 46} -12A46 18 0 0 1 ${AXIS - 46} -12Z`;
const radius = (t: number) => 46 - 18 * t;
const squash = (t: number) => 18 - 7 * t;
const level = (t: number) => -12 - 220 * t;
/** The red band between two heights (0 the foot, 1 the gallery), its edges curved as seen from above. */
function band(from: number, to: number): string {
  return [
    `M${AXIS - radius(from)} ${level(from)}`,
    `L${AXIS - radius(to)} ${level(to)}`,
    `A${radius(to)} ${squash(to)} 0 0 0 ${AXIS + radius(to)} ${level(to)}`,
    `L${AXIS + radius(from)} ${level(from)}`,
    `A${radius(from)} ${squash(from)} 0 0 1 ${AXIS - radius(from)} ${level(from)}Z`,
  ].join("");
}

/** The two beams from the lamp, in the lamp's own units: a narrow one west over the title, a wide one east. */
function Beams(): VNode {
  return (
    <g transform={`translate(${LAMP.x} ${LAMP.y})`}>
      <g class="LandingHero-beam">
        <polygon points="0,0 -3120,-164 -3120,436" />
        <polygon points="0,0 1380,-316 1380,148" />
      </g>
    </g>
  );
}

function Boat(): VNode {
  return (
    <g transform="translate(-560 190)">
      <g class="LandingHero-boat">
        <path
          class="LandingHero-surf"
          stroke-width="3.5"
          d="M-70 16q14-9 28 0M52 18q14-9 28 0q14 9 28 0M-30 30q16-9 32 0q16 9 32 0"
        />
        <path class="LandingHero-line" stroke-width="3.5" d="M0 0V-62" />
        <polygon
          class="LandingHero-red LandingHero-line"
          stroke-width="2.5"
          points="5,-58 5,-9 42,-9"
        />
        <polygon
          class="LandingHero-paper LandingHero-line"
          stroke-width="2.5"
          points="-5,-46 -5,-9 -30,-9"
        />
        <path
          class="LandingHero-solid LandingHero-line"
          stroke-width="2.5"
          d="M-38-5H48L36 12H-26Z"
        />
      </g>
    </g>
  );
}

function Rock(props: { at: string }): VNode {
  return (
    <g transform={props.at}>
      <ellipse class="LandingHero-sky" cx="0" cy="8" rx="46" ry="12" />
      <path class="LandingHero-surf" stroke-width="3" d="M-34 8q8-7 16 0M18 12q8-7 16 0" />
      <path class="LandingHero-solid" d="M-26 6c2-18 14-26 24-22c6-10 22-6 24 8l4 14z" />
    </g>
  );
}

function Buoy(): VNode {
  return (
    <g transform="translate(376 -64)">
      <ellipse class="LandingHero-sky" cx="0" cy="6" rx="24" ry="7" />
      <g class="LandingHero-buoy">
        <path
          class="LandingHero-red LandingHero-line"
          stroke-width="2.5"
          d="M-12 4l5-26h14l5 26z"
        />
        <path class="LandingHero-stripe" stroke-width="5" d="M-9-10h18" />
        <path class="LandingHero-line" stroke-width="3" d="M0-22v-12" />
        <circle class="LandingHero-sun LandingHero-line" stroke-width="2" cx="0" cy="-36" r="4" />
      </g>
    </g>
  );
}

function Pier(): VNode {
  return (
    <g>
      <polygon
        class="LandingHero-solid"
        points="-262,66 -214,84 -352,168 -400,150"
        transform="translate(0 12)"
      />
      <rect class="LandingHero-solid" x="-398" y="150" width="9" height="34" />
      <rect class="LandingHero-solid" x="-352" y="166" width="9" height="34" />
      <polygon
        class="LandingHero-paper LandingHero-line"
        stroke-width="3"
        points="-262,66 -214,84 -352,168 -400,150"
      />
      <path
        class="LandingHero-line"
        stroke-width="2"
        d="M-285 80l48 18M-308 94l48 18M-331 108l48 18M-354 122l48 18M-377 136l48 18"
      />
      <rect class="LandingHero-solid" x="-404" y="126" width="10" height="28" />
      <rect class="LandingHero-solid" x="-357" y="142" width="10" height="30" />
    </g>
  );
}

function Ground(): VNode {
  return (
    <g>
      {[28, 22, 16, 10, 4].map((drop) => (
        <path key={drop} class="LandingHero-solid" d={COAST} transform={`translate(0 ${drop})`} />
      ))}
      <path class="LandingHero-paper LandingHero-line" stroke-width="3.5" d={COAST} />
      <path class="LandingHero-way" stroke-width="16" d={PATH} />
      <path class="LandingHero-way-dots" stroke-width="2.5" stroke-dasharray="2 12" d={PATH} />
      <path
        class="LandingHero-tuft"
        stroke-width="2.4"
        d="M-40-70l-4-12M-34-70v-14M-28-70l4-11M-250 6l-4-11M-244 6v-13M-238 6l4-10M30 84l-4-11M36 84v-13M42 84l4-10M240 40l-4-11M246 40v-13M252 40l4-10M-60 76l-4-10M-54 76v-12M-48 76l4-9M262-22l-4-11M268-22v-13M274-22l4-10"
      />
      <path class="LandingHero-solid" d="M-10-78c4-12 22-14 28-2l4 8h-36z" />
      <path class="LandingHero-solid" d="M-120 86c3-8 15-9 19-1l3 5h-25z" />
      <path class="LandingHero-solid" d={KNOLL} transform="translate(0 10)" />
      <path class="LandingHero-paper LandingHero-line" stroke-width="3" d={KNOLL} />
    </g>
  );
}

/** The newspaper box (the front page's newsstand) and its rack; Delta lies on its top (`LandingHero-perch`). */
function NewspaperBox(): VNode {
  return (
    <g>
      <ellipse class="LandingHero-shade" cx="-132" cy="2" rx="62" ry="13" />
      <path class="LandingHero-line" stroke-width="6" d="M-180-28v26M-120-28v26M-98-44v26" />
      <polygon
        class="LandingHero-solid LandingHero-line"
        stroke-width="3"
        points="-110,-124 -86,-142 -86,-44 -110,-26"
      />
      <polygon
        class="LandingHero-red LandingHero-line"
        stroke-width="3"
        points="-192,-124 -110,-124 -86,-142 -168,-142"
      />
      <rect
        class="LandingHero-paper LandingHero-line"
        stroke-width="3"
        x="-192"
        y="-124"
        width="82"
        height="98"
      />
      <rect
        class="LandingHero-red LandingHero-line"
        stroke-width="3"
        x="-192"
        y="-124"
        width="82"
        height="22"
      />
      <path class="LandingHero-stripe" stroke-width="4" d="M-176-113h50" />
      <rect
        class="LandingHero-tint LandingHero-line"
        stroke-width="2.5"
        x="-184"
        y="-95"
        width="66"
        height="40"
      />
      <rect class="LandingHero-paper" x="-179" y="-91" width="56" height="34" />
      <path
        class="LandingHero-line"
        stroke-width="3.2"
        stroke-linecap="butt"
        d="M-175-85h38M-175-78h28"
      />
      <path class="LandingHero-rule" stroke-width="2.2" d="M-175-71h48M-175-66h48M-175-61h30" />
      <rect class="LandingHero-red" x="-133" y="-87" width="7" height="9" />
      <rect
        class="LandingHero-sun LandingHero-line"
        stroke-width="2.5"
        x="-184"
        y="-48"
        width="66"
        height="13"
      />
      <path class="LandingHero-on-sun" stroke-width="2.5" d="M-166-41.5h30" />
      <path class="LandingHero-line" stroke-width="4" d="M-246-2l10-58h30l8 58" />
      <rect
        class="LandingHero-paper LandingHero-line"
        stroke-width="2.2"
        x="-240"
        y="-56"
        width="34"
        height="22"
      />
      <rect
        class="LandingHero-paper LandingHero-line"
        stroke-width="2.2"
        x="-243"
        y="-30"
        width="40"
        height="24"
      />
      <path
        class="LandingHero-line"
        stroke-width="3"
        stroke-linecap="butt"
        d="M-235-50h20M-237-23h22"
      />
      <path
        class="LandingHero-rule"
        stroke-width="2"
        d="M-235-44h24M-235-40h24M-237-16h28M-237-12h28"
      />
    </g>
  );
}

/**
 * The lighthouse, its foot's centre at 120,-12 and its lamp at `LAMP`. The
 * one drawing of it: the footer's picture draws this same tower (owner,
 * 2026-12-13), with its own paint classes, so `paint` is the class prefix.
 */
export function Lighthouse(props: { paint?: string }): VNode {
  const paint = props.paint ?? "LandingHero";
  const c = (...names: string[]) => names.map((n) => `${paint}-${n}`).join(" ");
  return (
    <g>
      <path class={c("shade")} d="M150 14C180 6 212 10 226 18C210 34 180 36 158 30Z" />
      <path class={c("solid")} d="M56 0A64 25 0 0 0 184 0V-12H56Z" />
      <ellipse class={c("stone", "line")} stroke-width="3" cx={AXIS} cy="-12" rx="64" ry="25" />
      <path class={c("paper")} d={TOWER} />
      <path class={c("red")} d={band(0.2, 0.68)} />
      <path
        class={c("delta")}
        stroke-width="5"
        d={`M${AXIS} ${level(0.6) + 6}L${AXIS + 22} ${level(0.3) + 2}H${AXIS - 22}Z`}
      />
      <path class={c("door")} d={`M${AXIS - 9} 4v-22a9 9 0 0 1 18 0v22z`} />
      <path class={c("line")} stroke-width="3.5" d={TOWER} />
      <path class={c("solid")} d={`M${AXIS - 44} -238v8a44 17 0 0 0 88 0v-8z`} />
      <ellipse class={c("paper", "line")} stroke-width="3.5" cx={AXIS} cy="-238" rx="44" ry="17" />
      <path
        class={c("sun", "line")}
        stroke-width="3.5"
        d={`M${AXIS - 22} -240v-38h44v38a22 8.5 0 0 1-44 0z`}
      />
      <path class={c("line")} stroke-width="2.5" d={`M${AXIS - 8} -232v-44M${AXIS + 8} -232v-44`} />
      <path
        class={c("line")}
        stroke-width="2.8"
        d={`M${AXIS - 44} -238v-12a44 17 0 0 0 88 0v12M${AXIS - 31} -226v-12M${AXIS - 12} -222v-12M${AXIS + 12} -222v-12M${AXIS + 31} -226v-12`}
      />
      <path
        class={c("red", "line")}
        stroke-width="3.5"
        d={`M${AXIS - 31} -278L${AXIS} -326L${AXIS + 31} -278A31 12 0 0 1 ${AXIS - 31} -278Z`}
      />
      <path class={c("line")} stroke-width="4" d={`M${AXIS} -326v-16`} />
      <circle class={c("door")} cx={AXIS} cy="-344" r="4.5" />
    </g>
  );
}

/** The whole drawing. Decoration for assistive technology: the box around it carries the name. */
export function Scene(): VNode {
  return (
    <svg
      class="LandingHero-scene"
      viewBox={`${SCENE.x} ${SCENE.y} ${SCENE.width} ${SCENE.height}`}
      aria-hidden="true"
    >
      <Beams />
      <Rock at="translate(-330 222) scale(0.8)" />
      <Rock at="translate(346 150) scale(0.7)" />
      <Boat />
      <Buoy />
      <path class="LandingHero-sky" d={COAST} transform="translate(0 44) scale(1.24 1.3)" />
      <path class="LandingHero-blue" d={COAST} transform="translate(0 44) scale(1.09 1.12)" />
      <path
        class="LandingHero-surf"
        stroke-width="5"
        stroke-dasharray="150 26 60 34 220 30"
        d={COAST}
        transform="translate(0 46) scale(1.09 1.12)"
      />
      <path
        class="LandingHero-surf"
        stroke-width="3.5"
        stroke-dasharray="60 90 130 70 40 120"
        d={COAST}
        transform="translate(0 44) scale(1.24 1.3)"
      />
      <Pier />
      <Ground />
      <NewspaperBox />
      <Lighthouse />
    </svg>
  );
}

/**
 * One tile of the open water: short ripples, drawn once and repeated over
 * the whole first screen (`LandingHero-water`). 420 by 300.
 */
export const WATER = { width: 420, height: 300 } as const;

export function Ripples(): VNode {
  return (
    <path
      class="LandingHero-ripple"
      stroke-width="2.4"
      d="M24 38q9-8 18 0q9 8 18 0q9-8 18 0M196 20q8-7 16 0M330 64q10-8 20 0q10 8 20 0M112 112q8-7 16 0q8 7 16 0q8-7 16 0M268 148q9-8 18 0M30 176q10-8 20 0q10 8 20 0M362 214q8-7 16 0q8 7 16 0q8-7 16 0M158 236q9-8 18 0q9 8 18 0M60 276q8-7 16 0M252 282q10-8 20 0q10 8 20 0q10-8 20 0"
    />
  );
}
