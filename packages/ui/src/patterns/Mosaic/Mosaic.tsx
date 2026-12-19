/** @jsxImportSource preact */
/**
 * The front page's mosaic (owner, 2026-12-19, design "B2";
 * `design/system/components/Mosaic`): the edition's tallest waves as square
 * tiles on one grid, read left to right and top to bottom by rank. The
 * lead tile is three columns by two rows, with its wave height printed on
 * a quarter of the sun; the next five waves are wide tiles, the four after
 * them single ones. Two tiles are not waves, and each has a job: the
 * subscribe form on `sun` with Breaker carrying a letter, and the editions
 * tile on `tint`, where Delta naps on a pile of papers. Under the tiles,
 * the waves the mosaic has no room for are a list in columns. No rule, no
 * frame and no shadow: a tile is told from its neighbour by its ground,
 * which also says the wave's state. Styles: `Mosaic.css`.
 *
 * Everything works without JavaScript; the form and the countdown are
 * their own islands.
 */
import type { VNode } from "preact";
import { Mascot } from "../Mascot/Mascot.tsx";
import NextEdition, { type NextEditionProps } from "../NextEdition/NextEdition.island.tsx";
import { SubscribeForm, type SubscribeFormProps } from "../SubscribeForm/SubscribeForm.tsx";

/** How a wave is doing, which is its tile's ground: formed today, going out, or neither. */
export type MosaicTone = "new" | "fading" | "up";

export interface MosaicStory {
  href: string;
  /** The headline, in its own language. */
  title: { text: string; lang: string };
  /** The wave height, a whole number. */
  height: number;
  tone: MosaicTone;
  /** The change in words: "New", "Up 12%", "Down 21%"; empty for a level wave. */
  delta: string;
  /** One line under a wide tile's headline: "6 independent sources, 31 echoes". */
  meta: string;
}

export interface MosaicLead extends MosaicStory {
  /** The flag before the kicker: "Lead". */
  flag: string;
  /** What the lead is: "Tallest wave of the 14:00 edition". */
  kicker: string;
  /** What the number is and how it moved, shown under it: "Wave height, up 63% in 24 hours". */
  heightLabel: string;
}

export interface MosaicEditions {
  /** The tile's heading: "Earlier editions". */
  title: string;
  /** The last few editions, newest first: the time shown, and the link's name, "Open the 13:00 edition, 15 up". */
  papers: readonly { href: string; time: string; label: string }[];
  next: NextEditionProps;
  /** A link to all of them; left out while the site has no such page. */
  all?: { href: string; text: string };
}

export interface MosaicMore {
  /** "17 more waves". */
  title: string;
  /** "By height, from rank 11." */
  note: string;
  rows: readonly Omit<MosaicStory, "meta">[];
  /** The link to the whole ranking; left out when the list holds every wave. */
  all?: { href: string; text: string };
}

export interface MosaicProps {
  /** The section's name, "Front page"; read out, not shown. */
  name: string;
  lead: MosaicLead;
  /** The waves after the lead, by rank: the first five are wide tiles, the next four single ones. */
  stories: readonly MosaicStory[];
  /** The subscribe tile; left out when the site sends no email. */
  subscribe?: SubscribeFormProps;
  /** The editions tile; left out when the site has no earlier edition to offer. */
  editions?: MosaicEditions;
  /** The waves after the tiles; left out when there are none. */
  more?: MosaicMore;
}

/** Wide tiles after the lead; the tiles after them are single. */
export const MOSAIC_WIDE = 5;
/** Waves the mosaic holds as tiles, the lead included. */
export const MOSAIC_TILES = 10;

const number = (story: Pick<MosaicStory, "height" | "tone">, cls: string) => (
  <span class={cls} {...(story.tone === "new" ? { "data-new": true } : {})}>
    {Math.round(story.height)}
  </span>
);

function tile(story: MosaicStory, i: number): VNode {
  const wide = i < MOSAIC_WIDE;
  return (
    <article
      key={story.href}
      class="Mosaic-tile"
      data-size={wide ? "wide" : "single"}
      data-tone={story.tone}
      {...(i < 2 ? { "data-top": true } : {})}
    >
      <p class="Mosaic-figures">
        {number(story, "Mosaic-number")}
        {story.delta === "" ? null : <span class="Mosaic-delta">{story.delta}</span>}
      </p>
      <h3 class="Mosaic-title">
        <a class="Mosaic-link" href={story.href} lang={story.title.lang}>
          {story.title.text}
        </a>
      </h3>
      {wide ? <p class="Mosaic-meta">{story.meta}</p> : null}
    </article>
  );
}

export function Mosaic(props: MosaicProps): VNode {
  const { lead, subscribe, editions, more } = props;
  return (
    <section class="Mosaic" aria-label={props.name}>
      <div class="Mosaic-grid" {...(subscribe === undefined ? {} : { "data-subscribe": true })}>
        <article class="Mosaic-lead" data-tone={lead.tone}>
          <p class="Mosaic-kicker">
            <strong class="Mosaic-flag">{lead.flag}</strong>
            <span>{lead.kicker}</span>
          </p>
          <h2 class="Mosaic-lead-title">
            <a class="Mosaic-link" href={lead.href} lang={lead.title.lang}>
              {lead.title.text}
            </a>
          </h2>
          <p class="Mosaic-lead-meta">{lead.meta}</p>
          <p class="Mosaic-sun">
            {number(lead, "Mosaic-sun-number")}
            <span class="Mosaic-sun-note">{lead.heightLabel}</span>
          </p>
        </article>
        {subscribe === undefined ? null : (
          <div class="Mosaic-subscribe">
            <SubscribeForm {...subscribe} />
          </div>
        )}
        {props.stories.slice(0, MOSAIC_TILES - 1).map(tile)}
        {editions === undefined ? null : (
          <div class="Mosaic-editions">
            <h3 class="Mosaic-editions-title">{editions.title}</h3>
            <ul class="Mosaic-papers">
              {editions.papers.map((paper) => (
                <li key={paper.href}>
                  <a class="Mosaic-paper" href={paper.href} aria-label={paper.label}>
                    {paper.time}
                  </a>
                </li>
              ))}
              {editions.all === undefined ? null : (
                <li>
                  <a class="Mosaic-all" href={editions.all.href}>
                    {editions.all.text}
                  </a>
                </li>
              )}
            </ul>
            <NextEdition {...editions.next} />
            <div class="Mosaic-cat" aria-hidden="true">
              <Mascot mascot="delta" pose="napping" />
              <span class="Mosaic-pile">
                <span class="Mosaic-sheet" />
                <span class="Mosaic-sheet" />
                <span class="Mosaic-sheet" />
              </span>
            </div>
          </div>
        )}
      </div>
      {more === undefined ? null : (
        <div class="Mosaic-more">
          <div class="Mosaic-more-head">
            <h3 class="Mosaic-more-title">{more.title}</h3>
            <p class="Mosaic-more-note">{more.note}</p>
            {more.all === undefined ? null : (
              <a class="Mosaic-all" href={more.all.href}>
                {more.all.text}
              </a>
            )}
          </div>
          <ol class="Mosaic-more-list">
            {more.rows.map((row) => (
              <li key={row.href}>
                <a class="Mosaic-row" href={row.href}>
                  {number(row, "Mosaic-row-number")}
                  <span class="Mosaic-row-title" lang={row.title.lang}>
                    {row.title.text}
                  </span>
                  {row.delta === "" ? null : (
                    <span class="Mosaic-row-delta" data-tone={row.tone}>
                      {row.delta}
                    </span>
                  )}
                </a>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
