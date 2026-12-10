/** @jsxImportSource preact */
/**
 * The landing page's first screen (`design/landing/LandingEn.dc.html`,
 * ADR 0026, #484): the masthead it is given, then on the left the tagline,
 * the title, the introduction and two buttons (the beat, and the page's
 * own "how it works"), and on the right the day lighthouse picture with
 * Breaker the gull standing on its top edge. One window high, at most
 * `--landing-hero-first-screen-max`, taller when its content needs it.
 * Server-rendered, not an island. Styles: `LandingHero.css`.
 */
import type { ComponentChildren, VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";
import { Mascot } from "../Mascot/Mascot.tsx";

export interface LandingHeroLink {
  href: string;
  label: string;
}

export interface LandingHeroProps {
  /** The page's masthead, shown above the rest inside the first screen. */
  masthead?: ComponentChildren;
  /** The italic line above the title. */
  tagline: string;
  /** The page's `h1`. */
  title: string;
  intro: string;
  /** The main action: into the beat. */
  primary: LandingHeroLink;
  /** The second action: the page's own "how a wave forms" section. */
  secondary: LandingHeroLink;
  /** What the picture shows, read out in its place. */
  pictureLabel: string;
  /** What the gull is, read out in its place ("Breaker the gull"). */
  gullLabel: string;
}

export function LandingHero(props: LandingHeroProps): VNode {
  return (
    <div class="LandingHero">
      {props.masthead}
      <section class="LandingHero-body">
        <div class="LandingHero-copy">
          <p class="LandingHero-tagline">{props.tagline}</p>
          <h1 class="LandingHero-title">{props.title}</h1>
          <p class="LandingHero-intro">{props.intro}</p>
          <div class="LandingHero-actions">
            <Button href={props.primary.href} variant="solid">
              {props.primary.label}
            </Button>
            <Button href={props.secondary.href}>{props.secondary.label}</Button>
          </div>
        </div>
        <div class="LandingHero-art">
          <div class="LandingHero-gull">
            <Mascot mascot="breaker" pose="standing" label={props.gullLabel} />
          </div>
          <Lighthouse label={props.pictureLabel} />
        </div>
      </section>
    </div>
  );
}

/**
 * The day lighthouse: the product's icon (board 32) drawn large, its beam
 * crossing a pale sky, a red and white tower on a rock, three bands of sea.
 * The board's shapes and coordinates, in the view box's units; colours from
 * the tokens by class (`LandingHero.css`).
 */
function Lighthouse(props: { label: string }): VNode {
  return (
    <svg class="LandingHero-picture" viewBox="0 0 512 512" role="img" aria-label={props.label}>
      <rect class="LandingHero-sky" x="-20" y="-20" width="552" height="552" />
      <polygon class="LandingHero-beam" points="256,124 -20,62 -20,194" />
      <polygon class="LandingHero-beam" points="256,124 532,62 532,194" />
      <polygon class="LandingHero-solid" points="178,376 334,376 368,436 144,436" />
      <polygon class="LandingHero-tower" points="190,380 214,168 298,168 322,380" />
      <polygon class="LandingHero-red" points="207.9,222 304.1,222 315.9,326 196.1,326" />
      <polygon class="LandingHero-delta" points="256,240 290,308 222,308" />
      <polygon class="LandingHero-edge" points="190,380 214,168 298,168 322,380" />
      <rect class="LandingHero-lamp" x="222" y="104" width="68" height="46" />
      <path class="LandingHero-mullion" d="M256,104 V150" />
      <path
        class="LandingHero-rail"
        d="M202,146 H310 M202,146 V160 M229,146 V160 M256,146 V160 M283,146 V160 M310,146 V160"
      />
      <rect class="LandingHero-solid" x="196" y="156" width="120" height="14" />
      <polygon class="LandingHero-red" points="202,106 256,60 310,106" />
      <path class="LandingHero-mast" d="M256,62 V36" />
      <path
        class="LandingHero-far"
        d="M-20,372 C10,356 40,338 70,336 C110,334 150,356 190,384 C215,400 240,408 270,408 C330,408 380,396 430,376 C470,360 500,352 532,350 L532,532 L-20,532 Z"
      />
      <path
        class="LandingHero-mid"
        d="M-20,404 C24,394 62,362 92,326 C108,306 130,292 150,296 C164,299 168,312 158,320 C146,330 140,348 146,366 C156,392 194,416 240,420 C300,424 340,440 396,438 C450,436 492,404 532,372 L532,532 L-20,532 Z"
      />
      <path
        class="LandingHero-near"
        d="M-20,478 C50,468 110,488 190,494 C290,502 400,500 532,456 L532,532 L-20,532 Z"
      />
      <path
        class="LandingHero-foam"
        d="M-20,404 C24,394 62,362 92,326 C108,306 130,292 150,296 C164,299 168,312 158,320 C146,330 140,348 146,366 C156,392 194,416 240,420 C300,424 340,440 396,438 C450,436 492,404 532,372"
      />
    </svg>
  );
}
