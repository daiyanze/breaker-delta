/** @jsxImportSource preact */
/**
 * The landing page's beat directory (`design/landing/LandingEn.dc.html`, the
 * "Beats" section's right column; ADR 0026, section 3; #485): the first
 * live beat's big `BeatCard`, then a row of `BeatTile`s, the other live
 * beats and the "your own beat" card. The page puts it in a `Band`, whose
 * rail holds the section's name. Server-rendered. Styles:
 * `BeatDirectory.css`.
 */
import type { VNode } from "preact";
import { BeatCard, type BeatCardProps } from "../BeatCard/BeatCard.tsx";
import { BeatTile, type BeatTileProps } from "../BeatTile/BeatTile.tsx";

export interface BeatDirectoryProps {
  /** The first live beat. */
  card: BeatCardProps;
  /** The other live beats, then the "your own beat" card. */
  tiles: readonly BeatTileProps[];
}

export function BeatDirectory(props: BeatDirectoryProps): VNode {
  return (
    <div class="BeatDirectory">
      <BeatCard {...props.card} />
      {props.tiles.length === 0 ? null : (
        <div class="BeatDirectory-tiles">
          {props.tiles.map((tile) => (
            <BeatTile key={tile.link.href} {...tile} />
          ))}
        </div>
      )}
    </div>
  );
}
