/** @jsxImportSource preact */
/**
 * The topic page's "Also up right now" band (#128, boards 03 and 04): a few
 * other waves, each with its height, its headline and its change, side by
 * side on desktop and in rows on phones. A headline's size follows its
 * wave's height, as on the front page (`Headline.css` reads `data-height`).
 * A source group's page (#136, boards 22 and 23) uses it for the waves the
 * group took part in, with a note and no link. Styles: `RelatedWaves.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";
import { type HeadlineStory, heightDigits } from "../Headline/Headline.tsx";

/** One wave: a front-page headline without its sources, its change left out when it is not known. */
export type RelatedWave = Omit<HeadlineStory, "meta" | "delta"> & { delta?: string };

export interface RelatedWavesProps {
  /** The band's id. */
  id: string;
  /** The section's name in the rail. */
  name: string;
  /** One sentence under the name; a group's page (#136) has one. */
  note?: string;
  /** The link back to the front page; a group's page (#136) has none. */
  link?: { href: string; text: string };
  /** The waves, in the order to show them. */
  waves: readonly RelatedWave[];
}

export function RelatedWaves(props: RelatedWavesProps): VNode {
  return (
    <Band
      id={props.id}
      name={props.name}
      {...(props.note === undefined ? {} : { note: props.note })}
      {...(props.link === undefined ? {} : { link: props.link })}
    >
      <ul class="RelatedWaves">
        {props.waves.map((w) => (
          <li key={w.href} class="RelatedWaves-wave">
            <data
              class={w.formedToday ? "RelatedWaves-number RelatedWaves-new" : "RelatedWaves-number"}
              value={w.height}
            >
              {Math.round(w.height)}
            </data>
            <div class="RelatedWaves-text">
              <h3
                class={`Headline-title RelatedWaves-title${w.fading ? " Headline-fading" : ""}`}
                data-height={heightDigits(w.height)}
              >
                <a class="Headline-link" href={w.href} lang={w.title.lang}>
                  {w.title.text}
                </a>
              </h3>
              {w.delta === undefined ? null : <p class="RelatedWaves-delta">{w.delta}</p>}
            </div>
          </li>
        ))}
      </ul>
    </Band>
  );
}
