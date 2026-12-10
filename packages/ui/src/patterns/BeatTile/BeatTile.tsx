/** @jsxImportSource preact */
/**
 * A small card in the landing page's beat directory
 * (`design/landing/LandingEn.dc.html`, the row under the big card; ADR 0026,
 * section 3; #485): another live beat, with the "Live" mark, its name, its
 * line and a link into it; or, with `own`, the card that invites a reader
 * to run a beat of their own, in a dashed frame. There is no card for a
 * beat that is not live (owner, 2026-12-09). Server-rendered. Styles:
 * `BeatTile.css`.
 */
import type { VNode } from "preact";

export interface BeatTileProps {
  name: string;
  /** One line under the name. */
  line: string;
  link: { href: string; label: string };
  /** The mark above the name ("Live"); the `own` card has none. */
  live?: string;
  /** The "your own beat" card: a dashed frame, no mark. */
  own?: boolean;
}

export function BeatTile(props: BeatTileProps): VNode {
  const own = props.own === true;
  return (
    <div class="BeatTile" data-own={own ? "" : undefined}>
      {own || props.live === undefined ? null : <span class="BeatTile-live">{props.live}</span>}
      <h3 class="BeatTile-name">{props.name}</h3>
      <p class="BeatTile-line">{props.line}</p>
      <a class="BeatTile-link" href={props.link.href}>
        {props.link.label}
      </a>
    </div>
  );
}
