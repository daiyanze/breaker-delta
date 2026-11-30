/** @jsxImportSource preact */
/**
 * The front page's "Classifieds" section (boards 01 and 02, #124): the
 * echoes that have one source so far, one `ClassifiedAd` each, in columns,
 * then the site's own ad. Its band holds a note, the link to the Echoes page
 * and a message in a bottle. With no echo waiting the section is its name,
 * one sentence and the link. Styles: `Classifieds.css`.
 *
 * The second box is the `sun` one and the fourth the inverse one, as on the
 * boards: places in the list, whatever the echoes are. The order is the
 * edition's.
 */
import type { ComponentChildren, VNode } from "preact";
import { Band } from "../Band/Band.tsx";
import {
  type AdVariant,
  ClassifiedAd,
  type ClassifiedAdProps,
} from "../ClassifiedAd/ClassifiedAd.tsx";

/** An echo's box, with the id that keys it. */
export type ClassifiedEcho = Required<Pick<ClassifiedAdProps, "href" | "source" | "title">> & {
  id: string;
};

/** The forms an echo's box takes; `own` is the site's. */
type EchoVariant = Exclude<AdVariant, "own">;

export interface ClassifiedsProps {
  /** The section's name in the rail. */
  name: string;
  /** The rail's note, under the name. */
  note: string;
  /** The link to the Echoes page. */
  link: { href: string; text: string };
  /** The bottle's accessible name. */
  bottle: string;
  /** The echoes that have one source so far, in the edition's order. */
  echoes: readonly ClassifiedEcho[];
  /** The line under an echo's title, per form of its box. */
  seeks: Readonly<Record<EchoVariant, string>>;
  /** The site's own ad, the last box. */
  own: Pick<ClassifiedAdProps, "href" | "title" | "text">;
  /** The one sentence the section says when `echoes` is empty. */
  none: string;
  /** After the boxes: the front page's fixture note. */
  children?: ComponentChildren;
}

/** The places, from 0, of the two filled boxes (boards 01 and 02). */
const SUN_AT = 1;
const INVERSE_AT = 3;

function variantAt(place: number): EchoVariant {
  if (place === SUN_AT) return "sun";
  return place === INVERSE_AT ? "inverse" : "plain";
}

/** A wave line across the 260-wide drawing and past both its edges. */
const water = (y: number, rise: number) =>
  `M-20,${y} q10,${-rise} 20,0 ${Array<string>(14).fill("t20,0").join(" ")}`;

/**
 * The message in a bottle (board 01): flat colour with `ink` outlines. The
 * bottle rises and falls (`Classifieds-bob`); the sea stands still, since
 * the design system names the bottle's motion alone.
 */
function Bottle(props: { label: string }): VNode {
  return (
    <svg class="Classifieds-bottle" viewBox="0 0 260 160" role="img" aria-label={props.label}>
      <path class="Classifieds-line" d="M196,26 q8,-9 16,0 q8,-9 16,0" />
      <path class="Classifieds-far" d={`${water(104, 7)} V160 H-20 Z`} />
      <g class="Classifieds-float">
        <g transform="translate(-4 22) rotate(-22 130 62)">
          <path
            class="Classifieds-glass"
            d="M64,40 H140 C152,40 158,54 172,54 H196 V70 H172 C158,70 152,84 140,84 H64 C56,84 50,78 50,70 V54 C50,46 56,40 64,40 Z"
          />
          <rect class="Classifieds-paper" x="76" y="50" width="58" height="24" rx="4" />
          <path class="Classifieds-writing" d="M84,58 H96 M84,65 H94 M116,58 H128 M116,65 H124" />
          <rect class="Classifieds-seal" x="101" y="50" width="9" height="24" />
          <path class="Classifieds-shine" d="M62,47 H126" />
          <rect class="Classifieds-glass" x="195" y="50" width="8" height="24" rx="2.5" />
          <rect class="Classifieds-cork" x="203" y="55" width="13" height="14" rx="2.5" />
        </g>
      </g>
      <path class="Classifieds-near" d={`${water(118, 8)} V160 H-20 Z`} />
      <path class="Classifieds-ripple" d={water(136, 5)} />
    </svg>
  );
}

export function Classifieds(props: ClassifiedsProps): VNode {
  if (props.echoes.length === 0) {
    return (
      <Band id="classifieds" name={props.name} link={props.link}>
        <div class="Classifieds">
          <p class="Classifieds-none">{props.none}</p>
          {props.children}
        </div>
      </Band>
    );
  }
  return (
    <Band
      id="classifieds"
      name={props.name}
      note={props.note}
      link={props.link}
      art={<Bottle label={props.bottle} />}
    >
      <div class="Classifieds">
        <ul class="Classifieds-list">
          {props.echoes.map(({ id, href, source, title }, place) => {
            const variant = variantAt(place);
            return (
              <li key={id} class="Classifieds-item">
                <ClassifiedAd
                  href={href}
                  source={source}
                  title={title}
                  text={props.seeks[variant]}
                  variant={variant}
                />
              </li>
            );
          })}
          <li class="Classifieds-item">
            <ClassifiedAd {...props.own} variant="own" />
          </li>
        </ul>
        {props.children}
      </div>
    </Band>
  );
}
