/** @jsxImportSource preact */
/**
 * What the search page shows when nothing matched (#142, board 28): a
 * telescope over the sea in the rail, one sentence as the heading, a line
 * of advice, and two ways out. The `EmptyState` README allows one button, so
 * the first way out is a button and the second a link (board 28 draws two
 * buttons). The section opens under a heavy rule, as the box above it closes
 * the page's header. Finished text and ready hrefs; no island. Styles:
 * `SearchNone.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";

export interface SearchNoneProps {
  /** "Nothing on the horizon for “quantum toaster”." */
  title: string;
  /** The advice under it. */
  text: string;
  /** The first way out, a button: "See the 16 waves up now". */
  primary: { href: string; text: string };
  /** The second, a link: "Browse today’s 214 echoes". */
  secondary: { href: string; text: string };
}

/** Board 28's telescope on two lines of sea, drawn in the theme's colours. Decoration. */
function Telescope(): VNode {
  const sea = (y: number) => `M0,${y} q15,-7 30,0 t30,0 t30,0 t30,0 t30,0 t30,0 t30,0 t30,0`;
  return (
    <svg class="SearchNone-art" viewBox="0 0 240 150" aria-hidden="true">
      <path class="SearchNone-sea" d={sea(112)} />
      <path class="SearchNone-sea SearchNone-far" d={sea(130)} />
      <g transform="rotate(-14 120 60)">
        <rect class="SearchNone-tube" x="36" y="48" width="64" height="26" />
        <rect class="SearchNone-tube SearchNone-sun" x="100" y="44" width="52" height="34" />
        <rect class="SearchNone-tube" x="152" y="38" width="40" height="46" />
        <path class="SearchNone-rim" d="M192,38 V84" />
        <path class="SearchNone-rim" d="M36,48 V74" />
      </g>
    </svg>
  );
}

export function SearchNone(props: SearchNoneProps): VNode {
  return (
    <section class="SearchNone" aria-labelledby="search-none">
      <div class="SearchNone-rail">
        <Telescope />
      </div>
      <div class="SearchNone-body">
        <h2 id="search-none" class="SearchNone-title">
          {props.title}
        </h2>
        <p class="SearchNone-text">{props.text}</p>
        <p class="SearchNone-ways">
          <Button href={props.primary.href}>{props.primary.text}</Button>
          <a class="SearchNone-link" href={props.secondary.href}>
            {props.secondary.text}
          </a>
        </p>
      </div>
    </section>
  );
}
