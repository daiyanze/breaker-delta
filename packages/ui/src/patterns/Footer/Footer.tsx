/** @jsxImportSource preact */
/**
 * The footer every public page ends with (#111), as one picture (owner,
 * 2026-12-13): a strip of sea that starts with a wave for an edge, no rule.
 * In its sky the lighthouse throws a solid beam across the window and the
 * subscribe form is printed on the beam; Breaker flies over with a letter.
 * Under the sky three waves drift with a sailboat on them, and in the deep
 * water under the waves lie the links, then the short notes and, after
 * them, links such as the privacy policy and the terms (board 48). The
 * light theme draws the day (a cloud), the dark theme the night (the moon,
 * stars, a lit window, the lamp's light on the water). The form is left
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
  /** A shorter text for phones, where two links share a row; `label` when left out. */
  short?: string;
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
  links: readonly FooterLink[];
  /** The illustration's accessible name. */
  art: string;
  /**
   * The short lines in the deep water, the first at the start and the rest
   * after it, by the links: "© 2026 Breaker Delta", "Breaker Delta is open source." (#519).
   */
  notes: readonly string[];
  /** Links after the notes: Privacy, Terms (board 48). */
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

/**
 * The rock, the lighthouse and the keeper's hut, in a box of 420 × 280
 * units, one unit a pixel (`FOOTER_SCENE.lightWidth`, `lightHeight`). The
 * lamp's centre is at 200,47: 220 from the box's right edge
 * (`FOOTER_SCENE.lampEnd`), where the beams in `Footer.css` start.
 */
function Light(props: { label: string }): VNode {
  return (
    <svg class="Footer-light" viewBox="0 0 420 280" role="img" aria-label={props.label}>
      <path
        class="Footer-solid"
        d="M-9,282 C35,236 94.4,230 134,225.4 C167,221 244,221 277,230 C332,238 365,246 403.5,282 Z"
      />
      <polygon class="Footer-paper" points="170.3,232 182.4,67 217.6,67 229.7,232" />
      <polygon class="Footer-red" points="180,100 220,100 222.2,129.7 177.8,129.7" />
      <polygon class="Footer-red" points="175.1,166 224.9,166 227,195.7 173,195.7" />
      <polygon
        class="Footer-line"
        stroke-width="3"
        points="170.3,232 182.4,67 217.6,67 229.7,232"
      />
      <path
        class="Footer-solid Footer-edge"
        stroke-width="2"
        d="M192.3,232 v-19.8 a7.7,7.7 0 0 1 15.4,0 v19.8 Z"
      />
      <rect class="Footer-solid" x="195.6" y="146.2" width="8.8" height="12.1" rx="4.4" />
      <rect
        class="Footer-solid Footer-edge"
        stroke-width="1.5"
        x="172.5"
        y="60.4"
        width="55"
        height="8.8"
      />
      <path
        class="Footer-line"
        stroke-width="1.5"
        d="M172.5,60.4 v-9.9 M227.5,60.4 v-9.9 M172.5,50.5 h55"
      />
      <rect class="Footer-lamp" stroke-width="3" x="187.9" y="34" width="24.2" height="26.4" />
      <polygon
        class="Footer-solid Footer-edge"
        stroke-width="1.5"
        points="180.2,34 200,9.8 219.8,34"
      />
      <path class="Footer-line" stroke-width="2" d="M200,9.8 v-7" />
      <g transform="translate(281.4 231)">
        <rect
          class="Footer-paper Footer-edge"
          stroke-width="2.5"
          y="-33"
          width="48.4"
          height="33"
        />
        <polygon
          class="Footer-red Footer-edge"
          stroke-width="2.5"
          points="-6.6,-33 24.2,-55 55,-33"
        />
        <rect
          class="Footer-window Footer-edge"
          stroke-width="1.5"
          x="28.6"
          y="-24.2"
          width="11"
          height="11"
        />
        <rect class="Footer-solid" x="8.8" y="-19.8" width="9.9" height="19.8" />
      </g>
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
          <nav class="Footer-nav" aria-label={props.navLabel}>
            {props.links.map((l) => (
              <a key={l.href} class="Footer-link" href={l.href}>
                {l.short === undefined || l.short === l.label ? (
                  l.label
                ) : (
                  <>
                    <span class="Footer-long">{l.label}</span>
                    <span class="Footer-short">{l.short}</span>
                  </>
                )}
              </a>
            ))}
          </nav>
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
