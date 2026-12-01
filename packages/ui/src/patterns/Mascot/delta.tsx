/** @jsxImportSource preact */
/**
 * Delta the cat's nine poses, board 33's drawings (`Mascots2.dc.html`) in
 * their own `viewBox` units. Flat `cat`, no outline; paws, haunch, mouth
 * and whiskers in `ink-2`. Which class paints what: `Mascot.css`.
 *
 * Board 33 draws the eyes' glint pure white; the issue keeps pure white for
 * the gull, so it is `pale` here. The board hides the peeking head below the
 * edge with a `paper` rectangle, which leaves a sliver of chin and shows on
 * any other ground; here the head's ellipse ends at the edge.
 */
import type { VNode } from "preact";
import type { Drawing } from "./drawing.ts";

/** Tail, body and haunch, lying with the paws tucked in. */
function Lying(): VNode {
  return (
    <>
      <path
        class="Mascot-stroke-cat"
        stroke-width="6"
        stroke-linecap="round"
        d="M118,60 C134,64 147,58 145,46 C144,39 136,39 137,45"
      />
      <path class="Mascot-fill-cat" d="M66,67 C62,51 78,41 97,41 C116,41 128,52 125,67 Z" />
      <path
        class="Mascot-stroke-ink-2"
        stroke-width="1.2"
        stroke-linecap="round"
        d="M101,66 C101,57 109,52 118,55"
      />
    </>
  );
}

/** Ears and head, seen from the side. */
function Head(): VNode {
  return (
    <>
      <path
        class="Mascot-fill-cat Mascot-stroke-cat"
        stroke-width="3"
        stroke-linejoin="round"
        d="M50,43 L51,27 L62,37 Z M66,37 L77,27 L78,43 Z"
      />
      <path class="Mascot-fill-pink" d="M53,38 L53.5,32 L58,36 Z M70,36 L74.5,32 L75,38 Z" />
      <ellipse class="Mascot-fill-cat" cx="64" cy="51" rx="16.5" ry="14.5" />
    </>
  );
}

/** The tucked-in paws. */
function Paws(): VNode {
  return (
    <>
      <ellipse
        class="Mascot-fill-cat Mascot-stroke-ink-2"
        stroke-width="1.2"
        cx="60"
        cy="66"
        rx="6"
        ry="3.6"
      />
      <ellipse
        class="Mascot-fill-cat Mascot-stroke-ink-2"
        stroke-width="1.2"
        cx="73"
        cy="66"
        rx="6"
        ry="3.6"
      />
    </>
  );
}

/** Nose, mouth and whiskers. */
function Face(): VNode {
  return (
    <>
      <path class="Mascot-fill-pink" d="M62.4,55 h2.8 l-1.4,1.7 Z" />
      <path
        class="Mascot-stroke-ink-2"
        stroke-width="1"
        stroke-linecap="round"
        d="M63.8,56.7 q-1.6,2 -3.4,0.7 M63.8,56.7 q1.6,2 3.4,0.7"
      />
      <path
        class="Mascot-stroke-ink-2"
        stroke-width="1"
        stroke-linecap="round"
        d="M50,55 L43,53.5 M50,57.5 L44,59.5 M78,55 L85,53.5 M78,57.5 L84,59.5"
      />
    </>
  );
}

/** Round pupils, as every pose with open eyes has (README). */
function OpenEyes(): VNode {
  return (
    <>
      <circle class="Mascot-fill-sun" cx="57.8" cy="50" r="4.4" />
      <circle class="Mascot-fill-sun" cx="69.8" cy="50" r="4.4" />
      <circle class="Mascot-fill-cat" cx="57.8" cy="50" r="2.2" />
      <circle class="Mascot-fill-cat" cx="69.8" cy="50" r="2.2" />
      <circle class="Mascot-fill-pale" cx="59.3" cy="48.4" r="1" />
      <circle class="Mascot-fill-pale" cx="71.3" cy="48.4" r="1" />
    </>
  );
}

/** The body on its legs. */
function Trunk(): VNode {
  return (
    <>
      <path
        class="Mascot-fill-cat"
        d="M66,58 C62,47 78,41 97,41 C116,41 129,49 127,58 C126,64 120,66 112,67 C102,69 88,69 78,67 C71,66 67,63 66,58 Z"
      />
    </>
  );
}

export const DELTA = {
  napping: {
    viewBox: "40 23 112 48",
    shapes: () => (
      <>
        <Lying />
        <Head />
        <Paws />
        <path
          class="Mascot-stroke-sun"
          stroke-width="1.8"
          stroke-linecap="round"
          d="M54,51 q3.8,3.8 7.6,0 M66,51 q3.8,3.8 7.6,0"
        />
        <Face />
      </>
    ),
  },
  "half-awake": {
    viewBox: "40 23 112 48",
    shapes: () => (
      <>
        <Lying />
        <Head />
        <Paws />
        <path
          class="Mascot-fill-sun"
          d="M53.2,50.4 Q57.8,57.6 62.4,50.4 Z M65.2,50.4 Q69.8,57.6 74.4,50.4 Z"
        />
        <path
          class="Mascot-fill-cat"
          d="M55.1,50.4 a2.7,2.7 0 0 0 5.4,0 Z M67.1,50.4 a2.7,2.7 0 0 0 5.4,0 Z"
        />
        <path
          class="Mascot-stroke-sun"
          stroke-width="1.8"
          stroke-linecap="round"
          d="M52.8,50.4 H62.8 M64.8,50.4 H74.8"
        />
        <Face />
      </>
    ),
  },
  standing: {
    viewBox: "40 10 112 62",
    shapes: () => (
      <>
        <path class="Mascot-stroke-cat" stroke-width="6" stroke-linecap="round" d="M76,46 V66" />
        <ellipse class="Mascot-fill-cat" cx="74.5" cy="67" rx="5" ry="3" />
        <path class="Mascot-stroke-cat" stroke-width="6" stroke-linecap="round" d="M86,46 V66" />
        <ellipse class="Mascot-fill-cat" cx="84.5" cy="67" rx="5" ry="3" />
        <path class="Mascot-stroke-cat" stroke-width="6" stroke-linecap="round" d="M106,46 V66" />
        <ellipse class="Mascot-fill-cat" cx="104.5" cy="67" rx="5" ry="3" />
        <path class="Mascot-stroke-cat" stroke-width="6" stroke-linecap="round" d="M116,46 V66" />
        <ellipse class="Mascot-fill-cat" cx="114.5" cy="67" rx="5" ry="3" />
        <g transform="translate(0 -13)">
          <path
            class="Mascot-stroke-cat"
            stroke-width="6"
            stroke-linecap="round"
            d="M118,60 C134,64 147,58 145,46 C144,39 136,39 137,45"
          />
          <Trunk />
          <Head />
          <OpenEyes />
          <Face />
        </g>
      </>
    ),
  },
  walking: {
    viewBox: "40 -4 112 76",
    shapes: () => (
      <>
        <path class="Mascot-stroke-cat" stroke-width="6" stroke-linecap="round" d="M77,46 L72,66" />
        <ellipse class="Mascot-fill-cat" cx="70.5" cy="67" rx="5" ry="3" />
        <path class="Mascot-stroke-cat" stroke-width="6" stroke-linecap="round" d="M85,46 L92,66" />
        <ellipse class="Mascot-fill-cat" cx="90.5" cy="67" rx="5" ry="3" />
        <path
          class="Mascot-stroke-cat"
          stroke-width="6"
          stroke-linecap="round"
          d="M107,46 L102,66"
        />
        <ellipse class="Mascot-fill-cat" cx="100.5" cy="67" rx="5" ry="3" />
        <path
          class="Mascot-stroke-cat"
          stroke-width="6"
          stroke-linecap="round"
          d="M115,46 L122,66"
        />
        <ellipse class="Mascot-fill-cat" cx="120.5" cy="67" rx="5" ry="3" />
        <g transform="translate(0 -13)">
          <path
            class="Mascot-stroke-cat"
            stroke-width="6"
            stroke-linecap="round"
            d="M122,56 C128,44 123,30 127,16"
          />
          <Trunk />
          <Head />
          <OpenEyes />
          <Face />
        </g>
      </>
    ),
  },
  stretching: {
    viewBox: "0 0 132 82",
    shapes: () => (
      <>
        <path
          class="Mascot-stroke-cat"
          stroke-width="6"
          stroke-linecap="round"
          d="M106,36 C120,28 120,12 112,8"
        />
        <path
          class="Mascot-stroke-cat"
          stroke-width="7"
          stroke-linecap="round"
          d="M94,50 V74 M104,48 V74"
        />
        <ellipse class="Mascot-fill-cat" cx="92.5" cy="75" rx="5.5" ry="3" />
        <ellipse class="Mascot-fill-cat" cx="102.5" cy="75" rx="5.5" ry="3" />
        <path
          class="Mascot-fill-cat"
          d="M86,32 C96,27 108,31 110,41 C111,50 104,56 94,58 C74,61 50,69 30,72 L27,58 C46,54 68,44 86,32 Z"
        />
        <path
          class="Mascot-stroke-cat"
          stroke-width="6"
          stroke-linecap="round"
          d="M40,68 H10 M40,73 H14"
        />
        <path
          class="Mascot-fill-cat Mascot-stroke-cat"
          stroke-width="3"
          stroke-linejoin="round"
          d="M18,50 L17,33 L30,43 Z M34,42 L45,32 L47,49 Z"
        />
        <path class="Mascot-fill-pink" d="M20.5,45 L20.5,38 L26,42 Z M38,42 L43,37 L44,44 Z" />
        <ellipse class="Mascot-fill-cat" cx="32" cy="57" rx="16.5" ry="14.5" />
        <path
          class="Mascot-stroke-sun"
          stroke-width="1.8"
          stroke-linecap="round"
          d="M22,57 q3.6,-3.8 7.2,0 M34,57 q3.6,-3.8 7.2,0"
        />
        <path class="Mascot-fill-pink" d="M30.4,61 h2.8 l-1.4,1.7 Z" />
      </>
    ),
  },
  sitting: {
    viewBox: "0 0 100 114",
    shapes: () => (
      <>
        <path
          class="Mascot-stroke-cat"
          stroke-width="7"
          stroke-linecap="round"
          d="M70,102 C92,106 96,82 84,74 C80,71 76,74 78,78"
        />
        <path class="Mascot-fill-cat" d="M28,108 C22,84 34,62 50,62 C66,62 78,84 72,108 Z" />
        <path
          class="Mascot-stroke-ink-2"
          stroke-width="1.2"
          stroke-linecap="round"
          d="M43,82 V102 M57,82 V102"
        />
        <path
          class="Mascot-fill-cat Mascot-stroke-cat"
          stroke-width="4"
          stroke-linejoin="round"
          d="M27,32 L27,6 L46,19 Z M54,19 L73,6 L73,32 Z"
        />
        <path class="Mascot-fill-pink" d="M31,25 L31,13 L40,19 Z M60,19 L69,13 L69,25 Z" />
        <ellipse class="Mascot-fill-cat" cx="50" cy="42" rx="27" ry="24" />
        <circle class="Mascot-fill-sun" cx="40.2" cy="43" r="7.6" />
        <circle class="Mascot-fill-sun" cx="59.8" cy="43" r="7.6" />
        <circle class="Mascot-fill-cat" cx="40.2" cy="43" r="3.9" />
        <circle class="Mascot-fill-cat" cx="59.8" cy="43" r="3.9" />
        <circle class="Mascot-fill-pale" cx="42.8" cy="40.2" r="1.8" />
        <circle class="Mascot-fill-pale" cx="62.4" cy="40.2" r="1.8" />
        <path class="Mascot-fill-pink" d="M47.6,51 h4.8 l-2.4,2.8 Z" />
        <path
          class="Mascot-stroke-ink-2"
          stroke-width="1.2"
          stroke-linecap="round"
          d="M50,53.8 q-2.6,3.4 -5.4,1.2 M50,53.8 q2.6,3.4 5.4,1.2"
        />
        <path
          class="Mascot-stroke-ink-2"
          stroke-width="1"
          stroke-linecap="round"
          d="M29,50 L21,48.5 M29,53 L22,55.5 M71,50 L79,48.5 M71,53 L78,55.5"
        />
        <ellipse
          class="Mascot-fill-cat Mascot-stroke-ink-2"
          stroke-width="1.2"
          cx="43"
          cy="107"
          rx="6.5"
          ry="4.5"
        />
        <ellipse
          class="Mascot-fill-cat Mascot-stroke-ink-2"
          stroke-width="1.2"
          cx="57"
          cy="107"
          rx="6.5"
          ry="4.5"
        />
      </>
    ),
  },
  behind: {
    viewBox: "0 0 104 114",
    shapes: () => (
      <>
        <path
          class="Mascot-stroke-cat"
          stroke-width="7"
          stroke-linecap="round"
          d="M62,104 C86,112 100,100 93,86"
        />
        <path class="Mascot-fill-cat" d="M28,108 C22,84 34,62 50,62 C66,62 78,84 72,108 Z" />
        <path
          class="Mascot-fill-cat Mascot-stroke-cat"
          stroke-width="4"
          stroke-linejoin="round"
          d="M27,32 L27,6 L46,19 Z M54,19 L73,6 L73,32 Z"
        />
        <ellipse class="Mascot-fill-cat" cx="50" cy="42" rx="27" ry="24" />
        <path
          class="Mascot-stroke-ink-2"
          stroke-width="1.2"
          stroke-linecap="round"
          d="M39,76 q5,-5 10,0 M51,76 q5,-5 10,0"
        />
        <path
          class="Mascot-stroke-ink-2"
          stroke-width="1.2"
          stroke-linecap="round"
          d="M50,84 V100"
        />
      </>
    ),
  },
  "curled-up": {
    viewBox: "0 0 110 84",
    shapes: () => (
      <>
        <ellipse class="Mascot-fill-cat" cx="57" cy="48" rx="41" ry="29" />
        <path
          class="Mascot-stroke-cat"
          stroke-width="8"
          stroke-linecap="round"
          d="M94,58 C90,78 52,80 30,72"
        />
        <path
          class="Mascot-stroke-ink-2"
          stroke-width="1.2"
          stroke-linecap="round"
          d="M90,60 C84,71 58,73 42,69"
        />
        <path
          class="Mascot-fill-cat Mascot-stroke-cat"
          stroke-width="3"
          stroke-linejoin="round"
          d="M20,48 L19,31 L32,41 Z M36,40 L47,30 L49,47 Z"
        />
        <path class="Mascot-fill-pink" d="M22.5,43 L22.5,36 L28,40 Z M40,40 L45,35 L46,42 Z" />
        <ellipse class="Mascot-fill-cat" cx="34" cy="55" rx="17" ry="15" />
        <path
          class="Mascot-stroke-sun"
          stroke-width="1.8"
          stroke-linecap="round"
          d="M24,56 q3.6,3.6 7.2,0 M36,56 q3.6,3.6 7.2,0"
        />
        <path class="Mascot-fill-pink" d="M32.4,60 h2.8 l-1.4,1.7 Z" />
      </>
    ),
  },
  peeking: {
    viewBox: "0 0 100 64",
    shapes: () => (
      <>
        <path
          class="Mascot-fill-cat Mascot-stroke-cat"
          stroke-width="4"
          stroke-linejoin="round"
          d="M27,30 L27,5 L46,18 Z M54,18 L73,5 L73,30 Z"
        />
        <path class="Mascot-fill-pink" d="M31,24 L31,12 L40,18 Z M60,18 L69,12 L69,24 Z" />
        <path class="Mascot-fill-cat" d="M25.45,50 A27,24 0 1 1 74.55,50 Z" />
        <circle class="Mascot-fill-sun" cx="40.2" cy="38" r="7.6" />
        <circle class="Mascot-fill-sun" cx="59.8" cy="38" r="7.6" />
        <circle class="Mascot-fill-cat" cx="40.2" cy="38.6" r="3.9" />
        <circle class="Mascot-fill-cat" cx="59.8" cy="38.6" r="3.9" />
        <circle class="Mascot-fill-pale" cx="42.8" cy="35.6" r="1.8" />
        <circle class="Mascot-fill-pale" cx="62.4" cy="35.6" r="1.8" />
        <path class="Mascot-stroke-ink" stroke-width="4" d="M0,50 H100" />
        <ellipse
          class="Mascot-fill-cat Mascot-stroke-ink-2"
          stroke-width="1.2"
          cx="28"
          cy="49"
          rx="7.5"
          ry="4.6"
        />
        <ellipse
          class="Mascot-fill-cat Mascot-stroke-ink-2"
          stroke-width="1.2"
          cx="72"
          cy="49"
          rx="7.5"
          ry="4.6"
        />
      </>
    ),
  },
} satisfies Record<string, Drawing>;
