/** @jsxImportSource preact */
/**
 * The footer every public page ends with (#111), as one picture (owner,
 * 2026-12-13): a strip of sea with a straight top edge (2026-12-19), no rule.
 * In its sky the lighthouse throws a solid beam across the window and the
 * subscribe form is printed on the beam; Breaker flies over with a letter.
 * Under the sky three waves drift with a sailboat on them, and in the deep
 * water under the waves lie the site's name with one line about it and the
 * links, in columns by subject, each a titled list read downwards (owner,
 * 2026-12-19); then the short notes and, after them, links that belong to
 * no column (the cookie choice). The
 * light theme draws the day (a cloud), the dark theme the night (the moon,
 * stars, the lamp's light on the water). The form is left
 * out when the page passes none: the site hides it when no delivery method
 * is set up (#81). The form and its answers are `SubscribeForm` (#145), an
 * island; the rest is not, the motion is CSS only. Styles: `Footer.css`.
 */
import type { VNode } from "preact";
import { useId } from "preact/hooks";
import { Mascot } from "../Mascot/Mascot.tsx";
import { SubscribeForm, type SubscribeFormProps } from "../SubscribeForm/SubscribeForm.tsx";

export interface FooterLink {
  href: string;
  /** The link's text, in the page's language. */
  label: string;
  /** The link's `rel`, for one that leaves the site: `me` on the project's own account elsewhere. */
  rel?: string;
}

/** One subject's links in the deep water: a title and the list under it. */
export interface FooterColumn {
  /** The column's title: "Read", "Subscribe", "About". */
  title: string;
  /** Its links, read downwards. A column with none is left out. */
  links: readonly FooterLink[];
}

/** The site's name and one line about it, before the columns. */
export interface FooterBrand {
  name: string;
  line: string;
}

/**
 * The subscribe form (`SubscribeForm`): where it posts, its texts, and the
 * server's answer to the last post if this page is one. The field's id is
 * the footer's own.
 */
export type FooterSubscribe = Omit<SubscribeFormProps, "id">;

/** A beat in the footer's "Sister beats" list (#491), or the "All beats" entry after them. */
export interface FooterBeat {
  href: string;
  /** Its name, in the page's language where it has one. */
  name: string;
  /** One line on what it watches. */
  line: string;
}

/**
 * The "Sister beats" list (`design/landing/BeatSite.dc.html`, ADR 0026
 * section 11, #491): the project's other beats, then "All beats".
 */
export interface FooterBeats {
  /** The list's heading: "Sister beats". */
  title: string;
  /** The other beats; never this site's own. */
  links: readonly FooterBeat[];
  /** The page that lists every beat. */
  all?: FooterBeat;
}

export interface FooterProps {
  /** The subscribe form; left out when the site sends no email. */
  subscribe?: FooterSubscribe;
  /**
   * An id for the block that holds the form, so a link elsewhere on the page
   * (the masthead's subscribe action) can jump to it. A page has one footer;
   * the catalog, which shows several, leaves it out.
   */
  anchor?: string;
  /** The links' landmark name: "Footer". */
  navLabel: string;
  /** The site's name and its line, before the columns; left out, the columns take the row. */
  brand?: FooterBrand;
  /** The links, in columns by subject. */
  columns: readonly FooterColumn[];
  /** The illustration's accessible name. */
  art: string;
  /**
   * The short lines in the deep water, the first at the start and the rest
   * after it, by the links: "© 2026 Breaker Delta", "Breaker Delta is open source." (#519).
   */
  notes: readonly string[];
  /** Links after the notes that belong to no column: the cookie choice (#155). */
  barLinks?: readonly FooterLink[];
  /** The "Sister beats" list above the picture (#491); left out on a site with none. */
  beats?: FooterBeats;
}

function SisterBeats(props: FooterBeats & { id: string }): VNode {
  const items = props.all === undefined ? props.links : [...props.links, props.all];
  return (
    <section class="Footer-beats" aria-labelledby={props.id}>
      <h2 class="Footer-beats-title" id={props.id}>
        {props.title}
      </h2>
      <ul class="Footer-beats-list">
        {items.map((b) => (
          <li key={b.href} class="Footer-beat">
            <a class="Footer-beat-name" href={b.href}>
              {b.name}
            </a>
            <p class="Footer-beat-line">{b.line}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Where the lighthouse stands in the footer's box, and how large: the landing page's units, smaller. */
const TOWER = { x: 113.6, y: 231.32, scale: 0.72 } as const;

/**
 * The lighthouse, seen level from the sea (owner, 2026-12-13). It is the
 * landing page's lighthouse (`LandingHero/scene.tsx`) in that drawing's
 * own units and measures, so the two are one design: the tower 46 a side
 * at its foot and 28 at the gallery, the red band from 0.2 to 0.68 of its
 * height with the delta on it, the railed gallery, the lamp at `LAMP` and
 * the red roof with its ball. The landing page looks down on it, so its
 * rings are ellipses there; here they are straight.
 */
function Lighthouse(): VNode {
  return (
    <g transform={`translate(${TOWER.x} ${TOWER.y}) scale(${TOWER.scale})`}>
      <LighthouseShape />
    </g>
  );
}

/**
 * The level lighthouse's shapes, in the landing page's units: its foot at
 * y 0, its middle at x 120, the ball on its roof at y -348. Its paint is
 * `Footer.css`'s classes, so another picture that draws it (`WaveArt`, ADR
 * 0031 section 5) gets the same tower, not a second design.
 */
export function LighthouseShape(): VNode {
  return (
    <>
      <rect
        class="Footer-stone Footer-edge"
        stroke-width="3"
        x="62"
        y="-12"
        width="116"
        height="12"
      />
      <polygon class="Footer-paper" points="74,-12 92,-232 148,-232 166,-12" />
      <polygon class="Footer-red" points="77.6,-56 86.24,-161.6 153.76,-161.6 162.4,-56" />
      <path class="Footer-delta" stroke-width="5" d="M120 -138L142 -76H98Z" />
      <path class="Footer-door" d="M111 -12v-18a9 9 0 0 1 18 0v18z" />
      <polygon class="Footer-line" stroke-width="3.5" points="74,-12 92,-232 148,-232 166,-12" />
      <rect
        class="Footer-sun Footer-edge"
        stroke-width="3.5"
        x="98"
        y="-278"
        width="44"
        height="40"
      />
      <path class="Footer-line" stroke-width="2.5" d="M112 -278v40M128 -278v40" />
      <rect
        class="Footer-solid Footer-edge"
        stroke-width="2"
        x="76"
        y="-238"
        width="88"
        height="8"
      />
      <path
        class="Footer-line"
        stroke-width="2.8"
        d="M76 -250h88M76 -238v-12M94 -238v-12M111 -238v-12M129 -238v-12M146 -238v-12M164 -238v-12"
      />
      <polygon
        class="Footer-red Footer-edge"
        stroke-width="3.5"
        points="89,-278 120,-326 151,-278"
      />
      <path class="Footer-line" stroke-width="4" d="M120 -326v-16" />
      <circle class="Footer-door" cx="120" cy="-344" r="4.5" />
    </>
  );
}

/**
 * The rock and the lighthouse, in a box of 420 × 280 units, one unit a
 * pixel (`FOOTER_SCENE.lightWidth`, `lightHeight`). No hut beside it
 * (owner, 2026-12-13). The lamp (`LAMP`) comes to 200,47: 220 from the
 * box's right edge (`FOOTER_SCENE.lampEnd`), where the beams in
 * `Footer.css` start.
 */
function Light(props: { label: string }): VNode {
  return (
    <svg class="Footer-light" viewBox="0 0 420 280" role="img" aria-label={props.label}>
      <path
        class="Footer-solid"
        d="M-9,282 C35,236 94.4,230 134,225.4 C167,221 244,221 277,230 C332,238 365,246 403.5,282 Z"
      />
      <Lighthouse />
    </svg>
  );
}

/** The sky's own things: a cloud by day; the moon and a few stars by night (`Footer.css` shows one set). */
function Decor(): VNode {
  return (
    <svg class="Footer-decor" viewBox="0 0 300 120" aria-hidden="true">
      <path
        class="Footer-cloud"
        stroke-width="2.5"
        d="M150,90 h120 a16,16 0 0 0 -6,-30 a26,26 0 0 0 -48,-10 a20,20 0 0 0 -36,10 a16,16 0 0 0 -30,30 Z"
      />
      <path class="Footer-moon" d="M200,30 a26,26 0 1 0 22,40 a20,20 0 1 1 -22,-40 Z" />
      <path
        class="Footer-star"
        d="M60,35 q0.9,4.1 5,5 q-4.1,0.9 -5,5 q-0.9,-4.1 -5,-5 q4.1,-0.9 5,-5 Z M120,92 q0.7,3.3 4,4 q-3.3,0.7 -4,4 q-0.7,-3.3 -4,-4 q3.3,-0.7 4,-4 Z"
      />
      <circle class="Footer-star" cx="30" cy="90" r="1.6" />
      <circle class="Footer-star" cx="150" cy="20" r="1.6" />
      <circle class="Footer-star" cx="262" cy="106" r="1.4" />
    </svg>
  );
}

/** The sailboat (board 01's drawing), in its own box of 84 × 80 units, the waterline at y 0. */
function Boat(): VNode {
  return (
    <svg class="Footer-boat" viewBox="-42 -62 84 80" aria-hidden="true">
      <g class="Footer-bob">
        <path class="Footer-line" stroke-width="3" d="M0,0 L0,-58" />
        <polygon class="Footer-red" points="5,-54 5,-8 40,-8" />
        <polygon class="Footer-paper Footer-edge" stroke-width="2.5" points="-5,-44 -5,-8 -28,-8" />
        <path
          class="Footer-solid Footer-edge"
          stroke-width="1.5"
          d="M-38,-2 L38,-2 L26,14 L-26,14 Z"
        />
      </g>
    </svg>
  );
}

/** The lamp's light on the water, at night only (`Footer.css`). */
function Shimmer(): VNode {
  return (
    <svg class="Footer-shimmer" viewBox="-44 -4 88 72" aria-hidden="true">
      <path
        stroke-width="3.5"
        d="M-34,0 h68 M-22,15 h50 M-40,30 h36 M4,30 h22 M-16,45 h40 M-28,62 h22 M6,62 h12"
      />
    </svg>
  );
}

export function Footer(props: FooterProps): VNode {
  const form = props.subscribe;
  // Ties the label to its field, unique per footer on the page (the catalog shows several).
  const id = useId();
  const fieldId = `footer-email-${id}`;
  const beatsId = `footer-beats-${id}`;
  const groupId = `footer-group-${id}`;
  const columns = props.columns.filter((c) => c.links.length > 0);
  return (
    <footer class="Footer">
      {props.beats === undefined ? null : <SisterBeats id={beatsId} {...props.beats} />}
      <div class="Footer-sea">
        <div class="Footer-sky">
          <div class="Footer-beam" aria-hidden="true" />
          <div class="Footer-beam-far" aria-hidden="true" />
          <Decor />
          <div class="Footer-gull">
            <Mascot mascot="breaker" pose="letter" />
          </div>
          <Light label={props.art} />
          {form === undefined ? null : (
            <div class="Footer-column">
              <div class="Footer-top" {...(props.anchor === undefined ? {} : { id: props.anchor })}>
                <SubscribeForm id={fieldId} {...form} />
              </div>
            </div>
          )}
        </div>
        <div class="Footer-water" aria-hidden="true">
          <div class="Footer-wave Footer-wave-back" />
          <Boat />
          <div class="Footer-wave Footer-wave-mid" />
          <Shimmer />
          <div class="Footer-wave Footer-wave-front" />
        </div>
        <div class="Footer-bar">
          <div class="Footer-columns" {...(props.brand === undefined ? { "data-bare": true } : {})}>
            {props.brand === undefined ? null : (
              <div class="Footer-brand">
                <p class="Footer-brand-name">{props.brand.name}</p>
                <p class="Footer-brand-line">{props.brand.line}</p>
              </div>
            )}
            <nav class="Footer-nav" aria-label={props.navLabel}>
              {columns.map((c, i) => (
                <section key={c.title} class="Footer-group" aria-labelledby={`${groupId}-${i}`}>
                  <h2 class="Footer-group-title" id={`${groupId}-${i}`}>
                    {c.title}
                  </h2>
                  <ul class="Footer-group-list">
                    {c.links.map((l) => (
                      <li key={l.href}>
                        <a
                          class="Footer-link"
                          href={l.href}
                          {...(l.rel === undefined ? {} : { rel: l.rel })}
                        >
                          {l.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </nav>
          </div>
          <div class="Footer-notes">
            {props.notes.map((n) => (
              <span key={n} class="Footer-note">
                {n}
              </span>
            ))}
            {(props.barLinks ?? []).map((l) => (
              <a key={l.href} class="Footer-bar-link Footer-note" href={l.href}>
                {l.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
