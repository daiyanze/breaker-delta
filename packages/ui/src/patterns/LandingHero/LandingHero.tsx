/** @jsxImportSource preact */
/**
 * The landing page's first screen (ADR 0026, #484; the scene, owner,
 * 2026-12-12): the tagline, the title, the introduction and two buttons
 * (the beat, and the page's own "how it works") over an open sea seen from
 * above, which reaches up behind the masthead and across the whole window.
 * At the right (under the copy on phones) the island: the lighthouse of the
 * product's icon, the newspaper box with Delta the cat on top, a pier. The
 * lighthouse's beam lies on the water behind the title and moves slowly up
 * and down; Breaker the gull flies across with a letter, wings beating, and
 * comes back from the other side without it; Delta is the newsstand's cat
 * (`NewsstandCat`): its tail flicks, one click wakes it, a double click
 * sends it behind the box and back. The sea ends in three lines of surf,
 * not a rule.
 *
 * With the masthead above it, one window high, at most
 * `--landing-hero-first-screen-max`, taller when its content needs it. The
 * page draws the masthead outside its `<main>` and this inside, so the skip
 * link skips the navigation; the page gives it the window's full width, and
 * the copy keeps the page's column (`page`).
 *
 * The sea, the island, the beam and the gull are one layer under the page
 * (`LandingHero-sea`), so the masthead and the copy stay above them. Only
 * the cat is above it, in a box of the island's own size and place
 * (`LandingHero-perch`), so it can be clicked. With motion reduced nothing
 * moves: the beam rests, the gull hangs in one place, the cat sleeps.
 * Server-rendered; the cat is the one island. Styles: `LandingHero.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";
import { Mascot } from "../Mascot/Mascot.tsx";
import NewsstandCat from "../NewsstandCat/NewsstandCat.island.tsx";
import { Ripples, Scene, WATER } from "./scene.tsx";

export interface LandingHeroLink {
  href: string;
  label: string;
}

export interface LandingHeroProps {
  /** The italic line above the title. */
  tagline: string;
  /** The page's `h1`. */
  title: string;
  intro: string;
  /** The main action: into the beat. */
  primary: LandingHeroLink;
  /** The second action: the page's own "how a wave forms" section. */
  secondary: LandingHeroLink;
  /** What the picture shows (the island, its lighthouse, the box, the cat), read out in its place. */
  pictureLabel: string;
  /** What the gull is, read out in its place ("Breaker the gull"). */
  gullLabel: string;
}

export function LandingHero(props: LandingHeroProps): VNode {
  return (
    <section class="LandingHero">
      <div class="LandingHero-sea">
        <svg class="LandingHero-water" aria-hidden="true">
          <defs>
            <pattern
              id="LandingHero-ripples"
              width={WATER.width}
              height={WATER.height}
              patternUnits="userSpaceOnUse"
            >
              <Ripples />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#LandingHero-ripples)" />
        </svg>
        <div class="LandingHero-island" role="img" aria-label={props.pictureLabel}>
          <Scene />
        </div>
        <div class="LandingHero-flight" role="img" aria-label={props.gullLabel}>
          <div class="LandingHero-pass LandingHero-out">
            <Mascot mascot="breaker" pose="letter" />
          </div>
          <div class="LandingHero-pass LandingHero-back">
            <Mascot mascot="breaker" pose="flying" />
          </div>
        </div>
        <span class="LandingHero-shore LandingHero-shore-far" />
        <span class="LandingHero-shore LandingHero-shore-mid" />
        <span class="LandingHero-shore LandingHero-shore-near" />
      </div>
      <div class="LandingHero-column page">
        <div class="LandingHero-copy">
          <p class="LandingHero-tagline">
            <span class="LandingHero-tag">{props.tagline}</span>
          </p>
          <h1 class="LandingHero-title">{props.title}</h1>
          <p class="LandingHero-intro">{props.intro}</p>
          <div class="LandingHero-actions">
            <Button href={props.primary.href} variant="solid">
              {props.primary.label}
            </Button>
            <Button href={props.secondary.href}>{props.secondary.label}</Button>
          </div>
        </div>
      </div>
      <div class="LandingHero-perch">
        <div class="LandingHero-cat">
          <NewsstandCat />
        </div>
      </div>
    </section>
  );
}
