/** @jsxImportSource preact */
/**
 * One newspaper clipping (#128, `design/system/components/Clipping`, boards
 * 03 and 04): an echo with its source's tile and name, how many echoes that
 * source has, the source's own headline and when it was first seen. The
 * whole clipping is the link to the original. One with no address that a
 * page may link to is the same clipping without the link. Styles:
 * `Clipping.css`.
 */
import type { VNode } from "preact";
import { SourceTile, type SourceTileProps } from "../SourceTile/SourceTile.tsx";

export interface ClippingProps {
  /** The echo's own address; left out when it is not one to link to. */
  href?: string;
  /** The source's tile and name. */
  source: SourceTileProps;
  /** How many echoes the source has, e.g. "9 echoes"; on its first clipping only. */
  count?: string;
  /** The headline as the source published it, in its own language. */
  title: { text: string; lang: string };
  /** When it was first seen: the text ("First seen Nov 12, 16:40") and the instant. */
  seen: { text: string; at: string };
  /**
   * The echo's news image as a small thumbnail at the top (ADR 0031,
   * section 4), hotlinked with no referrer. No picture under it: one that
   * fails to load leaves a `tint` block.
   */
  thumb?: { src: string; width: number | null; height: number | null };
}

export function Clipping(props: ClippingProps): VNode {
  const thumb = props.thumb;
  const inside = (
    <>
      {thumb === undefined ? null : (
        <img
          class="Clipping-thumb"
          src={thumb.src}
          alt=""
          {...(thumb.width === null ? {} : { width: thumb.width })}
          {...(thumb.height === null ? {} : { height: thumb.height })}
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
        />
      )}
      <span class="Clipping-source">
        <SourceTile {...props.source} />
        {props.count === undefined ? null : <span class="Clipping-count">{props.count}</span>}
      </span>
      <span class="Clipping-title" lang={props.title.lang}>
        {props.title.text}
      </span>
      <time class="Clipping-seen" datetime={props.seen.at}>
        {props.seen.text}
      </time>
    </>
  );
  return props.href === undefined ? (
    <div class="Clipping">{inside}</div>
  ) : (
    <a class="Clipping" href={props.href}>
      {inside}
    </a>
  );
}
