/** @jsxImportSource preact */
/**
 * One classified (#124; `design/system/components/ClassifiedAd`, boards 01
 * and 02): an echo that has one source so far, in a framed box that is one
 * link. It holds the source tile with the source's name and time, the
 * title and one line. `sun` and `inverse` change the box's colours; `own` is
 * the site's own ad in a dashed frame, with no source. Every text is
 * finished text. Styles: `ClassifiedAd.css`.
 */
import type { VNode } from "preact";
import { type SourceKind, SourceTile } from "../SourceTile/SourceTile.tsx";

/** The box's forms (README): the plain frame, then the three that give the section its rhythm. */
export const AD_VARIANTS = ["plain", "sun", "inverse", "own"] as const;
export type AdVariant = (typeof AD_VARIANTS)[number];

export interface ClassifiedAdProps {
  /** Where the box goes: the echo's own URL at its source. */
  href: string;
  /** The source's name and time in one ("Hacker News, 13:42") and its icon; left out in `own`. */
  source?: { name: string; kind: SourceKind };
  /** The source's own title, word for word, with its language. */
  title: { text: string; lang: string };
  /** The line under the title ("Seeks a second source."). */
  text: string;
  /** `plain` by default. */
  variant?: AdVariant;
}

export function ClassifiedAd(props: ClassifiedAdProps): VNode {
  const { source } = props;
  return (
    <a class="ClassifiedAd" data-variant={props.variant ?? "plain"} href={props.href}>
      {source === undefined ? null : (
        <SourceTile name={source.name} kind={source.kind} fill="outline" size="small" />
      )}
      <span class="ClassifiedAd-title" lang={props.title.lang}>
        {props.title.text}
      </span>
      <span class="ClassifiedAd-text">{props.text}</span>
    </a>
  );
}
