/** @jsxImportSource preact */
/**
 * The topic page's "The clippings" band (#128, boards 03 and 04): the echoes
 * as clippings in two newspaper columns, one on phones, and in the rail the
 * count and what the two tiles mean. One screen of them shows; the rest
 * opens under a button, a `<details>`, so it works without JavaScript.
 * Styles: `Clippings.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";
import { Clipping, type ClippingProps } from "../Clipping/Clipping.tsx";
import type { SourceTileProps } from "../SourceTile/SourceTile.tsx";

/** A clipping and what names it among the others (its echo's id). */
export type ClippingsItem = ClippingProps & { id: string };

export interface ClippingsProps {
  /** The band's id. */
  id: string;
  /** The section's name in the rail. */
  name: string;
  /** Under the name: how many echoes, from how many sources. */
  note: string;
  /** What each tile means, for the ones on the page. */
  legend: { readonly [F in SourceTileProps["fill"]]?: string };
  /** The first screen, in time order. */
  items: readonly ClippingsItem[];
  /** The rest, in time order, and the button's two texts; left out when nothing is left. */
  rest?: { items: readonly ClippingsItem[]; all: string; fewer: string };
  /** Starts with the rest open, for the catalog; pages leave it out. */
  open?: boolean;
}

function List(props: { items: readonly ClippingsItem[] }): VNode {
  return (
    <ol class="Clippings-list">
      {props.items.map(({ id, ...clipping }) => (
        <li key={id} class="Clippings-item">
          <Clipping {...clipping} />
        </li>
      ))}
    </ol>
  );
}

export function Clippings(props: ClippingsProps): VNode {
  const { rest } = props;
  return (
    <Band
      id={props.id}
      name={props.name}
      note={props.note}
      rail={
        <ul class="Clippings-legend">
          {(["solid", "outline"] as const).map((fill) =>
            props.legend[fill] === undefined ? null : (
              <li key={fill} class="Clippings-key">
                <span class="Clippings-tile" data-fill={fill} aria-hidden="true" />
                {props.legend[fill]}
              </li>
            ),
          )}
        </ul>
      }
    >
      <div class="Clippings">
        <List items={props.items} />
        {rest === undefined ? null : (
          <details class="Clippings-rest" open={props.open === true}>
            <summary class="Button Clippings-all">
              <span class="Clippings-more">{rest.all}</span>
              <span class="Clippings-fewer">{rest.fewer}</span>
            </summary>
            <List items={rest.items} />
          </details>
        )}
      </div>
    </Band>
  );
}
