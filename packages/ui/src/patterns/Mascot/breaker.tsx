/** @jsxImportSource preact */
/**
 * Breaker the gull's nine poses, board 33's drawings (`Mascots2.dc.html`) in
 * their own `viewBox` units. Which class paints what: `Mascot.css`.
 *
 * Where this differs from the board, the design system or the issue wins:
 * the cheek is solid pink (no translucent colour but the lighthouse beam's,
 * design system README), the letter is `pale` (pure white is the gull's
 * alone), and the lines drawn on the page itself, not on the gull (the far
 * arcs, the call marks), are `ink`: `gull-line` is the same in both themes
 * and does not show on the dark `paper`.
 */
import type { VNode } from "preact";
import type { Drawing } from "./drawing.ts";

/** Legs, with the line around the yellow so they read on paper (README). */
function Legs(): VNode {
  return (
    <>
      <path class="Mascot-stroke-line" stroke-width="6.5" d="M58,90 V108 M72,90 V108" />
      <path
        class="Mascot-fill-sun Mascot-stroke-line"
        stroke-width="1.5"
        stroke-linejoin="round"
        d="M58,106 L46,113 H63 Z M72,106 L60,113 H77 Z"
      />
      <path class="Mascot-stroke-sun" stroke-width="4.5" d="M58,90 V109 M72,90 V109" />
    </>
  );
}

/** Tail, body, wing and wing tip, from the side. */
function Body(): VNode {
  return (
    <>
      <path
        class="Mascot-fill-line Mascot-stroke-line"
        stroke-width="2"
        stroke-linejoin="round"
        d="M100,72 L121,75 L104,87 Z"
      />
      <path
        class="Mascot-fill-white Mascot-stroke-line"
        stroke-width="2.5"
        stroke-linejoin="round"
        d="M24,44 C24,34 32,30 40,30 C50,30 55,38 55,46 C62,47 70,48 76,50 C94,55 105,66 111,76 C99,92 71,98 53,95 C39,92 31,86 30,74 C29,66 30,60 32,56 C27,54 24,50 24,44 Z"
      />
      <path
        class="Mascot-fill-wing Mascot-stroke-line"
        stroke-width="2.5"
        stroke-linejoin="round"
        d="M52,66 C66,58 86,64 100,78 C84,86 62,84 52,66 Z"
      />
      <path class="Mascot-fill-line" d="M100,78 C96,74 91,71 86,69 L88,82 Z" />
      <path
        class="Mascot-stroke-line"
        stroke-width="1.5"
        stroke-linecap="round"
        d="M64,70 q7,5 14,3"
      />
    </>
  );
}

/** Beak with its red spot. */
function Beak(): VNode {
  return (
    <>
      <path
        class="Mascot-fill-sun Mascot-stroke-line"
        stroke-width="2.5"
        stroke-linejoin="round"
        d="M26,41 L12,46.5 L27,51 Z"
      />
      <circle class="Mascot-fill-red" cx="18" cy="48" r="1.6" />
    </>
  );
}

/** Eye and cheek. */
function Eye(): VNode {
  return (
    <>
      <circle class="Mascot-fill-line" cx="37" cy="41" r="3" />
      <circle class="Mascot-fill-white" cx="38" cy="39.9" r="1.1" />
      <circle class="Mascot-fill-pink" cx="35" cy="50" r="3.2" />
    </>
  );
}

/** The whole gull in flight. */
function Flying(): VNode {
  return (
    <>
      <path
        class="Mascot-fill-wing Mascot-stroke-line"
        stroke-width="2.5"
        stroke-linejoin="round"
        d="M76,56 C80,32 98,16 120,12 C112,32 104,48 100,62 Z"
      />
      <path class="Mascot-fill-line" d="M120,12 C114,14 109,19 105,26 L117,22 Z" />
      <path
        class="Mascot-fill-line Mascot-stroke-line"
        stroke-width="2"
        stroke-linejoin="round"
        d="M120,64 L144,58 L140,76 Z"
      />
      <path
        class="Mascot-fill-white Mascot-stroke-line"
        stroke-width="2.5"
        stroke-linejoin="round"
        d="M29,58 C29,48 36,43 44,43 C52,43 57,47 59,53 C82,48 108,54 128,66 C104,84 60,86 42,72 C34,70 29,65 29,58 Z"
      />
      <path
        class="Mascot-fill-white Mascot-stroke-line"
        stroke-width="2.5"
        stroke-linejoin="round"
        d="M64,60 C58,38 68,16 84,6 C90,28 92,46 90,64 Z"
      />
      <path class="Mascot-fill-line" d="M84,6 C79,10 75,17 72,25 L86,22 Z" />
      <path
        class="Mascot-stroke-line"
        stroke-width="1.5"
        stroke-linecap="round"
        d="M71,44 q7,3 14,0 M69,54 q9,3 18,0"
      />
      <path
        class="Mascot-fill-sun Mascot-stroke-line"
        stroke-width="2.5"
        stroke-linejoin="round"
        d="M30,54 L16,59.5 L31,64 Z"
      />
      <circle class="Mascot-fill-red" cx="22" cy="61" r="1.6" />
      <circle class="Mascot-fill-line" cx="41" cy="54" r="3" />
      <circle class="Mascot-fill-white" cx="42" cy="52.9" r="1.1" />
      <circle class="Mascot-fill-pink" cx="39" cy="63" r="3.2" />
    </>
  );
}

/** Legs, from the front and from behind. */
function FrontLegs(): VNode {
  return (
    <>
      <path class="Mascot-stroke-line" stroke-width="6.5" d="M42,92 V108 M58,92 V108" />
      <path
        class="Mascot-fill-sun Mascot-stroke-line"
        stroke-width="1.5"
        stroke-linejoin="round"
        d="M42,106 L32,113 H50 Z M58,106 L50,113 H68 Z"
      />
      <path class="Mascot-stroke-sun" stroke-width="4.5" d="M42,92 V109 M58,92 V109" />
    </>
  );
}

/** The body, from the front and from behind. */
function Round(): VNode {
  return (
    <>
      <path
        class="Mascot-fill-white Mascot-stroke-line"
        stroke-width="2.5"
        stroke-linejoin="round"
        d="M50,12 C62,12 68,22 67,32 C80,40 86,56 84,72 C82,88 68,97 50,97 C32,97 18,88 16,72 C14,56 20,40 33,32 C32,22 38,12 50,12 Z"
      />
    </>
  );
}

export const BREAKER = {
  far: {
    viewBox: "0 0 80 40",
    shapes: () => (
      <>
        <path
          class="Mascot-stroke-ink"
          stroke-width="3.5"
          stroke-linecap="round"
          d="M12,26 q14,-16 28,0 q14,-16 28,0"
        />
      </>
    ),
  },
  flying: {
    viewBox: "0 0 160 110",
    shapes: () => (
      <>
        <Flying />
      </>
    ),
  },
  letter: {
    viewBox: "0 0 160 110",
    shapes: () => (
      <>
        <Flying />
        <g transform="rotate(-8 14 70)">
          <rect
            class="Mascot-fill-pale Mascot-stroke-line"
            stroke-width="2"
            x="2"
            y="62"
            width="24"
            height="16"
          />
          <path
            class="Mascot-stroke-line"
            stroke-width="2"
            stroke-linejoin="round"
            d="M2,62 L14,72 L26,62"
          />
          <circle class="Mascot-fill-red" cx="14" cy="73" r="2.6" />
        </g>
      </>
    ),
  },
  standing: {
    viewBox: "0 20 130 98",
    shapes: () => (
      <>
        <Legs />
        <Body />
        <Beak />
        <Eye />
      </>
    ),
  },
  floating: {
    viewBox: "0 20 130 92",
    shapes: () => (
      <>
        <Body />
        <Beak />
        <Eye />
        <path
          class="Mascot-fill-blue"
          d="M-10,88 q10,-7 20,0 t20,0 t20,0 t20,0 t20,0 t20,0 t20,0 V114 H-10 Z"
        />
      </>
    ),
  },
  front: {
    viewBox: "0 4 100 114",
    shapes: () => (
      <>
        <FrontLegs />
        <Round />
        <path
          class="Mascot-fill-wing Mascot-stroke-line"
          stroke-width="2.5"
          stroke-linejoin="round"
          d="M19,50 C9,60 10,80 24,90 C21,76 20,62 19,50 Z M81,50 C91,60 90,80 76,90 C79,76 80,62 81,50 Z"
        />
        <circle class="Mascot-fill-pink" cx="37" cy="35" r="3.2" />
        <circle class="Mascot-fill-pink" cx="63" cy="35" r="3.2" />
        <circle class="Mascot-fill-line" cx="42" cy="26" r="3" />
        <circle class="Mascot-fill-line" cx="58" cy="26" r="3" />
        <circle class="Mascot-fill-white" cx="43" cy="24.9" r="1.1" />
        <circle class="Mascot-fill-white" cx="59" cy="24.9" r="1.1" />
        <path
          class="Mascot-fill-sun Mascot-stroke-line"
          stroke-width="2.2"
          stroke-linejoin="round"
          d="M50,29 L44.5,34 L50,41 L55.5,34 Z"
        />
        <circle class="Mascot-fill-red" cx="50" cy="37" r="1.4" />
      </>
    ),
  },
  behind: {
    viewBox: "0 4 100 114",
    shapes: () => (
      <>
        <FrontLegs />
        <Round />
        <path
          class="Mascot-fill-line Mascot-stroke-line"
          stroke-width="2"
          stroke-linejoin="round"
          d="M44,95 L50,106 L56,95 Z"
        />
        <path
          class="Mascot-fill-wing Mascot-stroke-line"
          stroke-width="2.5"
          stroke-linejoin="round"
          d="M22,48 C28,40 44,41 50,50 C50,66 46,82 41,93 C28,86 18,68 22,48 Z M78,48 C72,40 56,41 50,50 C50,66 54,82 59,93 C72,86 82,68 78,48 Z"
        />
        <path class="Mascot-fill-line" d="M41,93 L43,81 L49,92 Z M59,93 L57,81 L51,92 Z" />
        <path
          class="Mascot-stroke-line"
          stroke-width="1.5"
          stroke-linecap="round"
          d="M32,62 q6,4 12,2 M56,64 q6,2 12,-2"
        />
      </>
    ),
  },
  post: {
    viewBox: "0 20 130 126",
    shapes: () => (
      <>
        <Legs />
        <Body />
        <Beak />
        <Eye />
        <rect class="Mascot-fill-ink-2" x="46" y="114" width="38" height="34" />
        <path class="Mascot-stroke-ink-2" stroke-width="5" stroke-linecap="round" d="M40,114 H90" />
      </>
    ),
  },
  calling: {
    viewBox: "-8 20 138 98",
    shapes: () => (
      <>
        <Legs />
        <Body />
        <path
          class="Mascot-fill-sun Mascot-stroke-line"
          stroke-width="2.5"
          stroke-linejoin="round"
          d="M26,40 L10,38 L27,45.5 Z"
        />
        <path
          class="Mascot-fill-sun Mascot-stroke-line"
          stroke-width="2.5"
          stroke-linejoin="round"
          d="M27,47 L13,55 L28,51.5 Z"
        />
        <path
          class="Mascot-stroke-ink"
          stroke-width="2"
          stroke-linecap="round"
          d="M4,34 L-2,31 M2,46 H-5 M5,58 L-1,61"
        />
        <Eye />
      </>
    ),
  },
} satisfies Record<string, Drawing>;
