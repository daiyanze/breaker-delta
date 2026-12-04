/** @jsxImportSource preact */
/**
 * The top of a source group's own page (#136, boards 22 and 23): the
 * breadcrumb back to the sources page, the group's large tile and name as
 * the page's `h1`, a sentence about the group beside it, and a row of
 * figures under a heavy rule, the group's status among them. A figure that
 * is a problem is `red`. It takes finished text. Styles: `SourceHeader.css`.
 */
import type { VNode } from "preact";
import { SourceTile, type SourceTileProps } from "../SourceTile/SourceTile.tsx";

export interface SourceFigure {
  /** The figure itself: "23 echoes", "Failing since 11:00". */
  value: string;
  /** What it is of: "today", "last scan 10:00". */
  label: string;
  /** Sets the value in `red`: the status, when it is a problem. */
  problem?: boolean;
}

export interface SourceHeaderProps {
  /** The breadcrumb's name, read out ("Breadcrumb"). */
  breadcrumb: string;
  /** The sources page. */
  home: { href: string; label: string };
  /** Where this page is under it: the group's role ("Where stories start"). */
  here: string;
  /** The group's name, as stored: the page's heading. */
  name: string;
  /** The tile: solid for a first-hand group, outlined for a relaying one. */
  tile: Pick<SourceTileProps, "fill" | "kind" | "label">;
  /** The sentence beside the name. */
  text: string;
  /** In the order to show them. */
  figures: readonly SourceFigure[];
}

export function SourceHeader(props: SourceHeaderProps): VNode {
  return (
    <div class="SourceHeader">
      <nav class="SourceHeader-crumbs" aria-label={props.breadcrumb}>
        <a class="SourceHeader-home" href={props.home.href}>
          {props.home.label}
        </a>
        <span aria-hidden="true">/</span>
        <span class="SourceHeader-here" aria-current="page">
          {props.here}
        </span>
      </nav>
      <div class="SourceHeader-head">
        <h1 class="SourceHeader-title">
          <SourceTile name={props.name} size="large" {...props.tile} />
        </h1>
        <p class="SourceHeader-text">{props.text}</p>
      </div>
      <ul class="SourceHeader-figures">
        {props.figures.map((f) => (
          <li key={f.label} class="SourceHeader-figure">
            <span class="SourceHeader-value" data-problem={f.problem === true ? "" : undefined}>
              {f.value}
            </span>
            <span class="SourceHeader-label">{f.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
